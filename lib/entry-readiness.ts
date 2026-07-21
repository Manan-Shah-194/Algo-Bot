// Entry Readiness Engine — determines whether NOW is an appropriate time
// to initiate a position.
//
// Independent from Buy/Hold/Sell recommendations:
//   - Recommendation answers WHAT to buy (business quality, valuation, outlook).
//   - Entry Readiness answers WHEN to buy (technical timing, setup quality).
//
// A stock can be a strong BUY recommendation with LOW entry readiness
// (good company, bad timing) or a HOLD recommendation with HIGH entry
// readiness (neutral outlook but technically well-positioned if you decide
// to act anyway).
//
// All inputs come from existing ScoringResult — no new indicator calculations.

import type { ScoringResult } from "./scoring";
import { buildTradeSetup, type TradeSetup } from "./trade-setup";

export type EntryBias = "STRONG_ENTRY" | "FAVORABLE" | "NEUTRAL" | "UNFAVORABLE" | "AVOID_ENTRY";

export interface EntryReadinessResult {
  entry_score: number;    // 0–100
  confidence: number;     // 0–100
  entry_bias: EntryBias;
  strengths: string[];
  concerns: string[];
  explanation: string;
  trade_setup: TradeSetup;
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ── Factor Weights ──────────────────────────────────────────────────────────

const WEIGHTS = {
  trend_alignment: 0.18,
  momentum: 0.12,
  support_proximity: 0.12,
  resistance_clearance: 0.08,
  breakout_quality: 0.10,
  pullback_quality: 0.08,
  volume_confirmation: 0.10,
  volatility_condition: 0.06,
  regime_alignment: 0.08,
  rs_confirmation: 0.08,
};

// ── Scoring Functions ───────────────────────────────────────────────────────

function scoreTrendAlignment(setup: TradeSetup): { score: number; detail: string } {
  switch (setup.trend_alignment) {
    case "STRONG_UP": return { score: 90, detail: "Strong uptrend across moving averages" };
    case "UP": return { score: 70, detail: "Uptrend structure is intact" };
    case "NEUTRAL": return { score: 50, detail: "Trend is sideways — no clear direction" };
    case "DOWN": return { score: 30, detail: "Downtrend structure — timing is poor" };
    case "STRONG_DOWN": return { score: 10, detail: "Strong downtrend — avoid new entries" };
  }
}

function scoreMomentum(setup: TradeSetup): { score: number; detail: string } {
  const m = setup.momentum_score;
  if (m >= 65) return { score: 85, detail: "Momentum is strongly positive" };
  if (m >= 50) return { score: 65, detail: "Momentum supports entry" };
  if (m >= 40) return { score: 50, detail: "Momentum is mixed" };
  if (m >= 25) return { score: 35, detail: "Momentum is weak — wait for improvement" };
  return { score: 15, detail: "Momentum is negative — poor timing" };
}

function scoreSupportProximity(setup: TradeSetup): { score: number; detail: string } {
  const d = setup.support_distance_pct;
  if (d == null) return { score: 50, detail: "Support levels unavailable" };
  if (d < 2) return { score: 90, detail: "Very close to support — favorable risk/reward" };
  if (d < 5) return { score: 70, detail: "Reasonably close to support" };
  if (d < 10) return { score: 50, detail: "Moderate distance from support" };
  return { score: 35, detail: "Far from support — wider stop required" };
}

function scoreResistanceClearance(setup: TradeSetup): { score: number; detail: string } {
  const d = setup.resistance_distance_pct;
  if (d == null) return { score: 50, detail: "Resistance levels unavailable" };
  if (d < 1) return { score: 25, detail: "Right at resistance — limited upside before test" };
  if (d < 3) return { score: 40, detail: "Close to resistance — entry may stall" };
  if (d < 8) return { score: 65, detail: "Reasonable room before resistance" };
  return { score: 80, detail: "Clear of resistance — room to run" };
}

function scoreBreakoutQuality(setup: TradeSetup): { score: number; detail: string } {
  switch (setup.breakout_state) {
    case "CONFIRMED": return { score: 90, detail: "Breakout confirmed by volume" };
    case "UNCONFIRMED": return { score: 55, detail: "Breakout detected but unconfirmed by volume" };
    case "NONE":
      if (setup.atr_position === "NEAR_RESISTANCE") {
        return { score: 40, detail: "Near resistance without breakout — risky entry" };
      }
      return { score: 50, detail: "No breakout setup" };
  }
}

function scorePullbackQuality(setup: TradeSetup): { score: number; detail: string } {
  switch (setup.pullback_quality) {
    case "HIGH": return { score: 85, detail: "High-quality pullback in uptrend — ideal entry" };
    case "MODERATE": return { score: 65, detail: "Moderate pullback — acceptable entry" };
    case "POOR": return { score: 35, detail: "Pullback quality is poor — may fail" };
    case "NONE": return { score: 50, detail: "No pullback setup detected" };
  }
}

function scoreVolumeConfirmation(setup: TradeSetup): { score: number; detail: string } {
  switch (setup.volume_state) {
    case "CONFIRMING": return { score: 80, detail: "Volume confirms the price action" };
    case "NEUTRAL": return { score: 50, detail: "Volume is neutral" };
    case "DIVERGING": return { score: 25, detail: "Volume diverges from price — warning sign" };
  }
}

function scoreVolatilityCondition(setup: TradeSetup): { score: number; detail: string } {
  switch (setup.volatility_state) {
    case "COMPRESSED":
      return { score: 75, detail: "Volatility compressed — potential for a move" };
    case "NORMAL":
      return { score: 55, detail: "Volatility is normal" };
    case "EXPANDING":
      return { score: 35, detail: "Volatility expanding — wider stops needed, higher risk entry" };
  }
}

function scoreRegimeAlignment(setup: TradeSetup): { score: number; detail: string } {
  if (setup.regime_aligned) {
    return { score: 75, detail: "Market regime supports the trade direction" };
  }
  return { score: 30, detail: "Market regime opposes the trade direction" };
}

function scoreRsConfirmation(setup: TradeSetup): { score: number; detail: string } {
  if (setup.rs_confirmed) {
    return { score: 75, detail: "Relative strength confirms outperformance" };
  }
  return { score: 30, detail: "Relative strength does not support entry" };
}

// ── Bias Classification ─────────────────────────────────────────────────────

function classifyBias(score: number): EntryBias {
  if (score >= 75) return "STRONG_ENTRY";
  if (score >= 60) return "FAVORABLE";
  if (score >= 45) return "NEUTRAL";
  if (score >= 30) return "UNFAVORABLE";
  return "AVOID_ENTRY";
}

// ── Confidence Calculation ──────────────────────────────────────────────────

function computeConfidence(r: ScoringResult, setup: TradeSetup, entryScore: number): number {
  let conf = 0;

  // Data completeness
  const hasIndicators = r.indicators != null;
  const hasSR = r.indicators?.supportResistance != null;
  const hasATR = r.indicators?.atr14 != null;
  const dataCount = [hasIndicators, hasSR, hasATR].filter(Boolean).length;
  conf += (dataCount / 3) * 25;

  // Factor agreement — how many factors point the same direction
  const factors = [
    setup.trend_alignment === "STRONG_UP" || setup.trend_alignment === "UP",
    setup.momentum_score >= 50,
    setup.volume_state === "CONFIRMING",
    setup.regime_aligned,
    setup.rs_confirmed,
  ];
  const agreeRatio = factors.filter(Boolean).length / factors.length;
  conf += agreeRatio * 30;

  // Score conviction — further from neutral = more conviction
  const distFromNeutral = Math.abs(entryScore - 50) / 50;
  conf += distFromNeutral * 25;

  // Data quality from the scoring result
  conf += (r.data_quality / 100) * 20;

  return clamp(conf);
}

// ── Explanation Builder ─────────────────────────────────────────────────────

function buildExplanation(
  setup: TradeSetup,
  entryScore: number,
  bias: EntryBias,
  strengths: string[],
  concerns: string[]
): string {
  const parts: string[] = [];

  const biasLabels: Record<EntryBias, string> = {
    STRONG_ENTRY: "Entry timing is strong",
    FAVORABLE: "Entry timing is favorable",
    NEUTRAL: "Entry timing is neutral",
    UNFAVORABLE: "Entry timing is unfavorable",
    AVOID_ENTRY: "Avoid entering at current levels",
  };

  parts.push(`${biasLabels[bias]} (score: ${entryScore}).`);

  if (setup.price != null && setup.atr != null) {
    if (bias === "STRONG_ENTRY" || bias === "FAVORABLE") {
      const stopLevel = setup.price - setup.atr * 1.5;
      parts.push(`Consider ATR-based stop near ₹${stopLevel.toFixed(0)}.`);
    }

    if (setup.nearest_support != null && setup.support_distance_pct != null && setup.support_distance_pct < 5) {
      parts.push(`Support at ₹${setup.nearest_support.toFixed(0)} (${setup.support_distance_pct.toFixed(1)}% away).`);
    }

    if (setup.nearest_resistance != null && setup.resistance_distance_pct != null && setup.resistance_distance_pct < 5) {
      parts.push(`Resistance at ₹${setup.nearest_resistance.toFixed(0)} (${setup.resistance_distance_pct.toFixed(1)}% away).`);
    }
  }

  if (strengths.length > 0) {
    parts.push(`Key positives: ${strengths.slice(0, 2).join("; ")}.`);
  }

  if (concerns.length > 0) {
    parts.push(`Watch for: ${concerns.slice(0, 2).join("; ")}.`);
  }

  return parts.join(" ");
}

// ── Main Entry Point ────────────────────────────────────────────────────────

export function computeEntryReadiness(r: ScoringResult): EntryReadinessResult {
  const setup = buildTradeSetup(r);

  // Score each factor
  const trend = scoreTrendAlignment(setup);
  const momentum = scoreMomentum(setup);
  const support = scoreSupportProximity(setup);
  const resistance = scoreResistanceClearance(setup);
  const breakout = scoreBreakoutQuality(setup);
  const pullback = scorePullbackQuality(setup);
  const volume = scoreVolumeConfirmation(setup);
  const volatility = scoreVolatilityCondition(setup);
  const regime = scoreRegimeAlignment(setup);
  const rs = scoreRsConfirmation(setup);

  // Weighted blend
  let entryScore =
    trend.score * WEIGHTS.trend_alignment +
    momentum.score * WEIGHTS.momentum +
    support.score * WEIGHTS.support_proximity +
    resistance.score * WEIGHTS.resistance_clearance +
    breakout.score * WEIGHTS.breakout_quality +
    pullback.score * WEIGHTS.pullback_quality +
    volume.score * WEIGHTS.volume_confirmation +
    volatility.score * WEIGHTS.volatility_condition +
    regime.score * WEIGHTS.regime_alignment +
    rs.score * WEIGHTS.rs_confirmation;

  // Contextual adjustments (max ±8)
  let adj = 0;

  // Confirmed breakout with volume is a strong timing signal
  if (setup.breakout_state === "CONFIRMED" && setup.volume_state === "CONFIRMING") {
    adj += 3;
  }

  // High-quality pullback in uptrend is an ideal entry
  if (setup.pullback_quality === "HIGH" && setup.regime_aligned) {
    adj += 3;
  }

  // Near resistance without breakout — timing risk
  if (setup.atr_position === "NEAR_RESISTANCE" && setup.breakout_state === "NONE") {
    adj -= 3;
  }

  // Expanding volatility with weak momentum — bad timing
  if (setup.volatility_state === "EXPANDING" && setup.momentum_score < 40) {
    adj -= 3;
  }

  // Volume divergence in an uptrend — distribution warning
  if (setup.volume_state === "DIVERGING" && setup.trend_alignment === "UP") {
    adj -= 2;
  }

  adj = Math.max(-8, Math.min(8, adj));
  entryScore = clamp(entryScore + adj);

  const bias = classifyBias(entryScore);
  const confidence = computeConfidence(r, setup, entryScore);

  // Build strengths/concerns from factor details
  const strengths: string[] = [];
  const concerns: string[] = [];

  const allFactors = [
    { s: trend.score, d: trend.detail },
    { s: momentum.score, d: momentum.detail },
    { s: support.score, d: support.detail },
    { s: resistance.score, d: resistance.detail },
    { s: breakout.score, d: breakout.detail },
    { s: pullback.score, d: pullback.detail },
    { s: volume.score, d: volume.detail },
    { s: volatility.score, d: volatility.detail },
    { s: regime.score, d: regime.detail },
    { s: rs.score, d: rs.detail },
  ];

  for (const f of allFactors) {
    if (f.s >= 65) strengths.push(f.d);
    else if (f.s <= 35) concerns.push(f.d);
  }

  if (strengths.length === 0) strengths.push("No strong entry signals detected");
  if (concerns.length === 0) concerns.push("No major timing concerns");

  const explanation = buildExplanation(setup, entryScore, bias, strengths, concerns);

  return {
    entry_score: entryScore,
    confidence,
    entry_bias: bias,
    strengths: strengths.slice(0, 6),
    concerns: concerns.slice(0, 6),
    explanation,
    trade_setup: setup,
  };
}
