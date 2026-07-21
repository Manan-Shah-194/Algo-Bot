import { type ScoringResult } from "./scoring";
import { getRecHistory, type RecHistoryEntry } from "./rec-history";
import { one } from "./db";

// ── Types ──────────────────────────────────────────────────────────────────

export type ExitClassification = "HOLD" | "WATCH_CLOSELY" | "REDUCE_REVIEW" | "EXIT_REVIEW";

export type TrendClassification =
  | "IMPROVING"
  | "STABLE"
  | "DETERIORATING"
  | "SHARPLY_DETERIORATING"
  | "INSUFFICIENT_HISTORY";

export interface ExitReviewResult {
  ticker: string;
  classification: ExitClassification;
  trend: TrendClassification;
  medium_score: number;
  long_score: number;
  rs_classification: string;
  reasons: string[];
  risks: string[];
  what_changed: string[];
  what_would_improve: string[];
  thesis_invalidated: boolean;
  data_quality: number;
}

// ── Recommendation Trend ───────────────────────────────────────────────────

function classifyTrend(history: RecHistoryEntry[]): TrendClassification {
  if (history.length < 3) return "INSUFFICIENT_HISTORY";

  const recent = history.slice(0, Math.min(5, history.length));
  const older = history.slice(Math.min(5, history.length), Math.min(10, history.length));

  if (older.length === 0) {
    // Only have recent data — check direction within recent
    const first = recent[recent.length - 1]!;
    const last = recent[0]!;
    const delta = last.combined_score - first.combined_score;

    if (delta >= 8) return "IMPROVING";
    if (delta <= -15) return "SHARPLY_DETERIORATING";
    if (delta <= -5) return "DETERIORATING";
    return "STABLE";
  }

  const recentAvg = recent.reduce((s, r) => s + r.combined_score, 0) / recent.length;
  const olderAvg = older.reduce((s, r) => s + r.combined_score, 0) / older.length;
  const delta = recentAvg - olderAvg;

  // Also check if factor scores are consistently dropping
  const recentTech = recent.filter(r => r.technical_score != null).map(r => r.technical_score!);
  const olderTech = older.filter(r => r.technical_score != null).map(r => r.technical_score!);
  const techDelta = recentTech.length > 0 && olderTech.length > 0
    ? (recentTech.reduce((s, v) => s + v, 0) / recentTech.length) -
      (olderTech.reduce((s, v) => s + v, 0) / olderTech.length)
    : 0;

  if (delta >= 8) return "IMPROVING";
  if (delta <= -15 || (delta <= -8 && techDelta <= -10)) return "SHARPLY_DETERIORATING";
  if (delta <= -5) return "DETERIORATING";
  return "STABLE";
}

// ── Evidence Groups ────────────────────────────────────────────────────────
// Exit review requires agreement across multiple independent groups

interface EvidenceGroup {
  name: string;
  negative: boolean;
  detail: string;
}

function collectEvidenceGroups(r: ScoringResult, trend: TrendClassification): EvidenceGroup[] {
  const groups: EvidenceGroup[] = [];
  const td = r.technical_details;
  const med = r.horizons.medium;
  const lng = r.horizons.long;

  // 1. Score trend
  if (trend === "SHARPLY_DETERIORATING") {
    groups.push({ name: "score_trend", negative: true, detail: "Recommendation score sharply deteriorating" });
  } else if (trend === "DETERIORATING") {
    groups.push({ name: "score_trend", negative: true, detail: "Recommendation score deteriorating" });
  } else {
    groups.push({ name: "score_trend", negative: false, detail: "Score trend stable or improving" });
  }

  // 2. Technical breakdown
  if (td.trend_score < 25 && td.momentum_score < 30) {
    groups.push({ name: "technical", negative: true, detail: "Technical structure broken — weak trend and momentum" });
  } else if (td.trend_score < 35) {
    groups.push({ name: "technical", negative: true, detail: "Weak trend structure" });
  } else {
    groups.push({ name: "technical", negative: false, detail: "Technical structure intact" });
  }

  // 3. Relative strength
  const rsClass = r.relative_strength.classification;
  if (rsClass === "LAGGARD") {
    groups.push({ name: "relative_strength", negative: true, detail: "Stock is a market laggard" });
  } else if (rsClass === "WEAKENING") {
    groups.push({ name: "relative_strength", negative: true, detail: "Relative strength deteriorating" });
  } else {
    groups.push({ name: "relative_strength", negative: false, detail: "Relative strength acceptable" });
  }

  // 4. Fundamental deterioration
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) {
    groups.push({ name: "fundamental", negative: true, detail: "Fundamental quality weak" });
  } else {
    groups.push({ name: "fundamental", negative: false, detail: "Fundamentals acceptable" });
  }

  // 5. Valuation risk
  if (r.factors.valuation.available && r.factors.valuation.score < 25) {
    groups.push({ name: "valuation", negative: true, detail: "Valuation significantly stretched" });
  } else {
    groups.push({ name: "valuation", negative: false, detail: "Valuation not extreme" });
  }

  // 6. Sentiment pressure
  if (r.factors.sentiment.available && r.factors.sentiment.score < 30) {
    groups.push({ name: "sentiment", negative: true, detail: "Strong negative sentiment" });
  } else {
    groups.push({ name: "sentiment", negative: false, detail: "Sentiment not alarming" });
  }

  // 7. Risk score
  if (r.factors.risk.available && r.factors.risk.score < 30) {
    groups.push({ name: "risk", negative: true, detail: "Risk profile deteriorated" });
  } else {
    groups.push({ name: "risk", negative: false, detail: "Risk profile acceptable" });
  }

  // 8. Medium + Long term outlook
  if (med.combined_score <= 35 && lng.combined_score <= 35) {
    groups.push({ name: "outlook", negative: true, detail: "Both medium and long-term outlooks are bearish" });
  } else if (med.combined_score <= 35) {
    groups.push({ name: "outlook", negative: true, detail: "Medium-term outlook is bearish" });
  } else {
    groups.push({ name: "outlook", negative: false, detail: "Outlook acceptable" });
  }

  // 9. Market regime (weak signal — supporting only)
  if (r.market_context.regime === "STRONG_BEAR") {
    groups.push({ name: "regime", negative: true, detail: "Market in strong bear regime" });
  } else {
    groups.push({ name: "regime", negative: false, detail: "Market regime not extreme" });
  }

  return groups;
}

// ── Classification Logic ───────────────────────────────────────────────────

function classifyExit(
  negativeCount: number,
  trend: TrendClassification,
  r: ScoringResult,
  thesisInvalidated: boolean
): ExitClassification {
  const med = r.horizons.medium.combined_score;
  const lng = r.horizons.long.combined_score;

  // EXIT_REVIEW: requires agreement across multiple independent evidence groups
  // OR sustained multi-factor deterioration
  if (negativeCount >= 5 || (negativeCount >= 4 && trend === "SHARPLY_DETERIORATING")) {
    return "EXIT_REVIEW";
  }

  // Thesis invalidation with other weakness
  if (thesisInvalidated && negativeCount >= 2) {
    return "EXIT_REVIEW";
  }

  // REDUCE_REVIEW: multiple deterioration signals
  if (negativeCount >= 3 || (negativeCount >= 2 && trend === "SHARPLY_DETERIORATING")) {
    return "REDUCE_REVIEW";
  }

  // WATCH_CLOSELY: at least one meaningful concern
  // But one weak signal alone should NOT trigger EXIT or REDUCE
  if (negativeCount >= 1) {
    return "WATCH_CLOSELY";
  }

  // Strong position → HOLD
  // Note: profitable/losing position is NOT used — this is intentional
  return "HOLD";
}

// ── Explainability ─────────────────────────────────────────────────────────

function buildWhatChanged(groups: EvidenceGroup[]): string[] {
  return groups
    .filter(g => g.negative)
    .map(g => g.detail);
}

function buildWhatWouldImprove(r: ScoringResult, trend: TrendClassification): string[] {
  const items: string[] = [];
  const td = r.technical_details;

  if (td.trend_score < 40) items.push("Price recovering above key moving averages");
  if (td.momentum_score < 35) items.push("Momentum turning positive (RSI, MACD)");
  if (r.relative_strength.classification === "LAGGARD" || r.relative_strength.classification === "WEAKENING") {
    items.push("Relative strength vs NIFTY improving");
  }
  if (r.factors.fundamental.available && r.factors.fundamental.score < 40) {
    items.push("Fundamental metrics stabilizing");
  }
  if (trend === "DETERIORATING" || trend === "SHARPLY_DETERIORATING") {
    items.push("Score trend stabilizing or reversing upward");
  }
  if (r.factors.sentiment.available && r.factors.sentiment.score < 35) {
    items.push("Negative sentiment abating");
  }

  if (items.length === 0) items.push("Current position looks healthy");

  return items.slice(0, 4);
}

function buildExitReasons(groups: EvidenceGroup[], classification: ExitClassification): string[] {
  if (classification === "HOLD") {
    const positives = groups.filter(g => !g.negative).map(g => g.detail);
    return positives.length > 0 ? positives.slice(0, 3) : ["No significant concerns identified"];
  }
  return groups.filter(g => g.negative).map(g => g.detail).slice(0, 5);
}

function buildExitRisks(r: ScoringResult, trend: TrendClassification): string[] {
  const risks: string[] = [];

  if (trend === "SHARPLY_DETERIORATING") risks.push("Score declining rapidly across multiple snapshots");
  if (trend === "DETERIORATING") risks.push("Gradual deterioration in recommendation scores");

  const rs = r.relative_strength;
  if (rs.classification === "LAGGARD" && rs.relative_1m != null && rs.relative_1m < -10) {
    risks.push("Significantly underperforming the market short-term");
  }

  if (r.factors.risk.available && r.factors.risk.score < 30) {
    risks.push("Risk metrics (volatility, drawdown) elevated");
  }

  if (r.market_context.regime === "STRONG_BEAR" || r.market_context.regime === "BEAR") {
    risks.push("Broad market weakness may persist");
  }

  if (risks.length === 0) risks.push("No elevated risks identified");

  return risks.slice(0, 4);
}

// ── Main Exit Review ───────────────────────────────────────────────────────

export async function assessExitReview(
  ticker: string,
  r: ScoringResult
): Promise<ExitReviewResult> {
  // Fetch recommendation history for trend classification
  const history = await getRecHistory(ticker, "medium", 10);
  const trend = classifyTrend(history);

  // Check thesis invalidation
  let thesisInvalidated = false;
  try {
    const thesis = await one<{ invalidation_price: number | null }>(
      "SELECT invalidation_price FROM thesis WHERE ticker = ?",
      [ticker.toUpperCase()]
    );
    if (thesis?.invalidation_price != null && r.indicators) {
      thesisInvalidated = r.indicators.price <= thesis.invalidation_price;
    }
  } catch { /* thesis table might not exist */ }

  // Collect evidence groups
  const groups = collectEvidenceGroups(r, trend);
  const negativeCount = groups.filter(g => g.negative).length;

  // Classify
  const classification = classifyExit(negativeCount, trend, r, thesisInvalidated);

  return {
    ticker: r.ticker,
    classification,
    trend,
    medium_score: r.horizons.medium.combined_score,
    long_score: r.horizons.long.combined_score,
    rs_classification: r.relative_strength.classification,
    reasons: buildExitReasons(groups, classification),
    risks: buildExitRisks(r, trend),
    what_changed: buildWhatChanged(groups),
    what_would_improve: buildWhatWouldImprove(r, trend),
    thesis_invalidated: thesisInvalidated,
    data_quality: r.data_quality,
  };
}

export { classifyTrend };
