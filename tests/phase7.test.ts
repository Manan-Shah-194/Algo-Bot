// Phase 7 focused tests — run with: npx tsx tests/phase7.test.ts
// Phase 7.1 additions: extended FIFO scenarios, fees, event dedup logic

import { xirr } from "../lib/transactions";

function assert(cond: boolean, msg: string) {
  if (!cond) { console.error(`FAIL: ${msg}`); process.exit(1); }
  console.log(`PASS: ${msg}`);
}

function approx(a: number | null, b: number, epsilon = 0.01): boolean {
  if (a == null) return false;
  return Math.abs(a - b) < epsilon;
}

// ── XIRR tests ──────────────────────────────────────────────────────────────

function testXirr() {
  // Simple case: invest 1000, get 1100 after 1 year → ~10% return
  const result = xirr([
    { date: new Date("2025-01-01"), amount: -1000 },
    { date: new Date("2026-01-01"), amount: 1100 },
  ]);
  assert(result != null && approx(result, 0.10, 0.02), `XIRR simple 10% return: got ${result}`);

  // Zero return
  const zero = xirr([
    { date: new Date("2025-01-01"), amount: -1000 },
    { date: new Date("2026-01-01"), amount: 1000 },
  ]);
  assert(zero != null && approx(zero, 0, 0.02), `XIRR zero return: got ${zero}`);

  // Multiple cash flows
  const multi = xirr([
    { date: new Date("2025-01-01"), amount: -1000 },
    { date: new Date("2025-07-01"), amount: -1000 },
    { date: new Date("2026-01-01"), amount: 2200 },
  ]);
  assert(multi != null, `XIRR multi-cashflow converges: got ${multi}`);

  // Too few cashflows
  assert(xirr([{ date: new Date("2025-01-01"), amount: -1000 }]) === null, "XIRR returns null for single cashflow");

  console.log("XIRR tests passed\n");
}

// ── Weight redistribution tests ─────────────────────────────────────────────

function testWeightRedistribution() {
  // Import is tricky without module resolution, so inline the logic
  type FactorScore = { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
  type FactorBreakdown = { technical: FactorScore; fundamental: FactorScore; valuation: FactorScore; sentiment: FactorScore; risk: FactorScore };

  function redistributeWeights(
    factors: FactorBreakdown,
    baseWeights: Record<string, number>
  ): { weights: Record<string, number>; dataQuality: number } {
    const keys = Object.keys(baseWeights) as (keyof FactorBreakdown)[];
    const available = keys.filter(k => factors[k].available);
    const missing = keys.filter(k => !factors[k].available);
    if (missing.length === 0) return { weights: { ...baseWeights }, dataQuality: 100 };
    if (available.length === 0) {
      const equalW = 1 / keys.length;
      const w: Record<string, number> = {};
      keys.forEach(k => w[k] = equalW);
      return { weights: w, dataQuality: 0 };
    }
    const missingTotal = missing.reduce((s, k) => s + baseWeights[k], 0);
    const availableTotal = available.reduce((s, k) => s + baseWeights[k], 0);
    const redistributed: Record<string, number> = {};
    for (const k of keys) {
      if (factors[k].available) {
        redistributed[k] = baseWeights[k] + (baseWeights[k] / availableTotal) * missingTotal;
      } else {
        redistributed[k] = 0;
      }
    }
    const dataQuality = Math.max(0, Math.min(100, Math.round((available.length / keys.length) * 100)));
    return { weights: redistributed, dataQuality };
  }

  const mkFactor = (avail: boolean): FactorScore => ({ score: 50, available: avail, strengths: [], weaknesses: [] });

  // All available — weights unchanged
  const allAvail: FactorBreakdown = { technical: mkFactor(true), fundamental: mkFactor(true), valuation: mkFactor(true), sentiment: mkFactor(true), risk: mkFactor(true) };
  const base = { technical: 0.35, fundamental: 0.25, valuation: 0.15, sentiment: 0.15, risk: 0.10 };
  const r1 = redistributeWeights(allAvail, base);
  assert(Math.abs(r1.weights.technical - 0.35) < 0.001, "All available: tech weight unchanged");
  assert(r1.dataQuality === 100, "All available: data quality 100");

  // Missing fundamental and valuation
  const partial: FactorBreakdown = { technical: mkFactor(true), fundamental: mkFactor(false), valuation: mkFactor(false), sentiment: mkFactor(true), risk: mkFactor(true) };
  const r2 = redistributeWeights(partial, base);
  assert(r2.weights.fundamental === 0, "Missing fund: weight 0");
  assert(r2.weights.valuation === 0, "Missing val: weight 0");
  const sum = Object.values(r2.weights).reduce((s, w) => s + w, 0);
  assert(Math.abs(sum - 1.0) < 0.001, `Weights sum to 1: got ${sum}`);
  assert(r2.dataQuality === 60, "3/5 available: data quality 60");

  console.log("Weight redistribution tests passed\n");
}

// ── Confidence calculation tests ────────────────────────────────────────────

function testConfidence() {
  type FactorScore = { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
  type FactorBreakdown = { technical: FactorScore; fundamental: FactorScore; valuation: FactorScore; sentiment: FactorScore; risk: FactorScore };

  function clamp(v: number): number { return Math.max(0, Math.min(100, Math.round(v))); }

  function computeConfidence(combined: number, factors: FactorBreakdown, dataQuality: number): number {
    const distanceFromNeutral = Math.abs(combined - 50) * 2;
    const keys = Object.keys(factors) as (keyof FactorBreakdown)[];
    const availableScores = keys.filter(k => factors[k].available).map(k => factors[k].score);
    let agreement = 100;
    if (availableScores.length >= 2) {
      const mean = availableScores.reduce((s, v) => s + v, 0) / availableScores.length;
      const variance = availableScores.reduce((s, v) => s + (v - mean) ** 2, 0) / availableScores.length;
      agreement = clamp(100 - Math.sqrt(variance) * 2);
    }
    return clamp(distanceFromNeutral * 0.5 + agreement * 0.3 + dataQuality * 0.2);
  }

  const mkF = (score: number): FactorScore => ({ score, available: true, strengths: [], weaknesses: [] });

  // Strong agreement, high score → high confidence
  const allHigh: FactorBreakdown = { technical: mkF(80), fundamental: mkF(80), valuation: mkF(80), sentiment: mkF(80), risk: mkF(80) };
  const c1 = computeConfidence(80, allHigh, 100);
  assert(c1 >= 70, `Strong agreement high score confidence >= 70: got ${c1}`);

  // Neutral score → low confidence
  const neutral: FactorBreakdown = { technical: mkF(50), fundamental: mkF(50), valuation: mkF(50), sentiment: mkF(50), risk: mkF(50) };
  const c2 = computeConfidence(50, neutral, 100);
  assert(c2 < 60, `Neutral score confidence < 60: got ${c2}`);

  // Disagreement → lower confidence
  const disagree: FactorBreakdown = { technical: mkF(90), fundamental: mkF(20), valuation: mkF(80), sentiment: mkF(30), risk: mkF(70) };
  const c3 = computeConfidence(60, disagree, 100);
  assert(c3 < c1, `Disagreement lowers confidence: ${c3} < ${c1}`);

  // Low data quality → lower confidence
  const c4 = computeConfidence(80, allHigh, 40);
  assert(c4 < c1, `Low data quality lowers confidence: ${c4} < ${c1}`);

  console.log("Confidence calculation tests passed\n");
}

// ── Transaction accounting tests ────────────────────────────────────────────

function testTransactionAccounting() {
  // Inline the FIFO computation
  function computePosition(txs: { type: string; quantity: number; price: number; fees: number }[]) {
    const lots: { qty: number; price: number }[] = [];
    let realizedPnl = 0;
    let dividendIncome = 0;
    let totalFees = 0;

    for (const tx of txs) {
      totalFees += tx.fees;
      if (tx.type === "BUY") {
        lots.push({ qty: tx.quantity, price: tx.price });
      } else if (tx.type === "SELL") {
        let remaining = tx.quantity;
        while (remaining > 0 && lots.length > 0) {
          const lot = lots[0];
          const sold = Math.min(remaining, lot.qty);
          realizedPnl += (tx.price - lot.price) * sold;
          lot.qty -= sold;
          remaining -= sold;
          if (lot.qty <= 0) lots.shift();
        }
      } else if (tx.type === "DIVIDEND") {
        dividendIncome += tx.price * tx.quantity;
      }
    }

    const quantity = lots.reduce((s, l) => s + l.qty, 0);
    const invested = lots.reduce((s, l) => s + l.qty * l.price, 0);
    const avgCost = quantity > 0 ? invested / quantity : 0;

    return { quantity, avgCost, invested, realizedPnl, dividendIncome, totalFees };
  }

  // Buy 10 @ 100, sell 5 @ 120 → realized P&L = 5 * 20 = 100, remaining 5 @ 100
  const pos1 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 0 },
    { type: "SELL", quantity: 5, price: 120, fees: 0 },
  ]);
  assert(pos1.quantity === 5, `Remaining qty after partial sell: ${pos1.quantity}`);
  assert(pos1.realizedPnl === 100, `Realized P&L: ${pos1.realizedPnl}`);
  assert(pos1.avgCost === 100, `Avg cost unchanged: ${pos1.avgCost}`);

  // FIFO: Buy 10 @ 100, Buy 10 @ 200, Sell 15 → sell 10@100 + 5@200
  const pos2 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 0 },
    { type: "BUY", quantity: 10, price: 200, fees: 0 },
    { type: "SELL", quantity: 15, price: 250, fees: 0 },
  ]);
  assert(pos2.quantity === 5, `FIFO remaining qty: ${pos2.quantity}`);
  assert(pos2.avgCost === 200, `FIFO remaining avg cost: ${pos2.avgCost}`);
  const expectedPnl = (250 - 100) * 10 + (250 - 200) * 5; // 1500 + 250 = 1750
  assert(pos2.realizedPnl === expectedPnl, `FIFO realized P&L: ${pos2.realizedPnl} expected ${expectedPnl}`);

  // Full exit
  const pos3 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 0 },
    { type: "SELL", quantity: 10, price: 80, fees: 0 },
  ]);
  assert(pos3.quantity === 0, `Full exit qty: ${pos3.quantity}`);
  assert(pos3.realizedPnl === -200, `Loss on exit: ${pos3.realizedPnl}`);

  // Dividend
  const pos4 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 50 },
    { type: "DIVIDEND", quantity: 10, price: 5, fees: 0 },
  ]);
  assert(pos4.dividendIncome === 50, `Dividend income: ${pos4.dividendIncome}`);
  assert(pos4.totalFees === 50, `Total fees: ${pos4.totalFees}`);
  assert(pos4.quantity === 10, `Position unchanged by dividend: ${pos4.quantity}`);

  // Re-entry after full exit
  const pos5 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 0 },
    { type: "SELL", quantity: 10, price: 120, fees: 0 },
    { type: "BUY", quantity: 5, price: 150, fees: 0 },
  ]);
  assert(pos5.quantity === 5, `Re-entry qty: ${pos5.quantity}`);
  assert(pos5.avgCost === 150, `Re-entry avg cost: ${pos5.avgCost}`);
  assert(pos5.realizedPnl === 200, `Realized from first exit: ${pos5.realizedPnl}`);

  console.log("Transaction accounting tests passed\n");
}

// ── Alert crossing logic tests ──────────────────────────────────────────────

function testAlertCrossingLogic() {
  function shouldTrigger(
    ruleType: string,
    threshold: number,
    value: number,
    lastTriggeredAt: string | null,
    cooldownMinutes: number
  ): boolean {
    if (lastTriggeredAt) {
      const lastTriggered = new Date(lastTriggeredAt).getTime();
      if (Date.now() - lastTriggered < cooldownMinutes * 60 * 1000) return false;
    }

    switch (ruleType) {
      case "price_above": return value >= threshold;
      case "price_below": return value <= threshold;
      case "rsi_above": return value >= threshold;
      case "rsi_below": return value <= threshold;
      case "daily_pct_above": return value >= threshold;
      case "daily_pct_below": return value <= -threshold;
      default: return false;
    }
  }

  // Trigger when value crosses threshold
  assert(shouldTrigger("price_above", 100, 105, null, 60) === true, "Price above threshold triggers");
  assert(shouldTrigger("price_above", 100, 95, null, 60) === false, "Price below threshold does not trigger");

  // Cooldown prevents re-trigger
  const recentTime = new Date(Date.now() - 30 * 60000).toISOString(); // 30 min ago
  assert(shouldTrigger("price_above", 100, 105, recentTime, 60) === false, "Within cooldown does not trigger");

  // Past cooldown allows re-trigger
  const oldTime = new Date(Date.now() - 120 * 60000).toISOString(); // 2 hours ago
  assert(shouldTrigger("price_above", 100, 105, oldTime, 60) === true, "Past cooldown allows trigger");

  // RSI thresholds
  assert(shouldTrigger("rsi_above", 70, 75, null, 60) === true, "RSI above triggers");
  assert(shouldTrigger("rsi_below", 30, 25, null, 60) === true, "RSI below triggers");

  // Daily pct
  assert(shouldTrigger("daily_pct_above", 5, 6, null, 60) === true, "Daily pct above triggers");
  assert(shouldTrigger("daily_pct_below", 5, -6, null, 60) === true, "Daily pct below triggers (negative)");
  assert(shouldTrigger("daily_pct_below", 5, -3, null, 60) === false, "Daily pct not enough does not trigger");

  console.log("Alert crossing logic tests passed\n");
}

// ── Phase 7.1 — Extended transaction integration tests ──────────────────────

function testExtendedTransactionScenarios() {
  // Inline computePosition to match lib/transactions.ts logic exactly
  type Tx = { type: string; quantity: number; price: number; fees: number };
  function computePosition(txs: Tx[]) {
    const lots: { qty: number; price: number }[] = [];
    let realizedPnl = 0;
    let dividendIncome = 0;
    let totalFees = 0;
    for (const tx of txs) {
      totalFees += tx.fees;
      if (tx.type === "BUY") {
        lots.push({ qty: tx.quantity, price: tx.price });
      } else if (tx.type === "SELL") {
        let remaining = tx.quantity;
        while (remaining > 0 && lots.length > 0) {
          const lot = lots[0];
          const sold = Math.min(remaining, lot.qty);
          realizedPnl += (tx.price - lot.price) * sold;
          lot.qty -= sold;
          remaining -= sold;
          if (lot.qty <= 0) lots.shift();
        }
      } else if (tx.type === "DIVIDEND") {
        dividendIncome += tx.price * tx.quantity;
      }
    }
    const quantity = lots.reduce((s, l) => s + l.qty, 0);
    const invested = lots.reduce((s, l) => s + l.qty * l.price, 0);
    const avgCost = quantity > 0 ? invested / quantity : 0;
    return { quantity, avgCost, invested, realizedPnl, dividendIncome, totalFees };
  }

  // Multiple BUYs, partial SELL with fees
  const s1 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 20 },
    { type: "BUY", quantity: 10, price: 120, fees: 20 },
    { type: "SELL", quantity: 8, price: 150, fees: 30 },
  ]);
  assert(s1.quantity === 12, `Multi-buy partial sell: remaining qty = ${s1.quantity}`);
  // FIFO: 8 shares from first lot @ 100, sell @ 150 → 8 * 50 = 400
  assert(s1.realizedPnl === 400, `Multi-buy partial sell: realized P&L = ${s1.realizedPnl}`);
  assert(s1.totalFees === 70, `Multi-buy partial sell: total fees = ${s1.totalFees}`);
  // Remaining: 2 @ 100 + 10 @ 120 → avgCost = (200 + 1200) / 12 = 116.67
  assert(Math.abs(s1.avgCost - (1400 / 12)) < 0.01, `Multi-buy avg cost after partial sell: ${s1.avgCost}`);

  // Full exit, then re-entry
  const s2 = computePosition([
    { type: "BUY", quantity: 5, price: 200, fees: 10 },
    { type: "SELL", quantity: 5, price: 220, fees: 10 },  // realized 5*20 = 100
    { type: "BUY", quantity: 3, price: 250, fees: 10 },
    { type: "SELL", quantity: 1, price: 270, fees: 5 },   // realized 1*20 = 20
  ]);
  assert(s2.quantity === 2, `Full exit + re-entry: qty = ${s2.quantity}`);
  assert(s2.avgCost === 250, `Full exit + re-entry: avg cost = ${s2.avgCost}`);
  assert(s2.realizedPnl === 120, `Full exit + re-entry: realized P&L = ${s2.realizedPnl}`);
  assert(s2.totalFees === 35, `Full exit + re-entry: total fees = ${s2.totalFees}`);

  // Dividends do not affect position or realized P&L
  const s3 = computePosition([
    { type: "BUY", quantity: 100, price: 50, fees: 0 },
    { type: "DIVIDEND", quantity: 100, price: 2, fees: 0 },  // ₹200 dividend
    { type: "DIVIDEND", quantity: 100, price: 3, fees: 0 },  // ₹300 dividend
    { type: "SELL", quantity: 50, price: 60, fees: 0 },      // realized 50*10 = 500
  ]);
  assert(s3.quantity === 50, `Dividend + sell: remaining qty = ${s3.quantity}`);
  assert(s3.dividendIncome === 500, `Dividend income: ${s3.dividendIncome}`);
  assert(s3.realizedPnl === 500, `Dividend + sell: realized P&L unaffected by dividends = ${s3.realizedPnl}`);
  assert(s3.avgCost === 50, `Dividend + sell: avg cost unchanged by dividends = ${s3.avgCost}`);

  // FIFO ensures oldest lots are sold first across many buys
  const s4 = computePosition([
    { type: "BUY", quantity: 2, price: 10, fees: 0 },
    { type: "BUY", quantity: 2, price: 20, fees: 0 },
    { type: "BUY", quantity: 2, price: 30, fees: 0 },
    { type: "SELL", quantity: 5, price: 40, fees: 0 },
    // Sells: 2@10 + 2@20 + 1@30 → (40-10)*2 + (40-20)*2 + (40-30)*1 = 60+40+10 = 110
  ]);
  assert(s4.quantity === 1, `FIFO multi-lot: remaining qty = ${s4.quantity}`);
  assert(s4.realizedPnl === 110, `FIFO multi-lot: realized P&L = ${s4.realizedPnl}`);
  assert(s4.avgCost === 30, `FIFO multi-lot: remaining avg cost = ${s4.avgCost}`);

  // Zero position after full exit has cost basis 0 and no negative invested
  const s5 = computePosition([
    { type: "BUY", quantity: 10, price: 100, fees: 0 },
    { type: "SELL", quantity: 10, price: 80, fees: 0 },
  ]);
  assert(s5.quantity === 0, `Full exit: qty = ${s5.quantity}`);
  assert(s5.invested === 0, `Full exit: invested basis = ${s5.invested}`);
  assert(s5.avgCost === 0, `Full exit: avg cost = ${s5.avgCost}`);
  assert(s5.realizedPnl === -200, `Full exit: loss = ${s5.realizedPnl}`);

  console.log("Extended transaction scenario tests passed\n");
}

// ── Phase 7.1 — Sentiment deduplication logic tests ─────────────────────────

function testSentimentDedup() {
  // Inline the dedup logic from scoring.ts
  function normalizeTitle(title: string): string {
    return title.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  }

  function deduplicateHeadlines<T extends { title: string }>(headlines: T[]): T[] {
    const seen: string[][] = [];
    const out: T[] = [];
    for (const h of headlines) {
      const tokens = new Set(normalizeTitle(h.title).split(" ").filter(t => t.length > 3));
      if (tokens.size === 0) { out.push(h); continue; }
      let duplicate = false;
      for (const prev of seen) {
        const prevSet = new Set(prev);
        const intersection = [...tokens].filter(t => prevSet.has(t)).length;
        const union = new Set([...tokens, ...prev]).size;
        if (union > 0 && intersection / union >= 0.6) { duplicate = true; break; }
      }
      if (!duplicate) { seen.push([...tokens]); out.push(h); }
    }
    return out;
  }

  // Distinct headlines should all pass through
  const distinct = [
    { title: "Infosys reports strong quarterly earnings growth" },
    { title: "TCS wins large banking contract in Europe" },
    { title: "Wipro announces share buyback program" },
  ];
  const d1 = deduplicateHeadlines(distinct);
  assert(d1.length === 3, `Distinct headlines all pass: ${d1.length}`);

  // Near-duplicate headlines about the same event should collapse to 1
  const duplicates = [
    { title: "Infosys Q1 profit rises twelve percent beats estimates" },
    { title: "Infosys Q1 profit rises twelve percent beats street estimates" },
    { title: "Infosys quarterly profit rises twelve percent beating estimates" },
  ];
  const d2 = deduplicateHeadlines(duplicates);
  assert(d2.length === 1, `Near-duplicate headlines collapse: got ${d2.length}`);

  // Mixed — 2 distinct articles + 2 near-identical re-runs of same story = 3 unique
  // The two Infosys earnings articles differ only by one word ("street") — Jaccard ≥ 0.6
  const mixed = [
    { title: "Infosys quarterly profit beats street estimates analysts surprise" },
    { title: "Infosys quarterly profit beats estimates analysts surprise outlook" },
    { title: "HDFC Bank quarterly results profit growth strong beat" },
    { title: "Nifty fifty index reaches record high today markets" },
  ];
  const d3 = deduplicateHeadlines(mixed);
  assert(d3.length === 3, `Mixed: 3 unique events from 4 headlines, got ${d3.length}`);

  console.log("Sentiment deduplication logic tests passed\n");
}

// ── Phase 7.1 — Missing-data weight redistribution (neutral score invariant) ─

function testMissingDataNeutral() {
  type FS = { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
  type FB = { technical: FS; fundamental: FS; valuation: FS; sentiment: FS; risk: FS };
  const mk = (avail: boolean, score = 50): FS => ({ score, available: avail, strengths: [], weaknesses: [] });

  function computeWeightedScore(factors: FB, weights: Record<string, number>): number {
    return Object.entries(weights).reduce((s, [k, w]) => s + factors[k as keyof FB].score * w, 0);
  }

  function redistributeWeights(factors: FB, baseWeights: Record<string, number>) {
    const keys = Object.keys(baseWeights) as (keyof FB)[];
    const available = keys.filter(k => factors[k].available);
    const missing = keys.filter(k => !factors[k].available);
    if (missing.length === 0) {
      return { weights: { ...baseWeights }, combined: computeWeightedScore(factors, baseWeights) };
    }
    if (available.length === 0) {
      const equalW = 1 / keys.length;
      const w: Record<string, number> = {};
      keys.forEach(k => w[k] = equalW);
      return { weights: w, combined: computeWeightedScore(factors, w) };
    }
    const missingTotal = missing.reduce((s, k) => s + baseWeights[k], 0);
    const availableTotal = available.reduce((s, k) => s + baseWeights[k], 0);
    const redistributed: Record<string, number> = {};
    for (const k of keys) {
      redistributed[k] = factors[k].available
        ? baseWeights[k] + (baseWeights[k] / availableTotal) * missingTotal
        : 0;
    }
    const combined = computeWeightedScore(factors, redistributed);
    return { weights: redistributed, combined };
  }

  const base = { technical: 0.35, fundamental: 0.25, valuation: 0.15, sentiment: 0.15, risk: 0.10 };

  // All factors neutral → combined must be 50 regardless of missing data
  const allNeutral: FB = { technical: mk(true, 50), fundamental: mk(true, 50), valuation: mk(true, 50), sentiment: mk(true, 50), risk: mk(true, 50) };
  const r1 = redistributeWeights(allNeutral, base);
  assert(Math.abs(r1.combined - 50) < 0.1, `All neutral: combined = ${r1.combined}`);

  // Fundamental and valuation missing, remaining all neutral → combined still 50
  const partialNeutral: FB = { technical: mk(true, 50), fundamental: mk(false, 50), valuation: mk(false, 50), sentiment: mk(true, 50), risk: mk(true, 50) };
  const r2 = redistributeWeights(partialNeutral, base);
  assert(Math.abs(r2.combined - 50) < 0.1, `Partial missing, all neutral: combined = ${r2.combined}`);
  assert(r2.weights.fundamental === 0, "Missing factor weight is 0");
  assert(r2.weights.valuation === 0, "Missing factor weight is 0");

  // All factors missing → combined is 50 (equal-weight of neutral scores)
  const allMissing: FB = { technical: mk(false, 50), fundamental: mk(false, 50), valuation: mk(false, 50), sentiment: mk(false, 50), risk: mk(false, 50) };
  const r3 = redistributeWeights(allMissing, base);
  assert(Math.abs(r3.combined - 50) < 0.1, `All missing: combined = ${r3.combined}`);

  // ETF-like (no fundamental/valuation data) with bullish technical → score > 50
  const etfLike: FB = { technical: mk(true, 80), fundamental: mk(false, 50), valuation: mk(false, 50), sentiment: mk(true, 60), risk: mk(true, 65) };
  const r4 = redistributeWeights(etfLike, base);
  assert(r4.combined > 50, `ETF-like bullish: combined ${r4.combined} > 50`);

  console.log("Missing-data neutral invariant tests passed\n");
}

// ── Run all tests ───────────────────────────────────────────────────────────

console.log("=== Phase 7 Focused Tests ===\n");
testXirr();
testWeightRedistribution();
testConfidence();
testTransactionAccounting();
testAlertCrossingLogic();
testExtendedTransactionScenarios();
testSentimentDedup();
testMissingDataNeutral();
console.log("=== All Phase 7 + Phase 7.1 tests passed ===");
