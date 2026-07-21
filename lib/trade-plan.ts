// Trade Planning Engine — generates actionable trade plans from existing analysis.
//
// Independent layer:
//   - Recommendation decides WHAT to buy.
//   - Entry Readiness decides WHEN to buy.
//   - Trade Planning decides HOW to execute the trade.
//
// Consumes ScoringResult (which already includes entry_readiness and its
// trade_setup) — no new indicator calculations.

import type { ScoringResult } from "./scoring";
import type { TradeSetup } from "./trade-setup";
import type { TradePlan, EntryZone, StopLoss, Target, HoldingHorizon } from "./trade-types";

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ── Entry Zone ──────────────────────────────────────────────────────────────

function computeEntryZone(r: ScoringResult, setup: TradeSetup): EntryZone {
  const price = setup.price!;
  const atr = setup.atr!;

  // Breakout: entry zone is just above the breakout level
  if (setup.breakout_state === "CONFIRMED") {
    const sr = r.indicators!.supportResistance!;
    const breakoutBase = sr.high20;
    return {
      low: round(breakoutBase),
      high: round(breakoutBase + atr * 0.3),
      reason: "Confirmed breakout — entry near breakout level",
    };
  }

  if (setup.breakout_state === "UNCONFIRMED") {
    const sr = r.indicators!.supportResistance!;
    return {
      low: round(sr.high20 * 0.99),
      high: round(sr.high20 + atr * 0.2),
      reason: "Unconfirmed breakout — wait for volume or enter cautiously near resistance",
    };
  }

  // Pullback in uptrend: entry near support
  if (setup.pullback_quality !== "NONE" && setup.nearest_support != null) {
    const supportZoneLow = Math.max(setup.nearest_support, price - atr * 0.5);
    return {
      low: round(supportZoneLow),
      high: round(price),
      reason: "Pullback in uptrend — entry near support zone",
    };
  }

  // Near support: tight entry zone
  if (setup.atr_position === "NEAR_SUPPORT" && setup.nearest_support != null) {
    return {
      low: round(setup.nearest_support),
      high: round(price + atr * 0.2),
      reason: "Near support — favorable risk/reward zone",
    };
  }

  // Default: ATR-based zone around current price
  return {
    low: round(price - atr * 0.3),
    high: round(price + atr * 0.3),
    reason: "ATR-based entry zone around current price",
  };
}

// ── Stop Loss ───────────────────────────────────────────────────────────────

function computeStopLoss(r: ScoringResult, setup: TradeSetup, entryZone: EntryZone): StopLoss {
  const price = setup.price!;
  const atr = setup.atr!;
  const entryMid = (entryZone.low + entryZone.high) / 2;

  // If near support, place stop below support with ATR buffer
  if (setup.nearest_support != null && setup.support_distance_pct != null && setup.support_distance_pct < 6) {
    const stopPrice = round(setup.nearest_support - atr * 0.5);
    const distPct = ((entryMid - stopPrice) / entryMid) * 100;
    return {
      price: stopPrice,
      reason: "Below nearest support with 0.5 ATR buffer",
      distance_pct: round2(distPct),
    };
  }

  // Breakout: stop below the breakout level
  if (setup.breakout_state !== "NONE") {
    const sr = r.indicators!.supportResistance!;
    const stopPrice = round(sr.high20 - atr * 0.5);
    const distPct = ((entryMid - stopPrice) / entryMid) * 100;
    return {
      price: stopPrice,
      reason: "Below breakout level with 0.5 ATR buffer",
      distance_pct: round2(distPct),
    };
  }

  // Default: 1.5 ATR below entry midpoint
  const stopPrice = round(entryMid - atr * 1.5);
  const distPct = ((entryMid - stopPrice) / entryMid) * 100;
  return {
    price: stopPrice,
    reason: "1.5× ATR below entry midpoint",
    distance_pct: round2(distPct),
  };
}

// ── Targets ─────────────────────────────────────────────────────────────────

function computeTargets(r: ScoringResult, setup: TradeSetup, entryZone: EntryZone, stopLoss: StopLoss): Target[] {
  const entryMid = (entryZone.low + entryZone.high) / 2;
  const risk = entryMid - stopLoss.price;
  const atr = setup.atr!;
  const targets: Target[] = [];

  if (risk <= 0) {
    // Fallback if stop is above entry (shouldn't happen, but be safe)
    targets.push({
      price: round(entryMid + atr * 2),
      label: "T1 — 2× ATR",
      reward_pct: round2((atr * 2 / entryMid) * 100),
    });
    return targets;
  }

  // T1: nearest resistance or 1.5× risk
  const sr = r.indicators?.supportResistance;
  if (sr?.nearestResistance != null && sr.nearestResistance > entryMid) {
    const rewardPct = ((sr.nearestResistance - entryMid) / entryMid) * 100;
    targets.push({
      price: round(sr.nearestResistance),
      label: "T1 — Nearest resistance",
      reward_pct: round2(rewardPct),
    });
  } else {
    const t1 = entryMid + risk * 1.5;
    targets.push({
      price: round(t1),
      label: "T1 — 1.5× risk",
      reward_pct: round2(((t1 - entryMid) / entryMid) * 100),
    });
  }

  // T2: 2.5× risk or 20-day high
  const t2Price = entryMid + risk * 2.5;
  if (sr && sr.high50 > entryMid && sr.high50 > (targets[0]?.price ?? 0)) {
    const useHigh50 = Math.abs(sr.high50 - t2Price) / t2Price < 0.1;
    const t2 = useHigh50 ? sr.high50 : t2Price;
    targets.push({
      price: round(t2),
      label: useHigh50 ? "T2 — 50-day high" : "T2 — 2.5× risk",
      reward_pct: round2(((t2 - entryMid) / entryMid) * 100),
    });
  } else {
    targets.push({
      price: round(t2Price),
      label: "T2 — 2.5× risk",
      reward_pct: round2(((t2Price - entryMid) / entryMid) * 100),
    });
  }

  // T3 (stretch): 4× risk for strong setups
  if (setup.trend_alignment === "STRONG_UP" && setup.rs_confirmed) {
    const t3 = entryMid + risk * 4;
    targets.push({
      price: round(t3),
      label: "T3 — Stretch (4× risk)",
      reward_pct: round2(((t3 - entryMid) / entryMid) * 100),
    });
  }

  return targets;
}

// ── Holding Horizon ─────────────────────────────────────────────────────────

function suggestHorizon(r: ScoringResult, setup: TradeSetup): HoldingHorizon {
  // Strong trend + strong fundamentals → positional/long term
  const fd = r.fundamental_details;
  const hasStrongFundamentals =
    fd != null &&
    fd.business_quality.available && fd.business_quality.score >= 60 &&
    fd.earnings_quality.available && fd.earnings_quality.score >= 55;

  if (hasStrongFundamentals && setup.trend_alignment === "STRONG_UP" && setup.rs_confirmed) {
    return "LONG_TERM";
  }

  if (hasStrongFundamentals && (setup.trend_alignment === "UP" || setup.trend_alignment === "STRONG_UP")) {
    return "POSITIONAL";
  }

  // Breakout or volatility compression → swing
  if (setup.breakout_state !== "NONE" || setup.volatility_state === "COMPRESSED") {
    return "SWING";
  }

  // Good trend without strong fundamental backing → swing
  if (setup.trend_alignment === "UP" || setup.trend_alignment === "STRONG_UP") {
    return "SWING";
  }

  // Pullback in uptrend → swing
  if (setup.pullback_quality !== "NONE") {
    return "SWING";
  }

  return "POSITIONAL";
}

// ── Confidence ──────────────────────────────────────────────────────────────

function computePlanConfidence(r: ScoringResult, setup: TradeSetup, riskReward: number): number {
  let conf = 0;

  // Entry readiness contributes
  const er = r.entry_readiness;
  if (er) {
    conf += (er.entry_score / 100) * 25;
  } else {
    conf += 12;
  }

  // Risk/reward quality
  if (riskReward >= 3) conf += 20;
  else if (riskReward >= 2) conf += 15;
  else if (riskReward >= 1.5) conf += 10;
  else conf += 5;

  // Trend and momentum alignment
  if (setup.trend_alignment === "STRONG_UP") conf += 15;
  else if (setup.trend_alignment === "UP") conf += 10;
  else if (setup.trend_alignment === "NEUTRAL") conf += 5;

  // Volume confirmation
  if (setup.volume_state === "CONFIRMING") conf += 10;
  else if (setup.volume_state === "DIVERGING") conf -= 5;

  // Regime alignment
  if (setup.regime_aligned) conf += 10;

  // RS confirmation
  if (setup.rs_confirmed) conf += 10;

  // Data quality
  conf += (r.data_quality / 100) * 10;

  return clamp(conf);
}

// ── Explanation Builder ─────────────────────────────────────────────────────

function buildExplanation(
  setup: TradeSetup,
  entryZone: EntryZone,
  stopLoss: StopLoss,
  targets: Target[],
  riskReward: number,
  horizon: HoldingHorizon
): string {
  const parts: string[] = [];

  const horizonLabel: Record<HoldingHorizon, string> = {
    INTRADAY: "intraday",
    SWING: "swing (5–20 days)",
    POSITIONAL: "positional (1–3 months)",
    LONG_TERM: "long-term (3+ months)",
  };

  parts.push(`${horizonLabel[horizon]} trade plan.`);
  parts.push(`Entry zone: ₹${entryZone.low}–₹${entryZone.high} (${entryZone.reason}).`);
  parts.push(`Stop: ₹${stopLoss.price} (${stopLoss.distance_pct}% risk).`);

  if (targets.length > 0) {
    const t1 = targets[0]!;
    parts.push(`Primary target: ₹${t1.price} (+${t1.reward_pct}%).`);
  }

  parts.push(`Risk/reward: 1:${riskReward.toFixed(1)}.`);

  return parts.join(" ");
}

// ── Strengths / Concerns ────────────────────────────────────────────────────

function buildPlanStrengths(r: ScoringResult, setup: TradeSetup, riskReward: number): string[] {
  const strengths: string[] = [];

  if (riskReward >= 2.5) strengths.push(`Favorable risk/reward ratio (1:${riskReward.toFixed(1)})`);
  if (setup.trend_alignment === "STRONG_UP" || setup.trend_alignment === "UP") {
    strengths.push("Trend structure supports the trade direction");
  }
  if (setup.volume_state === "CONFIRMING") strengths.push("Volume confirms price action");
  if (setup.regime_aligned) strengths.push("Market regime supports the trade");
  if (setup.rs_confirmed) strengths.push("Relative strength confirms outperformance");
  if (setup.breakout_state === "CONFIRMED") strengths.push("Confirmed breakout adds conviction");
  if (setup.pullback_quality === "HIGH") strengths.push("High-quality pullback entry");
  if (setup.volatility_state === "COMPRESSED") strengths.push("Compressed volatility — tight stop possible");
  if (setup.atr_position === "NEAR_SUPPORT") strengths.push("Near support — clear stop level");

  const er = r.entry_readiness;
  if (er && er.entry_score >= 65) strengths.push("Entry timing is favorable");

  if (strengths.length === 0) strengths.push("Trade plan generated with available data");

  return strengths.slice(0, 6);
}

function buildPlanConcerns(r: ScoringResult, setup: TradeSetup, riskReward: number): string[] {
  const concerns: string[] = [];

  if (riskReward < 1.5) concerns.push(`Risk/reward is thin (1:${riskReward.toFixed(1)})`);
  if (setup.volume_state === "DIVERGING") concerns.push("Volume diverges from price — distribution risk");
  if (!setup.regime_aligned) concerns.push("Market regime opposes trade direction");
  if (setup.volatility_state === "EXPANDING") concerns.push("Expanding volatility — wider stop needed");
  if (setup.atr_position === "NEAR_RESISTANCE" && setup.breakout_state === "NONE") {
    concerns.push("Near resistance without breakout — may stall");
  }
  if (setup.trend_alignment === "DOWN" || setup.trend_alignment === "STRONG_DOWN") {
    concerns.push("Trend structure is weak");
  }
  if (!setup.rs_confirmed) concerns.push("Relative strength does not confirm");

  const er = r.entry_readiness;
  if (er && er.entry_score < 40) concerns.push("Entry timing is unfavorable");

  if (concerns.length === 0) concerns.push("No major plan concerns");

  return concerns.slice(0, 6);
}

// ── Utility ─────────────────────────────────────────────────────────────────

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// ── Main Entry Point ────────────────────────────────────────────────────────

export function generateTradePlan(r: ScoringResult): TradePlan | null {
  const setup = r.entry_readiness?.trade_setup;

  // Cannot generate a plan without price/ATR data
  if (!setup || setup.price == null || setup.atr == null || setup.atr <= 0) {
    return null;
  }

  const entryZone = computeEntryZone(r, setup);
  const stopLoss = computeStopLoss(r, setup, entryZone);
  const targets = computeTargets(r, setup, entryZone, stopLoss);

  const entryMid = (entryZone.low + entryZone.high) / 2;
  const riskPerShare = round(entryMid - stopLoss.price);
  const rewardPerShare = targets.length > 0 ? round(targets[0]!.price - entryMid) : 0;
  const riskRewardRatio = riskPerShare > 0 ? round2(rewardPerShare / riskPerShare) : 0;

  const horizon = suggestHorizon(r, setup);
  const confidence = computePlanConfidence(r, setup, riskRewardRatio);
  const strengths = buildPlanStrengths(r, setup, riskRewardRatio);
  const concerns = buildPlanConcerns(r, setup, riskRewardRatio);
  const explanation = buildExplanation(setup, entryZone, stopLoss, targets, riskRewardRatio, horizon);

  return {
    entry_zone: entryZone,
    stop_loss: stopLoss,
    targets,
    risk_per_share: riskPerShare,
    reward_per_share: rewardPerShare,
    risk_reward_ratio: riskRewardRatio,
    holding_horizon: horizon,
    confidence,
    strengths,
    concerns,
    explanation,
  };
}
