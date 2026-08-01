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
  };
}

// ── Public API ─────────────────────────────────────────────────────────

export async function analyzeAllPositions(lossTolerance: number = 15): Promise<PositionExitAnalysis[]> {
  const positions = await getAllPositions();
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

export async function analyzePosition(ticker: string, lossTolerance: number = 15): Promise<PositionExitAnalysis> {
  const pos = await getPosition(ticker.toUpperCase());
  if (pos.quantity <= 0) throw new Error(`No active position in ${ticker}`);

  // Get portfolio value for weight
  let totalPortfolioValue = pos.invested;
  try {
    const allPos = await getAllPositions();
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
