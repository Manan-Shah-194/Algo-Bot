// Phase 8C: Historical Backtesting Engine
// CRITICAL: No look-ahead bias. Only data available up to signal date is used.
// Only technical/market-data signals are backtested — fundamentals, valuation,
// and sentiment cannot be historically reconstructed reliably.

import {
  computeAllIndicators,
  type OHLCVBar,
  type AllIndicators,
} from "./indicators";
import { classifyRegime, type MarketRegime } from "./regime";

// ── Types ──────────────────────────────────────────────────────────────────

export type ScoreBucket = "<35" | "35-45" | "45-55" | "55-65" | "65-75" | "75-85" | "85+";
export type ForwardHorizon = 5 | 20 | 60 | 120;

export const FORWARD_HORIZONS: ForwardHorizon[] = [5, 20, 60, 120];
export const SCORE_BUCKETS: ScoreBucket[] = ["<35", "35-45", "45-55", "55-65", "65-75", "75-85", "85+"];

export interface BacktestSignal {
  date_index: number;
  technical_score: number;
  trend_score: number;
  momentum_score: number;
  trend_strength_score: number;
  volume_score: number;
  support_resistance_score: number;
  volatility_score: number;
  regime: MarketRegime | null;
  forward_returns: Record<ForwardHorizon, number | null>;
}

export interface BucketStats {
  bucket: ScoreBucket;
  count: number;
  avg_return: Record<ForwardHorizon, number | null>;
  median_return: Record<ForwardHorizon, number | null>;
  win_rate: Record<ForwardHorizon, number | null>;
  avg_excess_return: Record<ForwardHorizon, number | null>;
}

export interface RegimeBucketStats {
  regime: string;
  stats: BucketStats[];
}

export interface SignalValidation {
  family: string;
  threshold: number;
  direction: "above" | "below";
  count: number;
  avg_forward_return: Record<ForwardHorizon, number | null>;
  win_rate: Record<ForwardHorizon, number | null>;
}

export interface ThresholdCalibration {
  current_buy_threshold: number;
  current_sell_threshold: number;
  suggested_buy_threshold: number;
  suggested_sell_threshold: number;
  walk_forward_sharpe: number | null;
  note: string;
}

export interface BacktestResult {
  ticker: string;
  total_signals: number;
  date_range: { start_index: number; end_index: number };
  bucket_stats: BucketStats[];
  regime_stats: RegimeBucketStats[];
  signal_validations: SignalValidation[];
  threshold_calibration: ThresholdCalibration;
  benchmark_returns: Record<ForwardHorizon, number | null>;
  limitations: string[];
}

// ── Score bucket classification ───────────────────────────────────────────

export function classifyBucket(score: number): ScoreBucket {
  if (score < 35) return "<35";
  if (score < 45) return "35-45";
  if (score < 55) return "45-55";
  if (score < 65) return "55-65";
  if (score < 75) return "65-75";
  if (score < 85) return "75-85";
  return "85+";
}

// ── Signal Family Weights (same as scoring.ts) ────────────────────────────

const SIGNAL_FAMILY_WEIGHTS = {
  trend: 0.30,
  momentum: 0.20,
  trendStrength: 0.15,
  volume: 0.15,
  supportResistance: 0.10,
  volatility: 0.10,
};

// ── Score technical from indicators (pure, no external data) ──────────────

export function scoreTechnicalFromIndicators(ind: AllIndicators): {
  technical_score: number;
  trend_score: number;
  momentum_score: number;
  trend_strength_score: number;
  volume_score: number;
  support_resistance_score: number;
  volatility_score: number;
} {
  const trend = scoreTrend(ind);
  const momentum = scoreMomentum(ind);
  const trendStrength = scoreTrendStrength(ind);
  const volume = scoreVolume(ind);
  const sr = scoreSR(ind);
  const volatility = scoreVol(ind);

  const technical_score = clamp(
    trend * SIGNAL_FAMILY_WEIGHTS.trend +
    momentum * SIGNAL_FAMILY_WEIGHTS.momentum +
    trendStrength * SIGNAL_FAMILY_WEIGHTS.trendStrength +
    volume * SIGNAL_FAMILY_WEIGHTS.volume +
    sr * SIGNAL_FAMILY_WEIGHTS.supportResistance +
    volatility * SIGNAL_FAMILY_WEIGHTS.volatility
  );

  return {
    technical_score,
    trend_score: trend,
    momentum_score: momentum,
    trend_strength_score: trendStrength,
    volume_score: volume,
    support_resistance_score: sr,
    volatility_score: volatility,
  };
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ── Simplified signal family scoring (deterministic, reuses indicator logic) ─

function scoreTrend(ind: AllIndicators): number {
  let score = 0;
  let max = 0;

  max += 25;
  const above20 = ind.sma20 != null && ind.price > ind.sma20;
  const above50 = ind.sma50 != null && ind.price > ind.sma50;
  const above200 = ind.sma200 != null && ind.price > ind.sma200;
  const aboveCount = [above20, above50, above200].filter(Boolean).length;
  if (aboveCount === 3) score += 25;
  else if (aboveCount === 2) score += 18;
  else if (aboveCount === 1) score += 10;
  else score += 2;

  max += 20;
  if (ind.sma50 != null && ind.sma200 != null) {
    const sma20v = ind.sma20 ?? ind.ema20;
    if (sma20v != null && sma20v > ind.sma50 && ind.sma50 > ind.sma200) score += 20;
    else if (sma20v != null && sma20v < ind.sma50 && ind.sma50 < ind.sma200) score += 2;
    else score += 10;
  } else {
    score += 10;
  }

  max += 15;
  if (ind.ema20 != null && ind.ema50 != null && ind.ema200 != null) {
    if (ind.price > ind.ema20 && ind.ema20 > ind.ema50 && ind.ema50 > ind.ema200) score += 15;
    else if (ind.price > ind.ema50) score += 10;
    else score += 3;
  } else {
    score += 7;
  }

  max += 20;
  if (ind.sma50Slope != null) {
    if (ind.sma50Slope > 1) score += 10;
    else if (ind.sma50Slope > 0) score += 7;
    else if (ind.sma50Slope < -1) score += 2;
    else score += 5;
  } else score += 5;
  if (ind.sma200Slope != null) {
    if (ind.sma200Slope > 0.5) score += 10;
    else if (ind.sma200Slope > 0) score += 7;
    else if (ind.sma200Slope < -0.5) score += 2;
    else score += 5;
  } else score += 5;

  max += 20;
  if (ind.goldenCross) score += 15;
  else if (ind.deathCross) score += 3;
  else score += 10;

  return clamp((score / max) * 100);
}

function scoreMomentum(ind: AllIndicators): number {
  let score = 0;
  let max = 0;

  max += 30;
  if (ind.rsi14 != null) {
    if (ind.rsi14 >= 50 && ind.rsi14 < 70) score += 25;
    else if (ind.rsi14 >= 70) score += 12;
    else if (ind.rsi14 < 30) score += 8;
    else if (ind.rsi14 >= 40) score += 18;
    else score += 10;
  } else score += 15;

  max += 25;
  if (ind.macd) {
    if (ind.macd.crossover === "bullish") score += 22;
    else if (ind.macd.crossover === "bearish") score += 5;
    else if (ind.macd.macd > ind.macd.signal && ind.macd.histogramRising) score += 20;
    else if (ind.macd.macd > ind.macd.signal) score += 15;
    else if (ind.macd.histogramRising) score += 12;
    else score += 8;
  } else score += 12;

  max += 20;
  if (ind.momentum1m != null) {
    if (ind.momentum1m > 8) score += 20;
    else if (ind.momentum1m > 3) score += 15;
    else if (ind.momentum1m > 0) score += 10;
    else if (ind.momentum1m > -5) score += 5;
    else score += 2;
  } else score += 10;

  max += 25;
  const periods = [ind.momentum1m, ind.momentum3m, ind.momentum6m].filter(v => v != null) as number[];
  if (periods.length >= 2) {
    const allPos = periods.every(m => m > 0);
    const allNeg = periods.every(m => m < 0);
    if (allPos && periods[0]! > periods[periods.length - 1]!) score += 25;
    else if (allPos) score += 20;
    else if (allNeg) score += 3;
    else score += 12;
  } else score += 12;

  return clamp((score / max) * 100);
}

function scoreTrendStrength(ind: AllIndicators): number {
  if (!ind.adx) return 50;
  const { adx: adxVal, plusDI, minusDI } = ind.adx;
  let score = 0;

  if (adxVal > 40) score += 30;
  else if (adxVal > 25) score += 25;
  else if (adxVal > 20) score += 15;
  else score += 8;

  if (plusDI > minusDI) {
    const ratio = minusDI > 0 ? plusDI / minusDI : 2;
    if (ratio > 1.5 && adxVal > 20) score += 40;
    else score += 25;
  } else {
    const ratio = plusDI > 0 ? minusDI / plusDI : 2;
    if (ratio > 1.5 && adxVal > 20) score += 10;
    else score += 20;
  }

  if (adxVal > 25 && plusDI > minusDI) score += 30;
  else if (adxVal > 25 && minusDI > plusDI) score += 10;
  else score += 15;

  return clamp(score);
}

function scoreVolume(ind: AllIndicators): number {
  let score = 0;
  let max = 0;

  max += 30;
  if (ind.volumeRatio != null) {
    if (ind.volumeRatio > 2.0) score += 30;
    else if (ind.volumeRatio > 1.3) score += 25;
    else if (ind.volumeRatio > 0.8) score += 18;
    else score += 8;
  } else score += 15;

  max += 25;
  if (ind.volumeTrend != null) {
    if (ind.volumeTrend > 20) score += 25;
    else if (ind.volumeTrend > 0) score += 18;
    else if (ind.volumeTrend > -20) score += 12;
    else score += 5;
  } else score += 12;

  max += 20;
  if (ind.supportResistance?.isBreakout) {
    if (ind.breakoutVolume) score += 20;
    else score += 8;
  } else score += 10;

  max += 25;
  if (ind.obvTrend != null) {
    if (ind.obvTrend === "rising") score += 25;
    else if (ind.obvTrend === "flat") score += 15;
    else score += 5;
  } else score += 12;

  return clamp((score / max) * 100);
}

function scoreSR(ind: AllIndicators): number {
  if (!ind.supportResistance) return 50;
  const sr = ind.supportResistance;
  let score = 0;
  let max = 0;

  max += 25;
  const range100 = sr.high100 - sr.low100;
  const rangePos = range100 > 0 ? (ind.price - sr.low100) / range100 : 0.5;
  if (rangePos > 0.8) score += 22;
  else if (rangePos > 0.5) score += 18;
  else if (rangePos > 0.3) score += 10;
  else score += 4;

  max += 25;
  if (sr.distanceToSupport != null) {
    if (sr.distanceToSupport < 3) score += 22;
    else if (sr.distanceToSupport < 7) score += 18;
    else score += 10;
  } else score += 12;

  max += 25;
  if (sr.distanceToResistance != null) {
    if (sr.distanceToResistance > 10) score += 25;
    else if (sr.distanceToResistance > 3) score += 18;
    else score += 8;
  } else score += 12;

  max += 25;
  if (sr.isBreakout) score += 25;
  else if (sr.isBreakdown) score += 3;
  else score += 12;

  return clamp((score / max) * 100);
}

function scoreVol(ind: AllIndicators): number {
  let score = 0;
  let max = 0;

  max += 30;
  if (ind.atrPercent != null) {
    if (ind.atrPercent < 1.5) score += 30;
    else if (ind.atrPercent < 2.5) score += 25;
    else if (ind.atrPercent < 4) score += 18;
    else if (ind.atrPercent < 6) score += 10;
    else score += 5;
  } else score += 15;

  max += 25;
  if (ind.bollingerBands) {
    const width = ind.bollingerBands.width;
    if (width < 5) score += 20;
    else if (width < 10) score += 18;
    else if (width < 20) score += 12;
    else score += 5;
  } else score += 12;

  max += 25;
  if (ind.realizedVol20 != null) {
    if (ind.realizedVol20 < 15) score += 25;
    else if (ind.realizedVol20 < 25) score += 20;
    else if (ind.realizedVol20 < 35) score += 12;
    else score += 5;
  } else score += 12;

  max += 20;
  if (ind.volState === "contraction") score += 18;
  else if (ind.volState === "expansion") score += 8;
  else if (ind.volState === "normal") score += 14;
  else score += 10;

  return clamp((score / max) * 100);
}

// ── Core Backtesting Engine ───────────────────────────────────────────────

const MIN_LOOKBACK = 200;
const STEP_SIZE = 5;

export function runBacktest(
  bars: OHLCVBar[],
  niftyBars: OHLCVBar[] | null
): BacktestSignal[] {
  const signals: BacktestSignal[] = [];

  if (bars.length < MIN_LOOKBACK + 120) return signals;

  const maxSignalIndex = bars.length - 1;

  for (let i = MIN_LOOKBACK; i <= maxSignalIndex - 5; i += STEP_SIZE) {
    const slice = bars.slice(0, i + 1);
    const ind = computeAllIndicators(slice);
    if (!ind) continue;

    const scores = scoreTechnicalFromIndicators(ind);

    let regime: MarketRegime | null = null;
    if (niftyBars && niftyBars.length >= i + 1) {
      const niftySlice = niftyBars.slice(0, i + 1);
      if (niftySlice.length >= 50) {
        regime = classifyRegime(niftySlice);
      }
    }

    const forward: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };
    const signalPrice = bars[i]!.close;

    for (const h of FORWARD_HORIZONS) {
      const futureIdx = i + h;
      if (futureIdx < bars.length) {
        forward[h] = ((bars[futureIdx]!.close - signalPrice) / signalPrice) * 100;
      }
    }

    signals.push({
      date_index: i,
      technical_score: scores.technical_score,
      trend_score: scores.trend_score,
      momentum_score: scores.momentum_score,
      trend_strength_score: scores.trend_strength_score,
      volume_score: scores.volume_score,
      support_resistance_score: scores.support_resistance_score,
      volatility_score: scores.volatility_score,
      regime,
      forward_returns: forward,
    });
  }

  return signals;
}

// ── Benchmark Returns ─────────────────────────────────────────────────────

export function computeBenchmarkReturns(
  bars: OHLCVBar[],
  signals: BacktestSignal[]
): Record<ForwardHorizon, number | null> {
  const result: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };

  for (const h of FORWARD_HORIZONS) {
    const returns: number[] = [];
    for (const s of signals) {
      const futureIdx = s.date_index + h;
      if (futureIdx < bars.length) {
        const ret = ((bars[futureIdx]!.close - bars[s.date_index]!.close) / bars[s.date_index]!.close) * 100;
        returns.push(ret);
      }
    }
    result[h] = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : null;
  }

  return result;
}

// ── Statistics Helpers ─────────────────────────────────────────────────────

function median(arr: number[]): number | null {
  if (arr.length === 0) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

function winRate(returns: number[]): number | null {
  if (returns.length === 0) return null;
  return (returns.filter(r => r > 0).length / returns.length) * 100;
}

// ── Bucket Statistics ─────────────────────────────────────────────────────

export function computeBucketStats(
  signals: BacktestSignal[],
  benchmarkReturns: Record<ForwardHorizon, number | null>
): BucketStats[] {
  return SCORE_BUCKETS.map(bucket => {
    const matching = signals.filter(s => classifyBucket(s.technical_score) === bucket);

    const avg_return: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };
    const median_return: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };
    const win_rate_h: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };
    const avg_excess: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };

    for (const h of FORWARD_HORIZONS) {
      const returns = matching
        .map(s => s.forward_returns[h])
        .filter((v): v is number => v != null);

      if (returns.length > 0) {
        avg_return[h] = Math.round((returns.reduce((a, b) => a + b, 0) / returns.length) * 100) / 100;
        median_return[h] = Math.round(median(returns)! * 100) / 100;
        win_rate_h[h] = Math.round(winRate(returns)! * 100) / 100;
        const bench = benchmarkReturns[h];
        avg_excess[h] = bench != null ? Math.round((avg_return[h]! - bench) * 100) / 100 : null;
      }
    }

    return {
      bucket,
      count: matching.length,
      avg_return,
      median_return,
      win_rate: win_rate_h,
      avg_excess_return: avg_excess,
    };
  });
}

// ── Regime-segmented Stats ────────────────────────────────────────────────

export function computeRegimeStats(signals: BacktestSignal[], benchmarkReturns: Record<ForwardHorizon, number | null>): RegimeBucketStats[] {
  const regimeGroups: Record<string, BacktestSignal[]> = {};

  for (const s of signals) {
    const regime = s.regime?.regime ?? "UNKNOWN";
    if (!regimeGroups[regime]) regimeGroups[regime] = [];
    regimeGroups[regime]!.push(s);
  }

  return Object.entries(regimeGroups).map(([regime, sigs]) => ({
    regime,
    stats: computeBucketStats(sigs, benchmarkReturns),
  }));
}

// ── Signal Family Validation ──────────────────────────────────────────────

export function validateSignalFamilies(signals: BacktestSignal[]): SignalValidation[] {
  const families: { key: keyof BacktestSignal; label: string; threshold: number; direction: "above" | "below" }[] = [
    { key: "trend_score", label: "Trend", threshold: 65, direction: "above" },
    { key: "trend_score", label: "Trend (weak)", threshold: 35, direction: "below" },
    { key: "momentum_score", label: "Momentum", threshold: 65, direction: "above" },
    { key: "momentum_score", label: "Momentum (weak)", threshold: 35, direction: "below" },
    { key: "trend_strength_score", label: "Trend Strength", threshold: 60, direction: "above" },
    { key: "volume_score", label: "Volume", threshold: 65, direction: "above" },
    { key: "support_resistance_score", label: "S/R (strong)", threshold: 70, direction: "above" },
    { key: "volatility_score", label: "Low Volatility", threshold: 70, direction: "above" },
  ];

  return families.map(({ key, label, threshold, direction }) => {
    const matching = signals.filter(s => {
      const val = s[key] as number;
      return direction === "above" ? val >= threshold : val <= threshold;
    });

    const avg_forward_return: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };
    const win_rate_h: Record<ForwardHorizon, number | null> = { 5: null, 20: null, 60: null, 120: null };

    for (const h of FORWARD_HORIZONS) {
      const returns = matching.map(s => s.forward_returns[h]).filter((v): v is number => v != null);
      if (returns.length > 0) {
        avg_forward_return[h] = Math.round((returns.reduce((a, b) => a + b, 0) / returns.length) * 100) / 100;
        win_rate_h[h] = Math.round(winRate(returns)! * 100) / 100;
      }
    }

    return {
      family: label,
      threshold,
      direction,
      count: matching.length,
      avg_forward_return,
      win_rate: win_rate_h,
    };
  });
}

// ── Threshold Calibration (Walk-forward) ──────────────────────────────────

export function calibrateThresholds(signals: BacktestSignal[]): ThresholdCalibration {
  if (signals.length < 20) {
    return {
      current_buy_threshold: 65,
      current_sell_threshold: 35,
      suggested_buy_threshold: 65,
      suggested_sell_threshold: 35,
      walk_forward_sharpe: null,
      note: "Insufficient signals for calibration",
    };
  }

  // Split into training (70%) and validation (30%) based on time order
  const splitIdx = Math.floor(signals.length * 0.7);
  const training = signals.slice(0, splitIdx);
  const validation = signals.slice(splitIdx);

  // Find optimal buy threshold on training set (maximize 20-day excess return)
  let bestBuy = 65;
  let bestBuyReturn = -Infinity;

  for (let th = 55; th <= 80; th += 5) {
    const buys = training.filter(s => s.technical_score >= th);
    const returns = buys.map(s => s.forward_returns[20]).filter((v): v is number => v != null);
    if (returns.length >= 3) {
      const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
      if (avg > bestBuyReturn) {
        bestBuyReturn = avg;
        bestBuy = th;
      }
    }
  }

  // Find optimal sell threshold on training set
  let bestSell = 35;
  let bestSellReturn = Infinity;

  for (let th = 25; th <= 45; th += 5) {
    const sells = training.filter(s => s.technical_score <= th);
    const returns = sells.map(s => s.forward_returns[20]).filter((v): v is number => v != null);
    if (returns.length >= 3) {
      const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
      if (avg < bestSellReturn) {
        bestSellReturn = avg;
        bestSell = th;
      }
    }
  }

  // Validate on out-of-sample data (walk-forward Sharpe-like metric)
  let sharpe: number | null = null;
  const valBuys = validation.filter(s => s.technical_score >= bestBuy);
  const valReturns = valBuys.map(s => s.forward_returns[20]).filter((v): v is number => v != null);

  if (valReturns.length >= 3) {
    const mean = valReturns.reduce((a, b) => a + b, 0) / valReturns.length;
    const variance = valReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / valReturns.length;
    const std = Math.sqrt(variance);
    sharpe = std > 0 ? Math.round((mean / std) * 100) / 100 : null;
  }

  return {
    current_buy_threshold: 65,
    current_sell_threshold: 35,
    suggested_buy_threshold: bestBuy,
    suggested_sell_threshold: bestSell,
    walk_forward_sharpe: sharpe,
    note: sharpe != null && sharpe > 0.3
      ? "Walk-forward validation supports suggested thresholds"
      : "Walk-forward results are marginal — current thresholds may be adequate",
  };
}

// ── Full Backtest Runner ──────────────────────────────────────────────────

export function runFullBacktest(
  ticker: string,
  bars: OHLCVBar[],
  niftyBars: OHLCVBar[] | null
): BacktestResult {
  const signals = runBacktest(bars, niftyBars);
  const benchmarkReturns = computeBenchmarkReturns(bars, signals);
  const bucketStats = computeBucketStats(signals, benchmarkReturns);
  const regimeStats = computeRegimeStats(signals, benchmarkReturns);
  const signalValidations = validateSignalFamilies(signals);
  const thresholdCalibration = calibrateThresholds(signals);

  const limitations = [
    "Technical-only backtest: fundamentals, valuation, and sentiment are NOT historically reconstructed",
    "Survivorship bias: only currently listed stocks are tested",
    "Static universe: does not account for index reconstitution",
    "No transaction costs or slippage modeled",
    "Single-stock analysis: portfolio effects not considered",
    "Yahoo Finance 1-year history limit constrains sample size",
    "Regime classification uses same lookback as signals (not independently sourced)",
  ];

  return {
    ticker: ticker.toUpperCase(),
    total_signals: signals.length,
    date_range: {
      start_index: signals.length > 0 ? signals[0]!.date_index : 0,
      end_index: signals.length > 0 ? signals[signals.length - 1]!.date_index : 0,
    },
    bucket_stats: bucketStats,
    regime_stats: regimeStats,
    signal_validations: signalValidations,
    threshold_calibration: thresholdCalibration,
    benchmark_returns: benchmarkReturns,
    limitations,
  };
}
