import { getAllPositions, getPosition } from "@/lib/transactions";
import { computeExitPlan, type ExitPlan } from "@/lib/exit-plan";
import { assessExitReview, type ExitReviewResult } from "@/lib/exit-review";
import { computeScoring, type ScoringResult } from "@/lib/scoring";
import { getProvider } from "@/lib/data-providers";

// ── Types ──────────────────────────────────────────────────────────────

export interface PositionExitAnalysis {
  ticker: string;
  classification: "hold" | "watch" | "reduce" | "exit";
  urgency_score: number; // 0-100
  summary: string;
  reasons: string[];
  // Price levels
  entry_price: number;
  current_price: number;
  stop_loss: number | null;
  targets: { label: string; price: number; pct: number }[];
  risk_reward: number | null;
  // P&L
  pnl_pct: number;
  pnl_abs: number;
  quantity: number;
  current_value: number;
  // Signals breakdown
  signals: {
    technical: { signal: string; type: "bullish" | "bearish" | "neutral"; detail: string }[];
    fundamental: { signal: string; type: "bullish" | "bearish" | "neutral"; detail: string }[];
    valuation: { signal: string; type: "bullish" | "bearish" | "neutral"; detail: string }[];
  };
  // Portfolio impact
  portfolio_weight: number;
  suggested_action: string;
  // Smart profit advisor
  profit_advisor: {
    verdict: "SELL_NOW" | "HOLD_FOR_TARGET" | "TRAIL_STOP" | "NO_POSITION" | "IN_LOSS";
    target_price: number | null;
    target_pnl_pct: number | null;
    stop_price: number | null;
    reasoning: string;
  } | null;
}

// ── Helpers ────────────────────────────────────────────────────────────

function mapClassification(
  exitPlan: ExitPlan,
  exitReview: ExitReviewResult | null
): PositionExitAnalysis["classification"] {
  // Prefer exit plan urgency, cross-reference with exit review
  const urgency = exitPlan.urgency;
  const reviewClass = exitReview?.classification;

  if (urgency === "EXIT_NOW" || reviewClass === "EXIT_REVIEW") return "exit";
  if (urgency === "BOOK_PARTIAL" || reviewClass === "REDUCE_REVIEW") return "reduce";
  if (urgency === "TIGHTEN_STOP" || reviewClass === "WATCH_CLOSELY") return "watch";
  return "hold";
}

function buildSuggestedAction(classification: PositionExitAnalysis["classification"], exitPlan: ExitPlan): string {
  switch (classification) {
    case "exit":
      return "Exit position — multiple sell signals active. Preserve capital.";
    case "reduce":
      return `Reduce position by 25-50%. Tighten stop to ${exitPlan.recommended_stop != null ? `₹${exitPlan.recommended_stop.toFixed(0)}` : "nearest support"}.`;
    case "watch":
      return `Watch closely. Set stop loss at ${exitPlan.recommended_stop != null ? `₹${exitPlan.recommended_stop.toFixed(0)}` : "ATR-based level"}. Review in 2-3 days.`;
    case "hold":
      return "Hold position. Trend intact. Maintain trailing stop.";
  }
}

function extractSignals(exitPlan: ExitPlan, scoring: ScoringResult | null): PositionExitAnalysis["signals"] {
  const technical: PositionExitAnalysis["signals"]["technical"] = [];
  const fundamental: PositionExitAnalysis["signals"]["fundamental"] = [];
  const valuation: PositionExitAnalysis["signals"]["valuation"] = [];

  // Technical signals from exit plan
  for (const s of exitPlan.signals) {
    technical.push({ signal: s.signal, type: s.type, detail: s.detail });
  }

  if (scoring) {
    // Fundamental signals from scoring
    const fd = scoring.factors.fundamental;
    if (fd.available) {
      const fType: "bullish" | "bearish" | "neutral" =
        fd.score >= 60 ? "bullish" : fd.score < 40 ? "bearish" : "neutral";
      fundamental.push({
        signal: "Fundamental Quality",
        type: fType,
        detail: `Score ${fd.score}/100. ${fd.score >= 60 ? "Strong fundamentals" : fd.score < 40 ? "Weak fundamentals" : "Average fundamentals"}.`,
      });
      for (const s of (fd.strengths || [])) {
        fundamental.push({ signal: "Strength", type: "bullish", detail: s });
      }
      for (const w of (fd.weaknesses || [])) {
        fundamental.push({ signal: "Weakness", type: "bearish", detail: w });
      }
    }

    // Valuation signals from scoring
    const vd = scoring.factors.valuation;
    if (vd.available) {
      const vType: "bullish" | "bearish" | "neutral" =
        vd.score >= 60 ? "bullish" : vd.score < 40 ? "bearish" : "neutral";
      valuation.push({
        signal: "Valuation",
        type: vType,
        detail: `Score ${vd.score}/100. ${vd.score >= 60 ? "Attractive valuation" : vd.score < 40 ? "Stretched valuation" : "Fair valuation"}.`,
      });
      for (const s of (vd.strengths || [])) {
        valuation.push({ signal: "Strength", type: "bullish", detail: s });
      }
      for (const w of (vd.weaknesses || [])) {
        valuation.push({ signal: "Weakness", type: "bearish", detail: w });
      }
    }
  }

  return { technical, fundamental, valuation };
}

function buildProfitAdvisor(
  exitPlan: ExitPlan,
  entryPrice: number,
  currentPrice: number,
  pnlPct: number
): PositionExitAnalysis["profit_advisor"] {
  if (entryPrice <= 0) return { verdict: "NO_POSITION", target_price: null, target_pnl_pct: null, stop_price: null, reasoning: "No entry price available" };
  if (pnlPct < 0) {
    return {
      verdict: "IN_LOSS",
      target_price: null,
      target_pnl_pct: null,
      stop_price: exitPlan.recommended_stop,
      reasoning: `Down ${Math.abs(pnlPct).toFixed(1)}% from ₹${entryPrice.toFixed(2)}. ${exitPlan.summary}`,
    };
  }

  // Find bullish signals in the exit plan
  const bullishSignals = exitPlan.signals.filter(s => s.type === "bullish");
  const bearishSignals = exitPlan.signals.filter(s => s.type === "bearish");
  const bullishWeight = bullishSignals.reduce((sum, s) => sum + s.weight, 0);
  const bearishWeight = bearishSignals.reduce((sum, s) => sum + Math.abs(s.weight), 0);

  // Find the best target from levels
  const targetLevels = exitPlan.levels
    .filter(l => l.type === "target" && l.price > currentPrice)
    .sort((a, b) => a.price - b.price);
  const nearestTarget = targetLevels[0] ?? null;
  const trailingStops = exitPlan.levels
    .filter(l => (l.type === "trailing_stop" || l.type === "stop_loss") && l.price < currentPrice)
    .sort((a, b) => b.price - a.price);
  const bestStop = exitPlan.recommended_stop ?? trailingStops[0]?.price ?? null;

  // Check for "HOLD FOR TARGET" signals from the smart exit signals
  const holdForTarget = exitPlan.signals.find(s => s.signal.startsWith("HOLD FOR TARGET"));
  const holdForBand = exitPlan.signals.find(s => s.signal.startsWith("HOLD —"));
  const sellZone = exitPlan.signals.find(s => s.signal.startsWith("SELL ZONE"));

  if (sellZone || bearishWeight > bullishWeight + 5) {
    return {
      verdict: "SELL_NOW",
      target_price: null,
      target_pnl_pct: pnlPct,
      stop_price: bestStop,
      reasoning: `Up ${pnlPct.toFixed(1)}% but momentum is fading (${bearishSignals.length} bearish vs ${bullishSignals.length} bullish signals). ${sellZone ? sellZone.detail : "Book profits now before gains erode."}`,
    };
  }

  if (holdForTarget && nearestTarget) {
    const targetPnl = ((nearestTarget.price - entryPrice) / entryPrice) * 100;
    const extraUpside = ((nearestTarget.price - currentPrice) / currentPrice) * 100;
    return {
      verdict: "HOLD_FOR_TARGET",
      target_price: nearestTarget.price,
      target_pnl_pct: Math.round(targetPnl * 100) / 100,
      stop_price: bestStop,
      reasoning: `DON'T SELL YET! Up ${pnlPct.toFixed(1)}% but stock can reach ₹${nearestTarget.price.toFixed(2)} (+${extraUpside.toFixed(1)}% more = ${targetPnl.toFixed(1)}% total). ${holdForTarget.detail}. Set stop at ₹${bestStop?.toFixed(2) ?? "N/A"} to protect profits.`,
    };
  }

  if (holdForBand && nearestTarget) {
    const targetPnl = ((nearestTarget.price - entryPrice) / entryPrice) * 100;
    return {
      verdict: "HOLD_FOR_TARGET",
      target_price: nearestTarget.price,
      target_pnl_pct: Math.round(targetPnl * 100) / 100,
      stop_price: bestStop,
      reasoning: `Up ${pnlPct.toFixed(1)}% — stock still has room to run. Target ₹${nearestTarget.price.toFixed(2)} (${targetPnl.toFixed(1)}% gain). ${holdForBand.detail}. Protect with stop at ₹${bestStop?.toFixed(2) ?? "N/A"}.`,
    };
  }

  if (bullishWeight > bearishWeight && nearestTarget) {
    const targetPnl = ((nearestTarget.price - entryPrice) / entryPrice) * 100;
    return {
      verdict: "TRAIL_STOP",
      target_price: nearestTarget.price,
      target_pnl_pct: Math.round(targetPnl * 100) / 100,
      stop_price: bestStop,
      reasoning: `Up ${pnlPct.toFixed(1)}% with momentum still positive. Trail stop to ₹${bestStop?.toFixed(2) ?? "N/A"} and aim for ₹${nearestTarget.price.toFixed(2)} (${targetPnl.toFixed(1)}% total gain). If stop hits, you still lock in profits.`,
    };
  }

  // Default: modest profit, mixed signals
  return {
    verdict: "TRAIL_STOP",
    target_price: nearestTarget?.price ?? null,
    target_pnl_pct: nearestTarget ? Math.round(((nearestTarget.price - entryPrice) / entryPrice) * 10000) / 100 : null,
    stop_price: bestStop,
    reasoning: `Up ${pnlPct.toFixed(1)}% with mixed signals. Set trailing stop at ₹${bestStop?.toFixed(2) ?? "N/A"} to lock in gains. ${nearestTarget ? `Next target ₹${nearestTarget.price.toFixed(2)}.` : "No clear upside target — book partial profits."}`,
  };
}

async function buildAnalysis(
  ticker: string,
  entryPrice: number,
  quantity: number,
  invested: number,
  totalPortfolioValue: number,
  lossTolerance: number
): Promise<PositionExitAnalysis> {
  // Run exit plan and scoring/exit review in parallel
  const [exitPlan, scoring] = await Promise.all([
    computeExitPlan(ticker, entryPrice, quantity, lossTolerance),
    computeScoring(ticker).catch(() => null),
  ]);

  let exitReview: ExitReviewResult | null = null;
  if (scoring) {
    exitReview = await assessExitReview(ticker, scoring).catch(() => null);
  }

  const currentPrice = exitPlan.ltp;
  const pnlPct = entryPrice > 0 ? ((currentPrice - entryPrice) / entryPrice) * 100 : 0;
  const pnlAbs = (currentPrice - entryPrice) * quantity;
  const currentValue = currentPrice * quantity;

  const classification = mapClassification(exitPlan, exitReview);

  // Build targets from exit plan levels
  const targets = exitPlan.levels
    .filter((l) => l.type === "target")
    .slice(0, 3)
    .map((l, i) => ({
      label: `T${i + 1}`,
      price: l.price,
      pct: entryPrice > 0 ? Math.round(((l.price - entryPrice) / entryPrice) * 10000) / 100 : 0,
    }));

  // Merge reasons from both systems
  const reasons: string[] = [];
  if (exitReview) {
    reasons.push(...exitReview.reasons);
  }
  // Add key exit plan signals as reasons
  const bearishSignals = exitPlan.signals.filter((s) => s.type === "bearish").slice(0, 3);
  for (const s of bearishSignals) {
    if (!reasons.includes(s.detail)) reasons.push(s.detail);
  }
  if (reasons.length === 0) {
    reasons.push(exitPlan.summary);
  }

  const summary =
    exitReview && classification !== "hold"
      ? `${exitPlan.summary} ${exitReview.what_changed.length > 0 ? exitReview.what_changed[0] + "." : ""}`
      : exitPlan.summary;

  return {
    ticker,
    classification,
    urgency_score: exitPlan.urgency_score,
    summary: summary.trim(),
    reasons: reasons.slice(0, 6),
    entry_price: entryPrice,
    current_price: currentPrice,
    stop_loss: exitPlan.recommended_stop,
    targets,
    risk_reward: exitPlan.risk_reward_ratio,
    pnl_pct: Math.round(pnlPct * 100) / 100,
    pnl_abs: Math.round(pnlAbs * 100) / 100,
    quantity,
    current_value: Math.round(currentValue * 100) / 100,
    signals: extractSignals(exitPlan, scoring),
    portfolio_weight: totalPortfolioValue > 0 ? Math.round((currentValue / totalPortfolioValue) * 10000) / 100 : 0,
    suggested_action: buildSuggestedAction(classification, exitPlan),
    profit_advisor: buildProfitAdvisor(exitPlan, entryPrice, currentPrice, pnlPct),
  };
}

// ── Public API ─────────────────────────────────────────────────────────

export async function analyzeAllPositions(lossTolerance: number = 15, userId?: string): Promise<PositionExitAnalysis[]> {
  const positions = await getAllPositions(userId);
  const active = positions.filter((p) => p.quantity > 0);

  if (active.length === 0) return [];

  // Get approximate total portfolio value for weight calculation
  let totalPortfolioValue = 0;
  try {
    const provider = getProvider();
    const quotes = await Promise.allSettled(active.map((p) => provider.getQuote(p.ticker)));
    for (let i = 0; i < active.length; i++) {
      const q = quotes[i];
      if (q && q.status === "fulfilled") {
        totalPortfolioValue += q.value.ltp * active[i].quantity;
      } else {
        totalPortfolioValue += active[i].invested;
      }
    }
  } catch {
    totalPortfolioValue = active.reduce((s, p) => s + p.invested, 0);
  }

  // Process in batches of 5
  const BATCH = 5;
  const results: PositionExitAnalysis[] = [];

  for (let i = 0; i < active.length; i += BATCH) {
    const batch = active.slice(i, i + BATCH);
    const settled = await Promise.allSettled(
      batch.map((p) =>
        buildAnalysis(p.ticker, p.avg_cost, p.quantity, p.invested, totalPortfolioValue, lossTolerance)
      )
    );
    for (const r of settled) {
      if (r.status === "fulfilled") results.push(r.value);
    }
  }

  // Sort by urgency descending
  results.sort((a, b) => b.urgency_score - a.urgency_score);
  return results;
}

export async function analyzePosition(ticker: string, lossTolerance: number = 15, userId?: string): Promise<PositionExitAnalysis> {
  const pos = await getPosition(ticker.toUpperCase(), userId);
  if (pos.quantity <= 0) throw new Error(`No active position in ${ticker}`);

  // Get portfolio value for weight
  let totalPortfolioValue = pos.invested;
  try {
    const allPos = await getAllPositions(userId);
    const provider = getProvider();
    const quotes = await Promise.allSettled(allPos.filter((p) => p.quantity > 0).map((p) => provider.getQuote(p.ticker)));
    totalPortfolioValue = 0;
    const activeAll = allPos.filter((p) => p.quantity > 0);
    for (let i = 0; i < activeAll.length; i++) {
      const q = quotes[i];
      if (q && q.status === "fulfilled") {
        totalPortfolioValue += q.value.ltp * activeAll[i].quantity;
      } else {
        totalPortfolioValue += activeAll[i].invested;
      }
    }
  } catch { /* fallback to invested */ }

  return buildAnalysis(ticker.toUpperCase(), pos.avg_cost, pos.quantity, pos.invested, totalPortfolioValue, lossTolerance);
}
