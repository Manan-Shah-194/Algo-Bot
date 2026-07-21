// Trade Setup — structured setup information derived from technical intelligence.
//
// Provides a snapshot of the current technical environment for entry decisions:
// trend alignment, support/resistance context, breakout state, pullback quality,
// volume conditions, and volatility regime.
//
// All data comes from existing ScoringResult/AllIndicators — no new calculations.

import type { ScoringResult } from "./scoring";

export type TrendAlignment = "STRONG_UP" | "UP" | "NEUTRAL" | "DOWN" | "STRONG_DOWN";
export type SetupVolatility = "COMPRESSED" | "NORMAL" | "EXPANDING";
export type VolumeState = "CONFIRMING" | "NEUTRAL" | "DIVERGING";
export type BreakoutState = "CONFIRMED" | "UNCONFIRMED" | "NONE";
export type PullbackQuality = "HIGH" | "MODERATE" | "POOR" | "NONE";
export type AtrPosition = "NEAR_SUPPORT" | "MID_RANGE" | "NEAR_RESISTANCE" | "UNKNOWN";

export interface TradeSetup {
  trend_alignment: TrendAlignment;
  trend_score: number;
  momentum_score: number;

  support_distance_pct: number | null;
  resistance_distance_pct: number | null;
  atr_position: AtrPosition;

  breakout_state: BreakoutState;
  pullback_quality: PullbackQuality;

  volume_state: VolumeState;
  volatility_state: SetupVolatility;

  regime_aligned: boolean;
  rs_confirmed: boolean;

  price: number | null;
  atr: number | null;
  nearest_support: number | null;
  nearest_resistance: number | null;
}

function classifyTrendAlignment(trendScore: number, momentumScore: number): TrendAlignment {
  const avg = trendScore * 0.6 + momentumScore * 0.4;
  if (avg >= 70) return "STRONG_UP";
  if (avg >= 55) return "UP";
  if (avg >= 40) return "NEUTRAL";
  if (avg >= 25) return "DOWN";
  return "STRONG_DOWN";
}

function classifyVolumeState(r: ScoringResult): VolumeState {
  const td = r.technical_details;
  const ind = r.indicators;

  if (td.volume_score >= 60) {
    if (ind?.obvTrend === "rising" && td.trend_score >= 50) return "CONFIRMING";
    if (ind?.obvTrend === "falling" && td.trend_score >= 50) return "DIVERGING";
    return "CONFIRMING";
  }

  if (td.volume_score < 40) {
    if (ind?.obvTrend === "falling" && td.trend_score >= 50) return "DIVERGING";
    return "NEUTRAL";
  }

  return "NEUTRAL";
}

function classifyBreakoutState(r: ScoringResult): BreakoutState {
  const ind = r.indicators;
  if (!ind?.supportResistance) return "NONE";

  if (ind.supportResistance.isBreakout) {
    return ind.breakoutVolume ? "CONFIRMED" : "UNCONFIRMED";
  }

  return "NONE";
}

function classifyPullbackQuality(r: ScoringResult): PullbackQuality {
  const td = r.technical_details;
  const ind = r.indicators;

  const isUptrend = td.trend_score >= 55;
  const isPulledBack = td.momentum_score < 50 && td.momentum_score >= 20;

  if (!isUptrend || !isPulledBack) return "NONE";

  let quality = 0;

  if (ind?.supportResistance?.distanceToSupport != null && ind.supportResistance.distanceToSupport < 5) {
    quality += 30;
  }

  if (td.trend_score >= 65) quality += 20;

  if (ind?.macd?.histogramRising) quality += 15;

  if (ind?.rsi14 != null && ind.rsi14 >= 35 && ind.rsi14 <= 55) quality += 15;

  if (td.volume_score >= 40) quality += 10;

  const rs = r.relative_strength;
  if (rs.classification === "MARKET_LEADER" || rs.classification === "IMPROVING") {
    quality += 10;
  }

  if (quality >= 60) return "HIGH";
  if (quality >= 35) return "MODERATE";
  return "POOR";
}

function classifyAtrPosition(r: ScoringResult): AtrPosition {
  const sr = r.indicators?.supportResistance;
  if (!sr) return "UNKNOWN";

  if (sr.distanceToSupport != null && sr.distanceToSupport < 3) return "NEAR_SUPPORT";
  if (sr.distanceToResistance != null && sr.distanceToResistance < 3) return "NEAR_RESISTANCE";
  return "MID_RANGE";
}

function classifyVolatility(r: ScoringResult): SetupVolatility {
  const ind = r.indicators;
  if (ind?.volState === "contraction") return "COMPRESSED";
  if (ind?.volState === "expansion") return "EXPANDING";
  return "NORMAL";
}

export function buildTradeSetup(r: ScoringResult): TradeSetup {
  const td = r.technical_details;
  const ind = r.indicators;
  const sr = ind?.supportResistance ?? null;
  const rs = r.relative_strength;

  const regime = r.market_context.regime;
  const trendUp = td.trend_score >= 50;
  const regimeAligned =
    (trendUp && (regime === "STRONG_BULL" || regime === "BULL" || regime === "SIDEWAYS")) ||
    (!trendUp && (regime === "STRONG_BEAR" || regime === "BEAR" || regime === "SIDEWAYS"));

  const rsConfirmed =
    rs.classification === "MARKET_LEADER" ||
    rs.classification === "IMPROVING" ||
    (rs.classification === "NEUTRAL" && rs.score >= 50);

  return {
    trend_alignment: classifyTrendAlignment(td.trend_score, td.momentum_score),
    trend_score: td.trend_score,
    momentum_score: td.momentum_score,

    support_distance_pct: sr?.distanceToSupport ?? null,
    resistance_distance_pct: sr?.distanceToResistance ?? null,
    atr_position: classifyAtrPosition(r),

    breakout_state: classifyBreakoutState(r),
    pullback_quality: classifyPullbackQuality(r),

    volume_state: classifyVolumeState(r),
    volatility_state: classifyVolatility(r),

    regime_aligned: regimeAligned,
    rs_confirmed: rsConfirmed,

    price: ind?.price ?? null,
    atr: ind?.atr14 ?? null,
    nearest_support: sr?.nearestSupport ?? null,
    nearest_resistance: sr?.nearestResistance ?? null,
  };
}
