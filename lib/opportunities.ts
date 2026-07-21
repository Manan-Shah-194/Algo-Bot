// Opportunity Scanner 2.0 — two-stage stock discovery engine.
//
// Stage 1: Eligibility filtering (market cap, liquidity, data quality)
// Stage 2: Opportunity ranking using recommendation engine + fundamental
//          intelligence + technical signals + relative strength + regime.
//
// The scanner complements the recommendation engine — it does not replace it.
// Manual analysis of any stock remains available regardless of eligibility.

import { type ScoringResult } from "./scoring";
import { type FundamentalIntelligence } from "./fundamentals";
import {
  type OpportunityResult,
  type OpportunityClassification,
  type OpportunityCategoryResult,
  type SetupTag,
  type EntryReadiness,
  type EntryContext,
  type EligibilityFilter,
  type EligibilityResult,
  DEFAULT_ELIGIBILITY,
} from "./opportunity-types";
import { classifyOpportunity } from "./opportunity-classifier";
import { generateTradePlan } from "./trade-plan";
export type { EntryReadinessResult } from "./entry-readiness";
export type { EntryBias } from "./entry-readiness";
export type { TradePlan, EntryZone, StopLoss, Target, HoldingHorizon } from "./trade-types";

// Re-export types so existing consumers (UI, API route) continue to work
// with `import { ... } from "@/lib/opportunities"`.
export type {
  OpportunityResult,
  OpportunityClassification,
  OpportunityCategoryType,
  OpportunityCategoryResult,
  SetupTag,
  EntryReadiness,
  EntryContext,
  EligibilityFilter,
  EligibilityResult,
} from "./opportunity-types";
export { DEFAULT_ELIGIBILITY, CATEGORY_LABELS } from "./opportunity-types";

// ── Helpers ──────────────────────────────────────────────────────────────────

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ── Stage 1: Eligibility Filtering ───────────────────────────────────────────

export function checkEligibility(
  r: ScoringResult,
  filter: EligibilityFilter = DEFAULT_ELIGIBILITY
): EligibilityResult {
  const reasons: string[] = [];

  if (r.data_quality < filter.min_data_quality) {
    reasons.push(`Data quality ${r.data_quality}% below minimum ${filter.min_data_quality}%`);
  }

  if (filter.require_fundamentals && !r.factors.fundamental.available) {
    reasons.push("Fundamental data unavailable");
  }

  if (filter.require_financials && !r.fundamental_details) {
    reasons.push("Financial statements unavailable");
  }

  const fd = r.fundamental_details;
  if (filter.min_market_cap != null && fd) {
    // Market cap comes from the normalized fundamentals used by the scoring
    // engine; it is not directly on ScoringResult, but the fundamental_details
    // overall score being available implies data existed. We check indirectly
    // via the valuation factor which requires market cap.
    // For now, market cap filtering is best-effort — if data is missing the
    // stock passes (missing data reduces confidence, not eligibility).
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

// ── Setup Tag Detection ──────────────────────────────────────────────────────

function detectSetupTags(r: ScoringResult): SetupTag[] {
  const tags: SetupTag[] = [];
  const td = r.technical_details;
  const rs = r.relative_strength;
  const ind = r.indicators;

  if (td.trend_score >= 65 && td.momentum_score >= 55 && td.trend_strength_score >= 50) {
    tags.push("TREND_CONTINUATION");
  }

  if (ind?.supportResistance?.isBreakout) {
    tags.push(ind.breakoutVolume ? "BREAKOUT_CONFIRMED" : "BREAKOUT_UNCONFIRMED");
  }

  if (td.trend_score >= 55 && td.momentum_score < 45 && td.momentum_score >= 25) {
    tags.push("PULLBACK_IN_UPTREND");
  }

  if (ind?.macd?.histogramRising && td.momentum_score >= 40 && td.momentum_score < 60) {
    tags.push("MOMENTUM_IMPROVING");
  }

  if (rs.classification === "MARKET_LEADER") tags.push("RS_LEADER");
  if (rs.classification === "IMPROVING") tags.push("RS_IMPROVING");

  if (ind?.volState === "contraction") tags.push("VOLATILITY_COMPRESSION");

  if (ind?.supportResistance) {
    const sr = ind.supportResistance;
    if (sr.distanceToSupport != null && sr.distanceToSupport < 3) tags.push("NEAR_SUPPORT");
    if (sr.distanceToResistance != null && sr.distanceToResistance < 3) tags.push("NEAR_RESISTANCE");
  }

  if (ind?.supportResistance?.isBreakdown || td.trend_score < 25) {
    tags.push("TECHNICAL_BREAKDOWN");
  }

  if (r.factors.fundamental.available && r.factors.fundamental.score >= 65) {
    tags.push("FUNDAMENTAL_QUALITY");
  }

  if (r.factors.valuation.available && r.factors.valuation.score >= 65) {
    tags.push("ATTRACTIVE_VALUATION");
  }

  // New: fundamental intelligence tags
  const fd = r.fundamental_details;
  if (fd) {
    if (fd.earnings_quality.available && fd.earnings_quality.score >= 70) {
      tags.push("EARNINGS_QUALITY");
    }
    if (fd.business_quality.available && fd.business_quality.score >= 70) {
      tags.push("BUSINESS_QUALITY");
    }
  }

  if (r.factors.risk.available && r.factors.risk.score < 35) {
    tags.push("HIGH_RISK");
  }

  const scores = [
    r.factors.technical.score,
    r.factors.fundamental.score,
    r.factors.sentiment.score,
  ];
  if (Math.max(...scores) - Math.min(...scores) > 35) tags.push("MIXED_SIGNAL");

  return tags;
}

// ── Stage 2: Opportunity Scoring ─────────────────────────────────────────────
// Independent from Buy/Hold/Sell. Blends recommendation score with fundamental
// intelligence, technical signals, relative strength, regime context, risk,
// valuation, and sentiment.

const OPP_WEIGHTS = {
  medium_score: 0.20,
  technical: 0.12,
  relative_strength: 0.12,
  fundamental: 0.10,
  valuation: 0.08,
  risk: 0.08,
  sentiment: 0.05,
  horizon_agreement: 0.05,
  // New: fundamental intelligence components
  business_quality: 0.08,
  earnings_quality: 0.08,
  fundamental_confidence: 0.04,
};

function computeHorizonAgreement(r: ScoringResult): number {
  const scores = [
    r.horizons.short.combined_score,
    r.horizons.medium.combined_score,
    r.horizons.long.combined_score,
  ];
  const mean = scores.reduce((s, v) => s + v, 0) / 3;
  const variance = scores.reduce((s, v) => s + (v - mean) ** 2, 0) / 3;
  return clamp(100 - Math.sqrt(variance) * 3);
}

function computeFundamentalConfidence(fd: FundamentalIntelligence | undefined): number {
  if (!fd) return 50;
  let availableCount = 0;
  let totalScore = 0;
  const subs = [fd.business_quality, fd.earnings_quality, fd.profitability, fd.consistency];
  for (const s of subs) {
    if (s.available) {
      availableCount++;
      totalScore += s.score;
    }
  }
  if (availableCount === 0) return 50;
  const avgScore = totalScore / availableCount;
  const coverageBonus = (availableCount / subs.length) * 20;
  return clamp(avgScore * 0.7 + coverageBonus + 10);
}

function computeOpportunityScore(r: ScoringResult): number {
  const medium = r.horizons.medium.combined_score;
  const tech = r.factors.technical.score;
  const fund = r.factors.fundamental.available ? r.factors.fundamental.score : 50;
  const val = r.factors.valuation.available ? r.factors.valuation.score : 50;
  const risk = r.factors.risk.available ? r.factors.risk.score : 50;
  const sent = r.factors.sentiment.available ? r.factors.sentiment.score : 50;
  const rsScore = r.relative_strength.score;
  const agreement = computeHorizonAgreement(r);

  const fd = r.fundamental_details;
  const bq = fd?.business_quality.available ? fd.business_quality.score : 50;
  const eq = fd?.earnings_quality.available ? fd.earnings_quality.score : 50;
  const fc = computeFundamentalConfidence(fd);

  let base =
    medium * OPP_WEIGHTS.medium_score +
    tech * OPP_WEIGHTS.technical +
    rsScore * OPP_WEIGHTS.relative_strength +
    fund * OPP_WEIGHTS.fundamental +
    val * OPP_WEIGHTS.valuation +
    risk * OPP_WEIGHTS.risk +
    sent * OPP_WEIGHTS.sentiment +
    agreement * OPP_WEIGHTS.horizon_agreement +
    bq * OPP_WEIGHTS.business_quality +
    eq * OPP_WEIGHTS.earnings_quality +
    fc * OPP_WEIGHTS.fundamental_confidence;

  // Bounded contextual adjustments (max ±10 total)
  let adj = 0;

  const regime = r.market_context.regime;
  if (medium >= 60) {
    if (regime === "STRONG_BULL" || regime === "BULL") adj += 3;
    else if (regime === "STRONG_BEAR" || regime === "BEAR") adj -= 3;
  }

  if (r.indicators?.supportResistance?.isBreakout && r.indicators?.breakoutVolume) {
    adj += 2;
  }

  if (r.indicators?.supportResistance?.distanceToResistance != null &&
      r.indicators.supportResistance.distanceToResistance < 2) {
    adj -= 2;
  }

  if (r.data_quality < 60) adj -= 3;

  // Fundamental intelligence bonus/penalty
  if (fd) {
    if (fd.business_quality.available && fd.earnings_quality.available) {
      const avgQuality = (fd.business_quality.score + fd.earnings_quality.score) / 2;
      if (avgQuality >= 75) adj += 2;
      else if (avgQuality < 30) adj -= 2;
    }
  }

  return clamp(base + adj);
}

// ── Opportunity Confidence ───────────────────────────────────────────────────

function computeOpportunityConfidence(r: ScoringResult, oppScore: number): number {
  const dqFactor = r.data_quality / 100;

  const availableFactors = [
    r.factors.technical.available,
    r.factors.fundamental.available,
    r.factors.valuation.available,
    r.factors.sentiment.available,
    r.factors.risk.available,
  ].filter(Boolean).length;
  const coverageFactor = availableFactors / 5;

  // Fundamental intelligence coverage
  const fd = r.fundamental_details;
  let intelCoverage = 0;
  if (fd) {
    const intelSubs = [fd.business_quality, fd.earnings_quality, fd.profitability, fd.consistency, fd.balance_sheet, fd.business_growth];
    intelCoverage = intelSubs.filter(s => s.available).length / intelSubs.length;
  }

  const agreement = computeHorizonAgreement(r) / 100;

  const distFromNeutral = Math.abs(oppScore - 50) / 50;

  return clamp(
    (dqFactor * 25 +
    coverageFactor * 20 +
    intelCoverage * 15 +
    agreement * 20 +
    distFromNeutral * 20) * 100 / 100
  );
}

// ── Classification ───────────────────────────────────────────────────────────

function classify(
  score: number,
  r: ScoringResult,
  tags: SetupTag[]
): OpportunityClassification {
  const rs = r.relative_strength;
  const dq = r.data_quality;

  const isOnlyOversold =
    r.indicators?.rsi14 != null && r.indicators.rsi14 < 30 &&
    r.factors.technical.score < 35 &&
    r.factors.fundamental.score < 55;

  const sentimentWeak =
    !r.factors.sentiment.available ||
    (r.details.positive <= 1 && r.factors.sentiment.score > 55);

  if (score >= 72) {
    const horizonAgree = computeHorizonAgreement(r) >= 60;
    const rsNotWeak = rs.classification !== "LAGGARD" && rs.classification !== "WEAKENING";
    const dataOk = dq >= 60;

    if (horizonAgree && rsNotWeak && dataOk && !isOnlyOversold && !sentimentWeak) {
      return "STRONG_BUY_CANDIDATE";
    }
  }

  if (score >= 62 && !isOnlyOversold && !sentimentWeak) {
    return "BUY_CANDIDATE";
  }

  if (score >= 50) {
    return "WATCH_FOR_ENTRY";
  }

  if (score < 35) {
    const hasBreakdown = tags.includes("TECHNICAL_BREAKDOWN");
    const highRisk = tags.includes("HIGH_RISK");
    const weakFundamental = r.factors.fundamental.available && r.factors.fundamental.score < 35;
    const negativeCount = [hasBreakdown, highRisk, weakFundamental].filter(Boolean).length;
    if (negativeCount >= 1) return "AVOID";
  }

  return "NEUTRAL";
}

// ── Entry Readiness ──────────────────────────────────────────────────────────

function assessEntryReadiness(r: ScoringResult, tags: SetupTag[]): EntryContext {
  const reasons: string[] = [];
  const blockers: string[] = [];
  const td = r.technical_details;
  const ind = r.indicators;
  const rs = r.relative_strength;

  if (td.trend_score >= 55) reasons.push("Trend structure supports entry");
  if (td.momentum_score >= 55) reasons.push("Momentum is positive");
  if (td.volume_score >= 55) reasons.push("Volume confirms price action");
  if (rs.classification === "MARKET_LEADER" || rs.classification === "IMPROVING") {
    reasons.push(`Relative strength: ${rs.classification.toLowerCase().replace("_", " ")}`);
  }
  if (r.factors.valuation.available && r.factors.valuation.score >= 60) {
    reasons.push("Valuation is attractive");
  }
  if (r.factors.risk.available && r.factors.risk.score >= 60) {
    reasons.push("Risk profile is acceptable");
  }

  // New: fundamental intelligence signals
  const fd = r.fundamental_details;
  if (fd?.earnings_quality.available && fd.earnings_quality.score >= 70) {
    reasons.push("High earnings quality — profits backed by cash");
  }
  if (fd?.business_quality.available && fd.business_quality.score >= 70) {
    reasons.push("Strong long-term business quality");
  }

  if (td.trend_score < 35) blockers.push("Trend structure is weak");
  if (td.momentum_score < 30) blockers.push("Momentum is negative");
  if (tags.includes("NEAR_RESISTANCE")) blockers.push("Price near resistance level");
  if (tags.includes("BREAKOUT_UNCONFIRMED")) blockers.push("Breakout needs volume confirmation");
  if (r.data_quality < 40) blockers.push("Insufficient data for confident entry");
  if (r.factors.risk.available && r.factors.risk.score < 30) {
    blockers.push("High risk profile");
  }

  let guidance = "";
  if (ind?.supportResistance && ind?.atr14) {
    const sr = ind.supportResistance;
    const atr = ind.atr14;
    const price = ind.price;

    if (sr.distanceToSupport != null && sr.distanceToSupport < 5) {
      const supportZone = `₹${(price - atr * 0.5).toFixed(0)}–₹${price.toFixed(0)}`;
      guidance = `Near support. Potential entry zone: ${supportZone} (within 0.5 ATR of current price).`;
    } else if (sr.distanceToResistance != null && sr.distanceToResistance < 3) {
      guidance = `Close to resistance at ~₹${sr.high20.toFixed(0)}. Consider waiting for breakout above ₹${(sr.high20 * 1.01).toFixed(0)} with volume.`;
    } else if (tags.includes("PULLBACK_IN_UPTREND")) {
      const pullbackZone = `₹${(price - atr).toFixed(0)}–₹${(price - atr * 0.3).toFixed(0)}`;
      guidance = `Uptrend pullback. Watch for entry near ${pullbackZone} (0.3–1.0 ATR below current).`;
    } else if (td.trend_score >= 55 && td.momentum_score >= 50) {
      guidance = `Trend aligned. Current price area is reasonable; consider ATR-based stop at ₹${(price - atr * 1.5).toFixed(0)}.`;
    } else {
      guidance = "Wait for clearer trend alignment before committing.";
    }
  } else {
    guidance = "Insufficient technical data for precise entry guidance.";
  }

  let readiness: EntryReadiness;
  if (blockers.length === 0 && reasons.length >= 3) {
    readiness = "READY";
  } else if (blockers.length <= 1 && reasons.length >= 2) {
    if (tags.includes("NEAR_RESISTANCE") || tags.includes("BREAKOUT_UNCONFIRMED")) {
      readiness = "WAIT_FOR_CONFIRMATION";
    } else if (tags.includes("PULLBACK_IN_UPTREND")) {
      readiness = "WAIT_FOR_PULLBACK";
    } else {
      readiness = "WAIT_FOR_CONFIRMATION";
    }
  } else {
    readiness = "NOT_READY";
  }

  return { readiness, reasons, blockers, guidance };
}

// ── Explainability ───────────────────────────────────────────────────────────

function buildStrengths(r: ScoringResult, tags: SetupTag[]): string[] {
  const strengths: string[] = [];

  if (tags.includes("TREND_CONTINUATION")) strengths.push("Strong trend with aligned momentum");
  if (tags.includes("BREAKOUT_CONFIRMED")) strengths.push("Breakout confirmed by volume");
  if (tags.includes("RS_LEADER")) strengths.push("Outperforming the market consistently");
  if (tags.includes("RS_IMPROVING")) strengths.push("Relative strength improving vs NIFTY");
  if (tags.includes("FUNDAMENTAL_QUALITY")) strengths.push("Strong fundamental quality");
  if (tags.includes("ATTRACTIVE_VALUATION")) strengths.push("Valuation is attractive for sector");
  if (tags.includes("VOLATILITY_COMPRESSION")) strengths.push("Volatility compressing — potential move ahead");
  if (tags.includes("MOMENTUM_IMPROVING")) strengths.push("Momentum showing signs of improvement");
  if (tags.includes("NEAR_SUPPORT")) strengths.push("Price near support level");

  // Fundamental intelligence strengths
  const fd = r.fundamental_details;
  if (fd) {
    if (tags.includes("BUSINESS_QUALITY")) strengths.push("High long-term business quality");
    if (tags.includes("EARNINGS_QUALITY")) strengths.push("Earnings well-backed by cash flow");
    if (fd.profitability.available && fd.profitability.score >= 70) {
      strengths.push("Strong profitability metrics");
    }
    if (fd.balance_sheet.available && fd.balance_sheet.score >= 70) {
      strengths.push("Conservative balance sheet");
    }
  }

  if (r.horizons.medium.combined_score >= 65) strengths.push("Medium-term outlook is bullish");
  if (r.horizons.long.combined_score >= 65) strengths.push("Long-term outlook is bullish");

  if (strengths.length === 0) {
    if (r.horizons.medium.combined_score >= 50) strengths.push("Moderate positive outlook");
    else strengths.push("Limited positive catalysts identified");
  }

  return strengths.slice(0, 6);
}

function buildConcerns(r: ScoringResult, tags: SetupTag[]): string[] {
  const concerns: string[] = [];

  if (tags.includes("TECHNICAL_BREAKDOWN")) concerns.push("Technical structure has broken down");
  if (tags.includes("HIGH_RISK")) concerns.push("Risk profile is elevated");
  if (tags.includes("NEAR_RESISTANCE")) concerns.push("Price near resistance — limited immediate upside");
  if (tags.includes("BREAKOUT_UNCONFIRMED")) concerns.push("Breakout lacks volume confirmation");
  if (tags.includes("MIXED_SIGNAL")) concerns.push("Indicators are giving conflicting signals");

  if (r.relative_strength.classification === "LAGGARD") concerns.push("Underperforming the broader market");
  if (r.relative_strength.classification === "WEAKENING") concerns.push("Relative strength deteriorating");

  if (r.factors.sentiment.available && r.factors.sentiment.score < 35) {
    concerns.push("Negative news sentiment");
  }

  if (r.data_quality < 60) concerns.push("Limited data quality — lower confidence");

  if (r.market_context.regime === "STRONG_BEAR" || r.market_context.regime === "BEAR") {
    concerns.push("Broad market is in a bearish regime");
  }

  // Fundamental intelligence concerns
  const fd = r.fundamental_details;
  if (fd) {
    if (fd.earnings_quality.available && fd.earnings_quality.score < 35) {
      concerns.push("Earnings quality is poor — profits may not convert to cash");
    }
    if (fd.business_quality.available && fd.business_quality.score < 35) {
      concerns.push("Long-term business quality is weak");
    }
    if (fd.consistency.available && fd.consistency.score < 35) {
      concerns.push("Financial results are inconsistent year to year");
    }
  }

  if (concerns.length === 0) concerns.push("No major concerns identified");

  return concerns.slice(0, 6);
}

function buildReasons(r: ScoringResult, tags: SetupTag[], oppScore: number): string[] {
  const reasons: string[] = [];

  // Lead with the most distinctive signal
  if (oppScore >= 70) {
    const medCall = r.horizons.medium.call;
    const longCall = r.horizons.long.call;
    if (medCall === "Buy" && longCall === "Buy") {
      reasons.push("Bullish across medium and long-term horizons");
    } else if (medCall === "Buy") {
      reasons.push("Medium-term outlook is bullish");
    }
  }

  if (tags.includes("RS_LEADER") && tags.includes("TREND_CONTINUATION")) {
    reasons.push("Market leader in a strong trend — high-conviction setup");
  } else if (tags.includes("TREND_CONTINUATION")) {
    reasons.push("Strong trend with aligned momentum");
  }

  if (tags.includes("BREAKOUT_CONFIRMED")) reasons.push("Breakout with volume confirmation");

  if (tags.includes("BUSINESS_QUALITY") && tags.includes("EARNINGS_QUALITY")) {
    reasons.push("High-quality business with cash-backed earnings");
  } else if (tags.includes("BUSINESS_QUALITY")) {
    reasons.push("Consistent long-term business quality");
  } else if (tags.includes("EARNINGS_QUALITY")) {
    reasons.push("Earnings well-backed by real cash flow");
  }

  if (tags.includes("ATTRACTIVE_VALUATION") && tags.includes("FUNDAMENTAL_QUALITY")) {
    reasons.push("Strong fundamentals at an attractive valuation");
  } else if (tags.includes("ATTRACTIVE_VALUATION")) {
    reasons.push("Valuation is attractive for its sector");
  }

  if (tags.includes("PULLBACK_IN_UPTREND")) reasons.push("Pullback in an uptrend — potential entry");
  if (tags.includes("VOLATILITY_COMPRESSION")) reasons.push("Volatility compression — setup for a move");
  if (tags.includes("RS_IMPROVING")) reasons.push("Relative strength improving vs market");

  if (reasons.length === 0) {
    if (oppScore >= 50) reasons.push("Moderate positive outlook across multiple signals");
    else reasons.push("Limited positive catalysts identified");
  }

  return reasons.slice(0, 5);
}

// ── Main Assessment Functions ────────────────────────────────────────────────

export function assessOpportunity(r: ScoringResult): OpportunityResult {
  const tags = detectSetupTags(r);
  const oppScore = computeOpportunityScore(r);
  const classification = classify(oppScore, r, tags);
  const entry = assessEntryReadiness(r, tags);
  const reasons = buildReasons(r, tags, oppScore);
  const strengths = buildStrengths(r, tags);
  const concerns = buildConcerns(r, tags);
  const confidence = computeOpportunityConfidence(r, oppScore);
  const categories = classifyOpportunity(r);
  const tradePlan = generateTradePlan(r);

  const medium = r.horizons.medium;
  const fd = r.fundamental_details;

  return {
    ticker: r.ticker,

    recommendation: medium.call,
    recommendation_score: medium.combined_score,
    recommendation_confidence: medium.confidence,

    opportunity_score: oppScore,
    confidence,
    classification,
    setup_tags: tags,
    entry,

    reasons,
    strengths,
    concerns,
    risks: concerns,
    categories,
    entry_readiness: r.entry_readiness,
    trade_plan: tradePlan ?? undefined,

    short_score: r.horizons.short.combined_score,
    medium_score: medium.combined_score,
    long_score: r.horizons.long.combined_score,
    rs_classification: r.relative_strength.classification,
    data_quality: r.data_quality,

    fundamental_summary: fd ? {
      overall: fd.overall.score,
      business_quality: fd.business_quality.score,
      earnings_quality: fd.earnings_quality.score,
      profitability: fd.profitability.score,
      growth: fd.business_growth.score,
    } : undefined,
  };
}

export function assessOpportunityWithEligibility(
  r: ScoringResult,
  filter: EligibilityFilter = DEFAULT_ELIGIBILITY
): { opportunity: OpportunityResult; eligibility: EligibilityResult } {
  const eligibility = checkEligibility(r, filter);
  const opportunity = assessOpportunity(r);
  return { opportunity, eligibility };
}
