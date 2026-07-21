// Opportunity Classification Rules — modular, rule-based category detection.
//
// Each rule is a pure function: ScoringResult → OpportunityCategoryResult | null.
// Returning null means the stock does not match that category.
// New categories can be added by defining a new rule function and registering
// it in the exported RULES array — no other file needs to change.

import type { ScoringResult } from "./scoring";
import type { OpportunityCategoryResult, OpportunityCategoryType } from "./opportunity-types";

export interface ClassificationRule {
  type: OpportunityCategoryType;
  evaluate: (r: ScoringResult) => OpportunityCategoryResult | null;
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ── Quality Compounder ──────────────────────────────────────────────────────
// High-quality business with consistent fundamentals, good earnings quality,
// and reasonable valuation — the kind of stock you buy and hold for years.

function qualityCompounder(r: ScoringResult): OpportunityCategoryResult | null {
  const fd = r.fundamental_details;
  if (!fd) return null;

  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;
  let checks = 0;

  if (fd.business_quality.available && fd.business_quality.score >= 65) {
    score += 20;
    reasons.push("High long-term business quality");
    strengths.push(`Business quality score: ${fd.business_quality.score}`);
  }
  checks++;

  if (fd.earnings_quality.available && fd.earnings_quality.score >= 60) {
    score += 20;
    reasons.push("Earnings backed by real cash flow");
    strengths.push(`Earnings quality score: ${fd.earnings_quality.score}`);
  }
  checks++;

  if (fd.profitability.available && fd.profitability.score >= 60) {
    score += 15;
    strengths.push(`Strong profitability: ${fd.profitability.score}`);
  }
  checks++;

  if (fd.consistency.available && fd.consistency.score >= 55) {
    score += 15;
    strengths.push("Consistent financial track record");
  }
  checks++;

  if (fd.balance_sheet.available && fd.balance_sheet.score >= 55) {
    score += 10;
    strengths.push("Healthy balance sheet");
  }
  checks++;

  if (r.factors.valuation.available && r.factors.valuation.score >= 40) {
    score += 10;
  } else if (r.factors.valuation.available && r.factors.valuation.score < 30) {
    concerns.push("Valuation is stretched");
    score -= 5;
  }
  checks++;

  if (r.horizons.long.combined_score >= 60) {
    score += 10;
    strengths.push("Long-term outlook is positive");
  }

  if (r.factors.risk.available && r.factors.risk.score < 35) {
    concerns.push("Elevated risk profile");
  }

  if (score < 50) return null;

  return {
    type: "QUALITY_COMPOUNDER",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Value Opportunity ───────────────────────────────────────────────────────
// Attractively valued stock with decent fundamentals — the market may be
// underpricing it relative to its quality.

function valueOpportunity(r: ScoringResult): OpportunityCategoryResult | null {
  if (!r.factors.valuation.available) return null;

  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  if (r.factors.valuation.score >= 65) {
    score += 30;
    reasons.push("Valuation is attractive for its sector");
    strengths.push(`Valuation score: ${r.factors.valuation.score}`);
  } else if (r.factors.valuation.score >= 55) {
    score += 15;
    reasons.push("Valuation is reasonable");
  } else {
    return null;
  }

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 55) {
    score += 20;
    strengths.push("Fundamentals support the value case");
  } else if (r.factors.fundamental.available && r.factors.fundamental.score < 40) {
    concerns.push("Weak fundamentals — value trap risk");
    score -= 10;
  }

  const fd = r.fundamental_details;
  if (fd?.earnings_quality.available && fd.earnings_quality.score >= 55) {
    score += 15;
    strengths.push("Earnings quality supports value thesis");
  }

  if (fd?.business_quality.available && fd.business_quality.score >= 55) {
    score += 10;
    strengths.push("Business quality reduces value trap risk");
  }

  if (r.horizons.long.combined_score >= 55) {
    score += 10;
    strengths.push("Long-term outlook supports value thesis");
  }

  if (r.technical_details.trend_score < 30) {
    concerns.push("Weak trend may indicate falling knife");
  }

  if (r.relative_strength.classification === "LAGGARD") {
    concerns.push("Underperforming the market — patience needed");
  }

  if (score < 40) return null;

  return {
    type: "VALUE_OPPORTUNITY",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Turnaround Candidate ────────────────────────────────────────────────────
// Stock that has been weak but is showing early signs of improvement —
// technical momentum recovering, fundamentals not terrible.

function turnaroundCandidate(r: ScoringResult): OpportunityCategoryResult | null {
  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  const td = r.technical_details;
  const rs = r.relative_strength;

  const hasWeakPast =
    (rs.classification === "LAGGARD" || rs.classification === "WEAKENING") ||
    r.horizons.long.combined_score < 45;

  if (!hasWeakPast) return null;

  const momentumImproving = td.momentum_score >= 45 && td.momentum_score < 65;
  const trendRecovering = td.trend_score >= 35 && td.trend_score < 60;

  if (momentumImproving) {
    score += 25;
    reasons.push("Momentum is recovering from weak levels");
    strengths.push("Early momentum improvement detected");
  }

  if (trendRecovering) {
    score += 20;
    strengths.push("Trend structure stabilizing");
  }

  if (rs.classification === "IMPROVING") {
    score += 20;
    reasons.push("Relative strength improving vs market");
    strengths.push("RS turning around");
  }

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 45) {
    score += 15;
    strengths.push("Fundamentals are not broken");
  }

  if (r.factors.valuation.available && r.factors.valuation.score >= 55) {
    score += 10;
    strengths.push("Attractive valuation after decline");
  }

  const fd = r.fundamental_details;
  if (fd?.business_quality.available && fd.business_quality.score < 35) {
    concerns.push("Underlying business quality is weak");
    score -= 10;
  }

  if (r.factors.risk.available && r.factors.risk.score < 30) {
    concerns.push("Risk profile remains elevated");
  }

  concerns.push("Turnarounds are inherently uncertain");

  if (score < 35) return null;

  return {
    type: "TURNAROUND_CANDIDATE",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Momentum Leader ─────────────────────────────────────────────────────────
// Stock with strong price momentum, good trend structure, and confirming
// volume — riding a clear wave.

function momentumLeader(r: ScoringResult): OpportunityCategoryResult | null {
  const td = r.technical_details;
  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  if (td.trend_score >= 65) {
    score += 25;
    reasons.push("Strong uptrend structure");
    strengths.push(`Trend score: ${td.trend_score}`);
  } else {
    return null;
  }

  if (td.momentum_score >= 60) {
    score += 25;
    reasons.push("Positive momentum across indicators");
    strengths.push(`Momentum score: ${td.momentum_score}`);
  } else if (td.momentum_score >= 50) {
    score += 10;
  } else {
    return null;
  }

  if (td.volume_score >= 55) {
    score += 15;
    strengths.push("Volume confirms the move");
  }

  if (td.trend_strength_score >= 55) {
    score += 10;
    strengths.push("Trend strength is healthy (ADX)");
  }

  if (r.horizons.short.combined_score >= 60) {
    score += 10;
    strengths.push("Short-term outlook is bullish");
  }

  if (r.relative_strength.classification === "MARKET_LEADER") {
    score += 10;
    strengths.push("Outperforming the market");
  }

  if (r.indicators?.supportResistance?.distanceToResistance != null &&
      r.indicators.supportResistance.distanceToResistance < 2) {
    concerns.push("Near resistance — potential pause ahead");
  }

  if (r.indicators?.rsi14 != null && r.indicators.rsi14 > 75) {
    concerns.push("RSI is overbought — may be extended");
  }

  if (r.market_context.regime === "STRONG_BEAR" || r.market_context.regime === "BEAR") {
    concerns.push("Broad market is bearish — momentum may stall");
    score -= 5;
  }

  if (score < 50) return null;

  return {
    type: "MOMENTUM_LEADER",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Breakout Candidate ──────────────────────────────────────────────────────
// Stock near or at a breakout from consolidation — volatility compression
// or proximity to resistance with building momentum.

function breakoutCandidate(r: ScoringResult): OpportunityCategoryResult | null {
  const ind = r.indicators;
  const td = r.technical_details;
  if (!ind?.supportResistance) return null;

  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  const sr = ind.supportResistance;

  if (sr.isBreakout) {
    score += 30;
    reasons.push("Breakout from recent range detected");
    if (ind.breakoutVolume) {
      score += 15;
      strengths.push("Breakout confirmed by volume surge");
    } else {
      concerns.push("Breakout lacks volume confirmation");
    }
  } else if (sr.distanceToResistance != null && sr.distanceToResistance < 3) {
    score += 20;
    reasons.push("Price is close to resistance — breakout setup");
  } else {
    return null;
  }

  if (ind.volState === "contraction") {
    score += 15;
    reasons.push("Volatility compression — coiled for a move");
    strengths.push("Tight price action preceding the breakout");
  }

  if (td.momentum_score >= 50) {
    score += 10;
    strengths.push("Momentum supports the breakout direction");
  }

  if (td.trend_score >= 50) {
    score += 10;
    strengths.push("Underlying trend is supportive");
  }

  if (r.relative_strength.classification === "MARKET_LEADER" ||
      r.relative_strength.classification === "IMPROVING") {
    score += 5;
    strengths.push("Relative strength is positive");
  }

  if (r.factors.risk.available && r.factors.risk.score < 35) {
    concerns.push("Elevated risk — breakout could be a false signal");
  }

  if (score < 35) return null;

  return {
    type: "BREAKOUT_CANDIDATE",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Break & Retest ──────────────────────────────────────────────────────────
// Stock that broke out previously and has pulled back to retest the breakout
// level — a classic continuation entry.

function breakAndRetest(r: ScoringResult): OpportunityCategoryResult | null {
  const ind = r.indicators;
  const td = r.technical_details;
  if (!ind?.supportResistance) return null;

  const sr = ind.supportResistance;
  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  const pullbackInUptrend = td.trend_score >= 55 && td.momentum_score < 50 && td.momentum_score >= 25;
  const nearSupport = sr.distanceToSupport != null && sr.distanceToSupport < 4;

  if (!pullbackInUptrend || !nearSupport) return null;

  score += 30;
  reasons.push("Pullback to support in an uptrend — potential retest entry");

  if (td.trend_score >= 65) {
    score += 15;
    strengths.push("Strong underlying trend structure");
  }

  if (ind.macd?.histogramRising) {
    score += 10;
    strengths.push("MACD histogram turning up — momentum recovering");
  }

  if (td.volume_score >= 45) {
    score += 10;
    strengths.push("Volume behavior is acceptable");
  }

  if (r.relative_strength.classification === "MARKET_LEADER" ||
      r.relative_strength.classification === "IMPROVING") {
    score += 10;
    strengths.push("Relative strength supports the setup");
  }

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 55) {
    score += 5;
    strengths.push("Fundamental backdrop supports the retest");
  }

  if (td.momentum_score < 30) {
    concerns.push("Momentum is weak — retest may fail");
  }

  if (r.factors.risk.available && r.factors.risk.score < 35) {
    concerns.push("Elevated volatility around the retest level");
  }

  if (score < 40) return null;

  return {
    type: "BREAK_AND_RETEST",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── High Relative Strength ──────────────────────────────────────────────────
// Stock consistently outperforming the broader market across multiple
// time frames.

function highRelativeStrength(r: ScoringResult): OpportunityCategoryResult | null {
  const rs = r.relative_strength;
  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  if (rs.classification === "MARKET_LEADER") {
    score += 35;
    reasons.push("Consistently outperforming the broader market");
    strengths.push(`Relative strength score: ${rs.score}`);
  } else if (rs.classification === "IMPROVING" && rs.score >= 60) {
    score += 20;
    reasons.push("Relative strength improving and above average");
  } else {
    return null;
  }

  if (rs.score >= 75) {
    score += 15;
    strengths.push("RS score is in the top tier");
  }

  if (r.technical_details.trend_score >= 55) {
    score += 15;
    strengths.push("Price trend aligns with relative strength");
  }

  if (r.horizons.medium.combined_score >= 55) {
    score += 10;
    strengths.push("Medium-term outlook is positive");
  }

  const fd = r.fundamental_details;
  if (fd?.business_quality.available && fd.business_quality.score >= 55) {
    score += 10;
    strengths.push("Business quality underpins the outperformance");
  }

  if (r.market_context.regime === "STRONG_BEAR" || r.market_context.regime === "BEAR") {
    if (rs.classification === "MARKET_LEADER") {
      strengths.push("Outperforming even in a weak market — defensive strength");
      score += 5;
    }
  }

  if (r.factors.valuation.available && r.factors.valuation.score < 30) {
    concerns.push("Valuation is expensive — outperformance may be priced in");
  }

  if (r.indicators?.rsi14 != null && r.indicators.rsi14 > 75) {
    concerns.push("May be overextended in the short term");
  }

  if (score < 40) return null;

  return {
    type: "HIGH_RELATIVE_STRENGTH",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Low Risk Compounder ─────────────────────────────────────────────────────
// Conservative pick — low volatility, solid fundamentals, decent risk score,
// and a healthy balance sheet. Suitable for risk-averse investors.

function lowRiskCompounder(r: ScoringResult): OpportunityCategoryResult | null {
  if (!r.factors.risk.available) return null;

  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  if (r.factors.risk.score >= 60) {
    score += 25;
    reasons.push("Low risk profile");
    strengths.push(`Risk score: ${r.factors.risk.score}`);
  } else {
    return null;
  }

  const fd = r.fundamental_details;

  if (fd?.balance_sheet.available && fd.balance_sheet.score >= 60) {
    score += 15;
    strengths.push("Conservative balance sheet");
  }

  if (fd?.profitability.available && fd.profitability.score >= 55) {
    score += 15;
    strengths.push("Consistent profitability");
  }

  if (fd?.consistency.available && fd.consistency.score >= 55) {
    score += 10;
    strengths.push("Stable financial track record");
  }

  if (fd?.earnings_quality.available && fd.earnings_quality.score >= 55) {
    score += 10;
    strengths.push("Earnings supported by cash flow");
  }

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 55) {
    score += 10;
    reasons.push("Solid fundamental quality");
  }

  if (r.horizons.long.combined_score >= 55) {
    score += 10;
    strengths.push("Positive long-term outlook");
  }

  if (r.technical_details.trend_score < 35) {
    concerns.push("Trend is currently weak despite low volatility");
  }

  if (r.factors.valuation.available && r.factors.valuation.score < 35) {
    concerns.push("Valuation is not cheap");
  }

  if (score < 45) return null;

  return {
    type: "LOW_RISK_COMPOUNDER",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Recovery Candidate ──────────────────────────────────────────────────────
// Stock that has fallen significantly but has decent underlying fundamentals
// and may be oversold — potential for mean reversion.

function recoveryCandidate(r: ScoringResult): OpportunityCategoryResult | null {
  const td = r.technical_details;
  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  const isBeatDown = td.trend_score < 40 || (r.indicators?.rsi14 != null && r.indicators.rsi14 < 35);
  if (!isBeatDown) return null;

  score += 15;
  reasons.push("Stock has seen significant price weakness");

  if (r.indicators?.rsi14 != null && r.indicators.rsi14 < 30) {
    score += 10;
    strengths.push("RSI indicates oversold conditions");
  }

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 50) {
    score += 20;
    reasons.push("Fundamentals remain intact despite price decline");
    strengths.push("Fundamental quality hasn't deteriorated proportionally");
  }

  const fd = r.fundamental_details;
  if (fd?.business_quality.available && fd.business_quality.score >= 50) {
    score += 15;
    strengths.push("Underlying business quality is reasonable");
  }

  if (fd?.earnings_quality.available && fd.earnings_quality.score >= 50) {
    score += 10;
    strengths.push("Earnings still backed by cash flow");
  }

  if (r.factors.valuation.available && r.factors.valuation.score >= 55) {
    score += 15;
    reasons.push("Valuation has become attractive after the decline");
    strengths.push("Price decline may have created a value opportunity");
  }

  if (r.relative_strength.classification === "IMPROVING") {
    score += 10;
    strengths.push("Relative strength starting to recover");
  }

  if (r.factors.risk.available && r.factors.risk.score < 25) {
    concerns.push("Very high risk — could fall further");
  }

  concerns.push("Catching falling knives requires patience and discipline");

  if (td.momentum_score < 25) {
    concerns.push("No momentum reversal signal yet");
  }

  if (score < 35) return null;

  return {
    type: "RECOVERY_CANDIDATE",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Watchlist Candidate ─────────────────────────────────────────────────────
// Not quite ready for action but worth monitoring — mixed signals with
// some positive elements that could improve.

function watchlistCandidate(r: ScoringResult): OpportunityCategoryResult | null {
  const reasons: string[] = [];
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;

  const medScore = r.horizons.medium.combined_score;
  if (medScore >= 45 && medScore < 60) {
    score += 20;
    reasons.push("Medium-term outlook is mixed but not negative");
  } else if (medScore >= 60) {
    return null;
  } else {
    return null;
  }

  const positiveSigs: string[] = [];
  const negativeSigs: string[] = [];

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 55) {
    positiveSigs.push("Decent fundamental quality");
  }
  if (r.factors.valuation.available && r.factors.valuation.score >= 55) {
    positiveSigs.push("Reasonable valuation");
  }
  if (r.relative_strength.classification === "IMPROVING") {
    positiveSigs.push("Relative strength improving");
  }
  const fd = r.fundamental_details;
  if (fd?.business_quality.available && fd.business_quality.score >= 55) {
    positiveSigs.push("Good business quality");
  }

  if (r.technical_details.trend_score < 40) {
    negativeSigs.push("Trend is currently weak");
  }
  if (r.technical_details.momentum_score < 35) {
    negativeSigs.push("Momentum is negative");
  }
  if (r.factors.risk.available && r.factors.risk.score < 35) {
    negativeSigs.push("Elevated risk");
  }

  if (positiveSigs.length < 1) return null;
  if (negativeSigs.length < 1) return null;

  score += positiveSigs.length * 10;
  strengths.push(...positiveSigs);
  concerns.push(...negativeSigs);
  reasons.push("Mixed signals with some positive elements worth watching");

  if (score < 30) return null;

  return {
    type: "WATCHLIST_CANDIDATE",
    confidence: clamp(score),
    reasons,
    strengths,
    concerns,
  };
}

// ── Rule Registry ───────────────────────────────────────────────────────────
// Add new classification rules here. The classifier runs them all and
// returns every match — a stock can belong to multiple categories.

export const RULES: ClassificationRule[] = [
  { type: "QUALITY_COMPOUNDER", evaluate: qualityCompounder },
  { type: "VALUE_OPPORTUNITY", evaluate: valueOpportunity },
  { type: "TURNAROUND_CANDIDATE", evaluate: turnaroundCandidate },
  { type: "MOMENTUM_LEADER", evaluate: momentumLeader },
  { type: "BREAKOUT_CANDIDATE", evaluate: breakoutCandidate },
  { type: "BREAK_AND_RETEST", evaluate: breakAndRetest },
  { type: "HIGH_RELATIVE_STRENGTH", evaluate: highRelativeStrength },
  { type: "LOW_RISK_COMPOUNDER", evaluate: lowRiskCompounder },
  { type: "RECOVERY_CANDIDATE", evaluate: recoveryCandidate },
  { type: "WATCHLIST_CANDIDATE", evaluate: watchlistCandidate },
];
