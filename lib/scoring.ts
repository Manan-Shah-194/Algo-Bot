// Phase 8A: Signal-family scoring engine with regime + relative strength
import {
  getProvider,
  type Scenario,
  type Fundamentals,
  type Financials,
  type NormalizedFundamentals,
  normalizeYahooFundamentals,
} from "./data-providers";
import { fetchTickerNews } from "./news";
import { scoreSentiment, type SentimentResult } from "./sentiment";
import { computeAllIndicators, type AllIndicators, type OHLCVBar } from "./indicators";
import { detectMarketRegime, type MarketRegime } from "./regime";
import { computeRelativeStrength, fetchNiftyCloses, type RelativeStrengthResult } from "./relative-strength";
import {
  computeFundamentalIntelligence,
  scoreValuationQuality,
  type FundamentalIntelligence,
} from "./fundamentals";
import { computeEntryReadiness, type EntryReadinessResult } from "./entry-readiness";

export type {
  FactorScore,
  FactorBreakdown,
  Horizon,
  HorizonResult,
  TechnicalDetails,
  MarketContext,
  RelativeStrengthOutput,
} from "./types";

import type {
  FactorScore,
  FactorBreakdown,
  Horizon,
  HorizonResult,
  TechnicalDetails,
  MarketContext,
  RelativeStrengthOutput,
} from "./types";

export interface SignalFamilyScore {
  score: number;
  available: boolean;
  evidence: string[];
  warnings: string[];
}

export interface ScoringResult {
  ticker: string;
  factors: FactorBreakdown;
  horizons: Record<Horizon, HorizonResult>;
  data_quality: number;
  reasoning: string;
  details: {
    p_up: number;
    p_nu: number;
    p_dn: number;
    scenario_score: number;
    sentiment_label: string;
    news_count: number;
    positive: number;
    negative: number;
    neutral: number;
  };
  sentiment_headlines: { title: string; sentiment: string; score: number }[];
  technical_details: TechnicalDetails;
  market_context: MarketContext;
  relative_strength: RelativeStrengthOutput;
  indicators?: AllIndicators;
  fundamental_details?: FundamentalIntelligence;
  entry_readiness?: EntryReadinessResult;
}

const HORIZON_WEIGHTS: Record<Horizon, Record<string, number>> = {
  short:  { technical: 0.55, fundamental: 0.05, valuation: 0.05, sentiment: 0.25, risk: 0.10 },
  medium: { technical: 0.35, fundamental: 0.25, valuation: 0.15, sentiment: 0.15, risk: 0.10 },
  long:   { technical: 0.15, fundamental: 0.40, valuation: 0.25, sentiment: 0.05, risk: 0.15 },
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function linearScale(value: number, lowBad: number, highGood: number): number {
  if (highGood === lowBad) return 50;
  return clamp(((value - lowBad) / (highGood - lowBad)) * 100);
}

// ── Signal Family: Trend Structure ──────────────────────────────────────────
// SMA/EMA alignment, MA slope, golden/death cross
// Weight: 30% of technical

function scoreTrendStructure(ind: AllIndicators): SignalFamilyScore {
  const evidence: string[] = [];
  const warnings: string[] = [];
  let score = 0;
  let maxScore = 0;

  // Price vs major MAs (0-25)
  maxScore += 25;
  const above20 = ind.sma20 != null && ind.price > ind.sma20;
  const above50 = ind.sma50 != null && ind.price > ind.sma50;
  const above200 = ind.sma200 != null && ind.price > ind.sma200;
  const maCount = [ind.sma20, ind.sma50, ind.sma200].filter(v => v != null).length;

  if (maCount === 0) {
    score += 12;
  } else {
    const aboveCount = [above20, above50, above200].filter(Boolean).length;
    if (aboveCount === 3) {
      score += 25;
      evidence.push("Price above SMA 20, 50 and 200");
    } else if (aboveCount === 2) {
      score += 18;
      if (above200) evidence.push("Price above SMA 200");
    } else if (aboveCount === 1) {
      score += 10;
      if (!above200) warnings.push("Price below SMA 200");
    } else {
      score += 2;
      warnings.push("Price below all major moving averages");
    }
  }

  // MA alignment stack (0-20)
  maxScore += 20;
  if (ind.sma50 != null && ind.sma200 != null) {
    const sma20v = ind.sma20 ?? ind.ema20;
    if (sma20v != null && sma20v > ind.sma50 && ind.sma50 > ind.sma200) {
      score += 20;
      evidence.push("Bullish MA stack (short > medium > long)");
    } else if (sma20v != null && sma20v < ind.sma50 && ind.sma50 < ind.sma200) {
      score += 2;
      warnings.push("Bearish MA stack");
    } else {
      score += 10;
    }
  } else {
    score += 10;
  }

  // EMA alignment (0-15)
  maxScore += 15;
  if (ind.ema20 != null && ind.ema50 != null && ind.ema200 != null) {
    if (ind.price > ind.ema20 && ind.ema20 > ind.ema50 && ind.ema50 > ind.ema200) {
      score += 15;
      evidence.push("Full EMA alignment (20>50>200)");
    } else if (ind.price > ind.ema50) {
      score += 10;
    } else {
      score += 3;
    }
  } else {
    score += 7;
  }

  // MA slopes (0-20)
  maxScore += 20;
  if (ind.sma50Slope != null) {
    if (ind.sma50Slope > 1) {
      score += 10;
      evidence.push(`SMA 50 rising (${ind.sma50Slope.toFixed(1)}%)`);
    } else if (ind.sma50Slope > 0) {
      score += 7;
    } else if (ind.sma50Slope < -1) {
      warnings.push(`SMA 50 falling (${ind.sma50Slope.toFixed(1)}%)`);
      score += 2;
    } else {
      score += 5;
    }
  } else {
    score += 5;
  }
  if (ind.sma200Slope != null) {
    if (ind.sma200Slope > 0.5) { score += 10; }
    else if (ind.sma200Slope > 0) { score += 7; }
    else if (ind.sma200Slope < -0.5) { score += 2; }
    else { score += 5; }
  } else {
    score += 5;
  }

  // Golden/Death Cross as slow confirmation (0-20)
  maxScore += 20;
  if (ind.goldenCross) {
    score += 15;
    evidence.push("Recent Golden Cross (SMA 50 crossed above SMA 200)");
  } else if (ind.deathCross) {
    score += 3;
    warnings.push("Recent Death Cross (SMA 50 crossed below SMA 200)");
  } else {
    score += 10;
  }

  return {
    score: clamp((score / maxScore) * 100),
    available: true,
    evidence,
    warnings,
  };
}

// ── Signal Family: Momentum ─────────────────────────────────────────────────
// RSI, MACD, ROC, multi-period momentum
// Weight: 20% of technical

function scoreMomentum(ind: AllIndicators, adxResult: { adx: number; plusDI: number; minusDI: number } | null): SignalFamilyScore {
  const evidence: string[] = [];
  const warnings: string[] = [];
  let score = 0;
  let maxScore = 0;

  // RSI interpreted in context (0-30)
  maxScore += 30;
  if (ind.rsi14 != null) {
    const rsiVal = ind.rsi14;
    const strongUptrend = adxResult != null && adxResult.adx > 25 && adxResult.plusDI > adxResult.minusDI;
    const strongDowntrend = adxResult != null && adxResult.adx > 25 && adxResult.minusDI > adxResult.plusDI;

    if (rsiVal >= 50 && rsiVal < 70) {
      score += 25;
      evidence.push(`RSI ${Math.round(rsiVal)} — healthy momentum`);
    } else if (rsiVal >= 70) {
      if (strongUptrend) {
        // High RSI in strong uptrend is sustainable momentum
        score += 20;
        evidence.push(`RSI ${Math.round(rsiVal)} in strong uptrend — sustained momentum`);
      } else {
        score += 10;
        warnings.push(`RSI ${Math.round(rsiVal)} — overbought`);
      }
    } else if (rsiVal < 30) {
      if (strongDowntrend) {
        // Oversold in downtrend is NOT a buy signal
        score += 5;
        warnings.push(`RSI ${Math.round(rsiVal)} oversold in downtrend — not a reversal signal`);
      } else {
        score += 12;
        warnings.push(`RSI ${Math.round(rsiVal)} — oversold, potential bounce`);
      }
    } else if (rsiVal >= 40) {
      score += 18;
    } else {
      score += 10;
    }
  } else {
    score += 15;
  }

  // MACD interpreted in context (0-25)
  maxScore += 25;
  if (ind.macd) {
    const m = ind.macd;
    const above200 = ind.sma200 != null && ind.price > ind.sma200;

    if (m.crossover === "bullish") {
      if (above200) {
        score += 25;
        evidence.push("Bullish MACD crossover above SMA 200");
      } else {
        // Weaker signal below 200 MA
        score += 15;
        evidence.push("Bullish MACD crossover (below SMA 200 — weaker)");
      }
    } else if (m.crossover === "bearish") {
      score += 5;
      warnings.push("Bearish MACD crossover");
    } else if (m.macd > m.signal && m.histogramRising) {
      score += 20;
      evidence.push("MACD above signal, histogram rising");
    } else if (m.macd > m.signal) {
      score += 15;
    } else if (m.histogramRising) {
      score += 12;
      evidence.push("MACD histogram improving");
    } else {
      score += 8;
    }
  } else {
    score += 12;
  }

  // ROC / short-term momentum (0-20)
  maxScore += 20;
  if (ind.momentum1m != null) {
    if (ind.momentum1m > 8) { score += 20; evidence.push(`+${ind.momentum1m.toFixed(1)}% 1M momentum`); }
    else if (ind.momentum1m > 3) { score += 15; evidence.push(`+${ind.momentum1m.toFixed(1)}% 1M momentum`); }
    else if (ind.momentum1m > 0) { score += 10; }
    else if (ind.momentum1m > -5) { score += 5; }
    else { warnings.push(`${ind.momentum1m.toFixed(1)}% 1M decline`); score += 2; }
  } else {
    score += 10;
  }

  // Multi-period momentum confirmation (0-25)
  maxScore += 25;
  const momPeriods = [
    { val: ind.momentum1m, label: "1M" },
    { val: ind.momentum3m, label: "3M" },
    { val: ind.momentum6m, label: "6M" },
  ].filter(m => m.val != null) as { val: number; label: string }[];

  if (momPeriods.length >= 2) {
    const allPositive = momPeriods.every(m => m.val > 0);
    const allNegative = momPeriods.every(m => m.val < 0);
    const accelerating = momPeriods.length >= 2 && momPeriods[0]!.val > momPeriods[momPeriods.length - 1]!.val;

    if (allPositive && accelerating) {
      score += 25;
      evidence.push("Accelerating positive momentum across timeframes");
    } else if (allPositive) {
      score += 20;
      evidence.push("Positive momentum across all timeframes");
    } else if (allNegative) {
      score += 3;
      warnings.push("Negative momentum across all timeframes");
    } else {
      score += 12;
    }
  } else {
    score += 12;
  }

  return {
    score: clamp((score / maxScore) * 100),
    available: ind.rsi14 != null || ind.macd != null,
    evidence,
    warnings,
  };
}

// ── Signal Family: Trend Strength ───────────────────────────────────────────
// ADX, +DI, -DI
// Weight: 15% of technical

function scoreTrendStrength(ind: AllIndicators): SignalFamilyScore {
  const evidence: string[] = [];
  const warnings: string[] = [];

  if (!ind.adx) {
    return { score: 50, available: false, evidence: [], warnings: ["ADX unavailable"] };
  }

  const { adx: adxVal, plusDI, minusDI } = ind.adx;
  let score = 0;

  // ADX value indicates trend strength regardless of direction
  if (adxVal > 40) {
    score += 30;
    evidence.push(`ADX ${adxVal.toFixed(0)} — very strong trend`);
  } else if (adxVal > 25) {
    score += 25;
    evidence.push(`ADX ${adxVal.toFixed(0)} — strong trend`);
  } else if (adxVal > 20) {
    score += 15;
    evidence.push(`ADX ${adxVal.toFixed(0)} — developing trend`);
  } else {
    score += 8;
    warnings.push(`ADX ${adxVal.toFixed(0)} — weak/no trend`);
  }

  // Directional indicators
  if (plusDI > minusDI) {
    const ratio = minusDI > 0 ? plusDI / minusDI : 2;
    if (ratio > 1.5 && adxVal > 20) {
      score += 40;
      evidence.push(`+DI (${plusDI.toFixed(0)}) dominant over -DI (${minusDI.toFixed(0)})`);
    } else {
      score += 25;
      evidence.push(`+DI above -DI`);
    }
  } else {
    const ratio = plusDI > 0 ? minusDI / plusDI : 2;
    if (ratio > 1.5 && adxVal > 20) {
      score += 10;
      warnings.push(`-DI (${minusDI.toFixed(0)}) dominant over +DI (${plusDI.toFixed(0)})`);
    } else {
      score += 20;
    }
  }

  // ADX direction (rising ADX = strengthening trend)
  // Approximate by checking if current conditions are strong
  if (adxVal > 25 && plusDI > minusDI) {
    score += 30;
  } else if (adxVal > 25 && minusDI > plusDI) {
    score += 10;
  } else {
    score += 15;
  }

  return {
    score: clamp(score),
    available: true,
    evidence,
    warnings,
  };
}

// ── Signal Family: Volatility Condition ─────────────────────────────────────
// ATR, Bollinger width, realized vol, expansion/contraction
// Weight: 10% of technical

function scoreVolatilityCondition(ind: AllIndicators): SignalFamilyScore {
  const evidence: string[] = [];
  const warnings: string[] = [];
  let score = 0;
  let maxScore = 0;

  // ATR as % of price — lower volatility = more stable (0-30)
  maxScore += 30;
  if (ind.atrPercent != null) {
    if (ind.atrPercent < 1.5) { score += 30; evidence.push("Very low daily volatility"); }
    else if (ind.atrPercent < 2.5) { score += 25; evidence.push("Low daily volatility"); }
    else if (ind.atrPercent < 4) { score += 18; }
    else if (ind.atrPercent < 6) { score += 10; warnings.push(`Elevated volatility (ATR ${ind.atrPercent.toFixed(1)}%)`); }
    else { score += 5; warnings.push(`High volatility (ATR ${ind.atrPercent.toFixed(1)}%)`); }
  } else {
    score += 15;
  }

  // Bollinger Band width (0-25)
  maxScore += 25;
  if (ind.bollingerBands) {
    const width = ind.bollingerBands.width;
    if (width < 5) {
      score += 20;
      evidence.push("Tight Bollinger Bands — low volatility compression");
    } else if (width < 10) {
      score += 18;
    } else if (width < 20) {
      score += 12;
    } else {
      score += 5;
      warnings.push("Wide Bollinger Bands — high volatility");
    }
  } else {
    score += 12;
  }

  // Realized volatility (0-25)
  maxScore += 25;
  if (ind.realizedVol20 != null) {
    if (ind.realizedVol20 < 15) { score += 25; }
    else if (ind.realizedVol20 < 25) { score += 20; }
    else if (ind.realizedVol20 < 35) { score += 12; }
    else { score += 5; warnings.push(`High realized volatility (${ind.realizedVol20.toFixed(0)}%)`); }
  } else {
    score += 12;
  }

  // Volatility state context (0-20)
  maxScore += 20;
  if (ind.volState === "contraction") {
    score += 18;
    evidence.push("Volatility contraction (potential setup for breakout)");
  } else if (ind.volState === "expansion") {
    score += 8;
    warnings.push("Volatility expanding");
  } else if (ind.volState === "normal") {
    score += 14;
  } else {
    score += 10;
  }

  return {
    score: clamp((score / maxScore) * 100),
    available: ind.atrPercent != null || ind.bollingerBands != null,
    evidence,
    warnings,
  };
}

// ── Signal Family: Volume Confirmation ──────────────────────────────────────
// Volume ratio, volume trend, breakout confirmation, OBV
// Weight: 15% of technical

function scoreVolumeConfirmation(ind: AllIndicators): SignalFamilyScore {
  const evidence: string[] = [];
  const warnings: string[] = [];
  let score = 0;
  let maxScore = 0;

  // Volume ratio vs 20-day average (0-30)
  maxScore += 30;
  if (ind.volumeRatio != null) {
    if (ind.volumeRatio > 2.0) {
      score += 30;
      evidence.push(`Volume ${ind.volumeRatio.toFixed(1)}x above average — strong participation`);
    } else if (ind.volumeRatio > 1.3) {
      score += 25;
      evidence.push(`Above-average volume (${ind.volumeRatio.toFixed(1)}x)`);
    } else if (ind.volumeRatio > 0.8) {
      score += 18;
    } else {
      score += 8;
      warnings.push(`Below-average volume (${ind.volumeRatio.toFixed(1)}x)`);
    }
  } else {
    score += 15;
  }

  // Volume trend (0-25)
  maxScore += 25;
  if (ind.volumeTrend != null) {
    if (ind.volumeTrend > 20) {
      score += 25;
      evidence.push("Rising volume trend");
    } else if (ind.volumeTrend > 0) {
      score += 18;
    } else if (ind.volumeTrend > -20) {
      score += 12;
    } else {
      score += 5;
      warnings.push("Declining volume trend");
    }
  } else {
    score += 12;
  }

  // Breakout + volume confirmation (0-20)
  maxScore += 20;
  if (ind.supportResistance?.isBreakout) {
    if (ind.breakoutVolume) {
      score += 20;
      evidence.push("Breakout with strong volume confirmation");
    } else {
      score += 8;
      warnings.push("Breakout without volume confirmation — lower reliability");
    }
  } else {
    score += 10;
  }

  // OBV trend (0-25)
  maxScore += 25;
  if (ind.obvTrend != null) {
    if (ind.obvTrend === "rising") {
      score += 25;
      evidence.push("OBV trending up — accumulation");
    } else if (ind.obvTrend === "flat") {
      score += 15;
    } else {
      score += 5;
      warnings.push("OBV trending down — distribution");
    }
  } else {
    score += 12;
  }

  return {
    score: clamp((score / maxScore) * 100),
    available: ind.volumeRatio != null || ind.obvTrend != null,
    evidence,
    warnings,
  };
}

// ── Signal Family: Support/Resistance Structure ─────────────────────────────
// Swing highs/lows, N-day extremes, breakout/breakdown, distance
// Weight: 10% of technical

function scoreSupportResistance(ind: AllIndicators): SignalFamilyScore {
  const evidence: string[] = [];
  const warnings: string[] = [];

  if (!ind.supportResistance) {
    return { score: 50, available: false, evidence: [], warnings: ["Insufficient data for S/R analysis"] };
  }

  const sr = ind.supportResistance;
  let score = 0;
  let maxScore = 0;

  // 52W range position (0-25)
  maxScore += 25;
  const range100 = sr.high100 - sr.low100;
  const rangePos = range100 > 0 ? (ind.price - sr.low100) / range100 : 0.5;
  if (rangePos > 0.8) {
    score += 22;
    evidence.push("Near 100-day high — strong position");
  } else if (rangePos > 0.5) {
    score += 18;
    evidence.push("Above midpoint of 100-day range");
  } else if (rangePos > 0.3) {
    score += 10;
  } else {
    score += 4;
    warnings.push("Near 100-day low");
  }

  // Distance to support (0-25) — closer support = more safety net
  maxScore += 25;
  if (sr.distanceToSupport != null) {
    if (sr.distanceToSupport < 3) {
      score += 22;
      evidence.push(`Near support (${sr.distanceToSupport.toFixed(1)}% away)`);
    } else if (sr.distanceToSupport < 7) {
      score += 18;
    } else {
      score += 10;
      warnings.push(`Far from support (${sr.distanceToSupport.toFixed(1)}%)`);
    }
  } else {
    score += 12;
  }

  // Distance to resistance (0-25) — more room = more upside
  maxScore += 25;
  if (sr.distanceToResistance != null) {
    if (sr.distanceToResistance > 10) {
      score += 25;
      evidence.push(`Good room to resistance (${sr.distanceToResistance.toFixed(1)}%)`);
    } else if (sr.distanceToResistance > 3) {
      score += 18;
    } else {
      score += 8;
      warnings.push(`Near resistance (${sr.distanceToResistance.toFixed(1)}% away)`);
    }
  } else {
    score += 12;
  }

  // Breakout/breakdown (0-25)
  maxScore += 25;
  if (sr.isBreakout) {
    score += 25;
    evidence.push("Breakout above 20-day high");
  } else if (sr.isBreakdown) {
    score += 3;
    warnings.push("Breakdown below 20-day low");
  } else {
    score += 12;
  }

  return {
    score: clamp((score / maxScore) * 100),
    available: true,
    evidence,
    warnings,
  };
}

// ── Composite Technical Score from Signal Families ──────────────────────────

const SIGNAL_FAMILY_WEIGHTS = {
  trend: 0.30,
  momentum: 0.20,
  trendStrength: 0.15,
  volume: 0.15,
  supportResistance: 0.10,
  volatility: 0.10,
};

function scoreTechnicalFromFamilies(
  ind: AllIndicators,
  regime: MarketRegime | null
): { factorScore: FactorScore; details: TechnicalDetails } {
  const trend = scoreTrendStructure(ind);
  const mom = scoreMomentum(ind, ind.adx);
  const ts = scoreTrendStrength(ind);
  const vol = scoreVolatilityCondition(ind);
  const volConf = scoreVolumeConfirmation(ind);
  const sr = scoreSupportResistance(ind);

  const families = [
    { key: "trend", result: trend, weight: SIGNAL_FAMILY_WEIGHTS.trend },
    { key: "momentum", result: mom, weight: SIGNAL_FAMILY_WEIGHTS.momentum },
    { key: "trendStrength", result: ts, weight: SIGNAL_FAMILY_WEIGHTS.trendStrength },
    { key: "volume", result: volConf, weight: SIGNAL_FAMILY_WEIGHTS.volume },
    { key: "supportResistance", result: sr, weight: SIGNAL_FAMILY_WEIGHTS.supportResistance },
    { key: "volatility", result: vol, weight: SIGNAL_FAMILY_WEIGHTS.volatility },
  ];

  // Redistribute weights for unavailable families
  const available = families.filter(f => f.result.available);
  const missing = families.filter(f => !f.result.available);
  const missingWeight = missing.reduce((s, f) => s + f.weight, 0);
  const availableWeight = available.reduce((s, f) => s + f.weight, 0);

  let techScore = 0;
  if (availableWeight > 0) {
    for (const f of available) {
      const adjustedWeight = f.weight + (f.weight / availableWeight) * missingWeight;
      techScore += f.result.score * adjustedWeight;
    }
  } else {
    techScore = 50;
  }

  // Contextual interactions with regime
  if (regime) {
    // Volatility compression + breakout + volume in bull regime = extra confirmation
    if (ind.volState === "contraction" && ind.supportResistance?.isBreakout && ind.breakoutVolume) {
      if (regime.regime === "BULL" || regime.regime === "STRONG_BULL") {
        techScore = Math.min(100, techScore + 5);
      }
    }
  }

  const allStrengths = families.flatMap(f => f.result.evidence);
  const allWarnings = families.flatMap(f => f.result.warnings);

  return {
    factorScore: {
      score: clamp(techScore),
      available: available.length >= 2,
      strengths: allStrengths.slice(0, 5),
      weaknesses: allWarnings.slice(0, 5),
    },
    details: {
      trend_score: trend.score,
      momentum_score: mom.score,
      trend_strength_score: ts.score,
      volatility_score: vol.score,
      volume_score: volConf.score,
      support_resistance_score: sr.score,
    },
  };
}

// ── 2. Fundamental Factor ───────────────────────────────────────────────────
// Delegates to the modular Fundamental Intelligence Engine (lib/fundamentals).
// The engine combines business growth, profitability, balance sheet, and
// consistency sub-scores into the single Fundamental Score consumed here.

function scoreFundamental(intel: FundamentalIntelligence): FactorScore {
  return {
    score: intel.overall.score,
    available: intel.overall.available,
    strengths: intel.overall.strengths.slice(0, 6),
    weaknesses: intel.overall.weaknesses.slice(0, 6),
  };
}

// ── 3. Valuation Factor ─────────────────────────────────────────────────────
// Delegates to the valuation-quality module (same math as before, now shared
// with the intelligence engine so nothing is computed twice).

function scoreValuation(fund: NormalizedFundamentals | null): FactorScore {
  const sub = scoreValuationQuality(fund);
  return {
    score: sub.score,
    available: sub.available,
    strengths: sub.strengths,
    weaknesses: sub.weaknesses,
  };
}

// ── 4. Sentiment Factor ─────────────────────────────────────────────────────

function _normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
}

function _deduplicateHeadlines<T extends { title: string }>(headlines: T[]): T[] {
  const seen: string[][] = [];
  const out: T[] = [];
  for (const h of headlines) {
    const tokens = new Set(_normalizeTitle(h.title).split(" ").filter(t => t.length > 3));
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

function scoreSentimentFactor(sent: SentimentResult): FactorScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const agg = sent.aggregate;
  const total = agg.positive + agg.negative + agg.neutral;

  if (total === 0) {
    return { score: 50, available: false, strengths: [], weaknesses: ["No news available"] };
  }

  const uniqueHeadlines = _deduplicateHeadlines(sent.headlines);
  const uniqueTotal = uniqueHeadlines.length;

  const avgConfidence = uniqueTotal > 0
    ? uniqueHeadlines.reduce((s, h) => s + h.score, 0) / uniqueTotal
    : 0;

  if (uniqueTotal < 3 || avgConfidence < 35) {
    return {
      score: 50,
      available: false,
      strengths: [],
      weaknesses: [`Insufficient news coverage (${uniqueTotal} distinct article${uniqueTotal !== 1 ? "s" : ""})`],
    };
  }

  let weightedSum = 0;
  let totalWeight = 0;
  for (let i = 0; i < uniqueHeadlines.length; i++) {
    const h = uniqueHeadlines[i]!;
    const recencyWeight = 1 / (1 + i * 0.15);
    const confidenceWeight = h.score < 40 ? 0.4 : h.score < 70 ? 0.7 : 1.0;
    const w = recencyWeight * confidenceWeight;
    const normalizedScore = h.sentiment === "positive" ? h.score : h.sentiment === "negative" ? 100 - h.score : 50;
    weightedSum += normalizedScore * w;
    totalWeight += w;
  }

  const score = totalWeight > 0 ? clamp(weightedSum / totalWeight) : 50;

  const posCount = uniqueHeadlines.filter(h => h.sentiment === "positive").length;
  const negCount = uniqueHeadlines.filter(h => h.sentiment === "negative").length;

  if (posCount > negCount) strengths.push(`${posCount}/${uniqueTotal} headlines positive`);
  else if (negCount > posCount) weaknesses.push(`${negCount}/${uniqueTotal} headlines negative`);

  if (score > 65) strengths.push("Strong positive sentiment");
  else if (score < 35) weaknesses.push("Strong negative sentiment");

  return { score, available: true, strengths, weaknesses };
}

// ── 5. Risk Factor ──────────────────────────────────────────────────────────

function scoreRisk(closes: number[], fund: NormalizedFundamentals | null): FactorScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  let score = 0;
  let factors = 0;

  if (fund?.beta != null) {
    const beta = fund.beta;
    if (beta >= 0.7 && beta <= 1.1) { score += 25; strengths.push(`Beta ${beta.toFixed(2)} — low volatility relative to market`); }
    else if (beta >= 0.5 && beta <= 1.5) { score += 18; }
    else if (beta < 0.5) { score += 15; }
    else if (beta > 2) { weaknesses.push(`Beta ${beta.toFixed(2)} — high systematic risk`); score += 5; }
    else { score += 10; }
    factors++;
  }

  if (closes.length >= 30) {
    const recent = closes.slice(-60);
    const rets = recent.slice(1).map((v, i) => recent[i]! > 0 ? Math.log(v / recent[i]!) : 0);
    const variance = rets.reduce((s, r) => s + r * r, 0) / rets.length;
    const annVol = Math.sqrt(variance * 252) * 100;
    if (annVol < 20) { score += 25; strengths.push("Low historical volatility"); }
    else if (annVol < 30) { score += 20; }
    else if (annVol < 40) { score += 12; }
    else { weaknesses.push(`High volatility (${annVol.toFixed(0)}% annualized)`); score += 5; }
    factors++;
  }

  if (closes.length >= 60) {
    let peak = closes[0]!;
    let maxDD = 0;
    for (const c of closes) {
      if (c > peak) peak = c;
      const dd = (peak - c) / peak;
      if (dd > maxDD) maxDD = dd;
    }
    const ddPct = maxDD * 100;
    if (ddPct < 15) { score += 20; strengths.push("Shallow drawdowns"); }
    else if (ddPct < 25) { score += 15; }
    else if (ddPct < 40) { score += 8; }
    else { weaknesses.push(`Deep max drawdown (${ddPct.toFixed(0)}%)`); score += 3; }
    factors++;
  }

  if (fund?.debt_to_equity != null) {
    const de = fund.debt_to_equity;
    if (de < 30) { score += 15; }
    else if (de < 80) { score += 11; }
    else if (de < 150) { score += 6; }
    else { weaknesses.push("High leverage risk"); score += 2; }
    factors++;
  }

  if (fund?.eps_trailing != null && fund?.eps_forward != null && fund.eps_trailing !== 0) {
    if (fund.eps_trailing < 0 && fund.eps_forward > 0) {
      score += 15; strengths.push("Turning profitable");
    } else if (fund.eps_trailing < 0 && fund.eps_forward < 0) {
      const improvement = Math.abs(fund.eps_forward) < Math.abs(fund.eps_trailing);
      if (improvement) { score += 8; } else { weaknesses.push("Losses widening"); score += 2; }
    } else {
      const epsGrowth = fund.eps_forward / fund.eps_trailing;
      if (epsGrowth > 1.05 && epsGrowth < 1.5) { score += 15; strengths.push("Stable earnings growth outlook"); }
      else if (epsGrowth >= 1) { score += 10; }
      else if (epsGrowth > 0.8) { score += 5; }
      else { weaknesses.push("Declining earnings forecast"); score += 2; }
    }
    factors++;
  }

  if (factors === 0) {
    return { score: 50, available: false, strengths: [], weaknesses: ["Insufficient risk data"] };
  }

  const maxPossible = factors <= 2 ? factors * 25 : 100;
  const normalized = clamp((score / maxPossible) * 100);

  return { score: normalized, available: true, strengths, weaknesses };
}

// ── Weight redistribution for missing data ──────────────────────────────────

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

  const dataQuality = clamp((available.length / keys.length) * 100);
  return { weights: redistributed, dataQuality };
}

// ── Confidence calculation ──────────────────────────────────────────────────

function computeConfidence(
  combined: number,
  factors: FactorBreakdown,
  dataQuality: number
): number {
  const distanceFromNeutral = Math.abs(combined - 50) * 2;

  const keys = Object.keys(factors) as (keyof FactorBreakdown)[];
  const availableScores = keys.filter(k => factors[k].available).map(k => factors[k].score);

  let agreement = 100;
  if (availableScores.length >= 2) {
    const mean = availableScores.reduce((s, v) => s + v, 0) / availableScores.length;
    const variance = availableScores.reduce((s, v) => s + (v - mean) ** 2, 0) / availableScores.length;
    const stddev = Math.sqrt(variance);
    agreement = clamp(100 - stddev * 2);
  }

  return clamp(
    distanceFromNeutral * 0.5 +
    agreement * 0.3 +
    dataQuality * 0.2
  );
}

// ── Regime-aware confidence adjustment ──────────────────────────────────────

function applyRegimeContext(
  combined: number,
  confidence: number,
  regime: MarketRegime | null,
  rs: RelativeStrengthResult | null
): { adjustedConfidence: number } {
  if (!regime) return { adjustedConfidence: confidence };

  let adj = confidence;

  // Regime confirmation/contradiction adjustments (subtle, not dominant)
  const isBullish = combined >= 60;
  const isBearish = combined <= 40;

  if (isBullish) {
    if (regime.regime === "STRONG_BULL" || regime.regime === "BULL") {
      adj = Math.min(100, adj + 5); // Market confirms bullishness
    } else if (regime.regime === "STRONG_BEAR" || regime.regime === "BEAR") {
      adj = Math.max(10, adj - 8); // Swimming against the tide
    } else if (regime.regime === "HIGH_VOLATILITY") {
      adj = Math.max(10, adj - 5);
    }
  }

  if (isBearish) {
    if (regime.regime === "STRONG_BEAR" || regime.regime === "BEAR") {
      adj = Math.min(100, adj + 5);
    } else if (regime.regime === "STRONG_BULL" || regime.regime === "BULL") {
      adj = Math.max(10, adj - 5);
    }
  }

  // Relative strength context
  if (rs) {
    if (rs.classification === "MARKET_LEADER" && isBullish) {
      adj = Math.min(100, adj + 3);
    } else if (rs.classification === "LAGGARD" && isBearish) {
      adj = Math.min(100, adj + 3);
    }
  }

  return { adjustedConfidence: clamp(adj) };
}

// ── Relative strength integration into combined score ───────────────────────
// SHORT TERM: confirmation modifier only
// MEDIUM TERM: small weight influence
// LONG TERM: supporting evidence only

function integrateRelativeStrength(
  combined: number,
  horizon: Horizon,
  rs: RelativeStrengthResult | null
): number {
  if (!rs || rs.score === 50) return combined;

  const rsDeviation = rs.score - 50; // -50 to +50

  // Weight depends on horizon
  let weight: number;
  switch (horizon) {
    case "short":
      weight = 0.03; // Very small confirmation
      break;
    case "medium":
      weight = 0.06; // Meaningful but controlled
      break;
    case "long":
      weight = 0.02; // Supporting evidence only
      break;
  }

  return clamp(combined + rsDeviation * weight);
}

// ── Moving Average crossover integration per horizon ────────────────────────
// SHORT: 20-day MA crossover is the primary signal, 50-day MA as confirmation
// MEDIUM: 50-day MA crossover is the primary signal
// LONG: 200-day MA crossover is the dominant signal

function integrateMASignals(
  combined: number,
  horizon: Horizon,
  ind: AllIndicators | undefined
): number {
  if (!ind) return combined;

  const price = ind.price;
  let adj = 0;

  if (horizon === "short") {
    // 20-day SMA is the primary short-term signal
    if (ind.sma20 != null) {
      const pctFrom20 = ((price - ind.sma20) / ind.sma20) * 100;
      if (pctFrom20 > 0) {
        // Above 20 SMA — bullish; stronger when recently crossed
        adj += Math.min(12, 6 + pctFrom20 * 0.8);
      } else {
        // Below 20 SMA — bearish
        adj += Math.max(-12, -6 + pctFrom20 * 0.8);
      }
    }
    // 50-day SMA as secondary confirmation for short-term
    if (ind.sma50 != null) {
      if (price > ind.sma50) {
        adj += 4;
      } else {
        adj -= 4;
      }
    }
    // 20 crossing above 50 is a strong short-term buy signal
    if (ind.sma20 != null && ind.sma50 != null && ind.sma20 > ind.sma50) {
      adj += 3;
    } else if (ind.sma20 != null && ind.sma50 != null && ind.sma20 < ind.sma50) {
      adj -= 3;
    }
  } else if (horizon === "medium") {
    // 50-day SMA is the primary medium-term signal
    if (ind.sma50 != null) {
      const pctFrom50 = ((price - ind.sma50) / ind.sma50) * 100;
      if (pctFrom50 > 0) {
        adj += Math.min(10, 5 + pctFrom50 * 0.5);
      } else {
        adj += Math.max(-10, -5 + pctFrom50 * 0.5);
      }
    }
    // 200-day as supporting for medium-term
    if (ind.sma200 != null) {
      if (price > ind.sma200) adj += 3;
      else adj -= 3;
    }
  } else {
    // LONG: 200-day SMA is the dominant signal
    if (ind.sma200 != null) {
      const pctFrom200 = ((price - ind.sma200) / ind.sma200) * 100;
      if (pctFrom200 > 0) {
        // Above 200 SMA — long-term bullish
        adj += Math.min(15, 8 + pctFrom200 * 0.5);
      } else {
        // Below 200 SMA — long-term bearish, strong penalty
        adj += Math.max(-15, -8 + pctFrom200 * 0.5);
      }
    }
    // 200-day SMA slope reinforces direction
    if (ind.sma200Slope != null) {
      if (ind.sma200Slope > 0.5) adj += 3;
      else if (ind.sma200Slope < -0.5) adj -= 3;
    }
  }

  return clamp(combined + adj);
}

// ── Main scoring function ───────────────────────────────────────────────────

export async function computeScoring(ticker: string): Promise<ScoringResult> {
  const provider = getProvider();
  // Fetch all data in parallel, including new OHLCV and regime/RS data
  const [closes, bars, tickerNews, rawFund, fin, regime, niftyCloses] = await Promise.all([
    provider.getHistory(ticker),
    provider.getHistoryOHLCV(ticker).catch(() => [] as OHLCVBar[]),
    fetchTickerNews(ticker),
    provider.getFundamentals(ticker).catch(() => null),
    provider.getFinancials(ticker).catch(() => null),
    detectMarketRegime().catch((): MarketRegime => ({
      regime: "SIDEWAYS", confidence: 20, trend_direction: "flat",
      trend_strength: "weak", volatility_state: "normal",
      evidence: ["Regime detection unavailable"],
    })),
    fetchNiftyCloses().catch(() => [] as number[]),
  ]);

  const fund = rawFund ? normalizeYahooFundamentals(rawFund) : null;

  const scenario = provider.analyzeScenario(closes);

  // Compute indicators from OHLCV bars
  const indicators = bars.length >= 20 ? computeAllIndicators(bars) : null;

  // Compute relative strength
  let rsResult: RelativeStrengthResult;
  try {
    rsResult = await computeRelativeStrength(closes, niftyCloses);
  } catch {
    rsResult = {
      score: 50, classification: "NEUTRAL",
      relative1m: null, relative3m: null, relative6m: null, relative12m: null,
      trend: "stable",
    };
  }

  let sentimentResult: SentimentResult;
  try {
    sentimentResult = await scoreSentiment(tickerNews.slice(0, 20));
  } catch (err) {
    console.warn(`[scoring] Sentiment scoring failed for ${ticker}:`, (err as Error).message);
    sentimentResult = {
      headlines: [],
      aggregate: { label: "neutral", avgScore: 50, positive: 0, negative: 0, neutral: 0 },
    };
  }

  // Score technical using signal families if OHLCV data is available, else fall back
  let techResult: { factorScore: FactorScore; details: TechnicalDetails };
  if (indicators) {
    techResult = scoreTechnicalFromFamilies(indicators, regime);
  } else {
    techResult = {
      factorScore: scoreTechnicalFallback(closes, scenario),
      details: {
        trend_score: 50, momentum_score: 50, trend_strength_score: 50,
        volatility_score: 50, volume_score: 50, support_resistance_score: 50,
      },
    };
  }

  const fundamentalIntel = computeFundamentalIntelligence(fund, fin);

  const factors: FactorBreakdown = {
    technical: techResult.factorScore,
    fundamental: scoreFundamental(fundamentalIntel),
    valuation: scoreValuation(fund),
    sentiment: scoreSentimentFactor(sentimentResult),
    risk: scoreRisk(closes, fund),
  };

  const horizons = {} as Record<Horizon, HorizonResult>;
  let primaryDataQuality = 0;

  for (const hz of ["short", "medium", "long"] as Horizon[]) {
    const base = HORIZON_WEIGHTS[hz];
    const { weights, dataQuality } = redistributeWeights(factors, base);

    let combined = clamp(
      Object.entries(weights).reduce(
        (s, [k, w]) => s + factors[k as keyof FactorBreakdown].score * w, 0
      )
    );

    // Integrate relative strength
    combined = integrateRelativeStrength(combined, hz, rsResult);

    // Integrate MA crossover signals per horizon
    combined = integrateMASignals(combined, hz, indicators ?? undefined);

    const call: "Buy" | "Hold" | "Sell" =
      combined >= 65 ? "Buy" : combined <= 35 ? "Sell" : "Hold";

    let confidence = computeConfidence(combined, factors, dataQuality);
    const { adjustedConfidence } = applyRegimeContext(combined, confidence, regime, rsResult);
    confidence = adjustedConfidence;

    horizons[hz] = { horizon: hz, call, combined_score: combined, confidence, weights };
    if (hz === "medium") primaryDataQuality = dataQuality;
  }

  const agg = sentimentResult.aggregate;
  const newsTotal = agg.positive + agg.negative + agg.neutral;

  const medium = horizons.medium;
  const reasoning = buildReasoning(factors, medium, newsTotal, agg, primaryDataQuality, regime, rsResult, techResult.details, sentimentResult.headlines.slice(0, 5), indicators, horizons);

  const base: ScoringResult = {
    ticker: ticker.toUpperCase(),
    factors,
    horizons,
    data_quality: primaryDataQuality,
    reasoning,
    details: {
      p_up: scenario.p_up,
      p_nu: scenario.p_nu,
      p_dn: scenario.p_dn,
      scenario_score: scenario.score,
      sentiment_label: agg.label,
      news_count: newsTotal,
      positive: agg.positive,
      negative: agg.negative,
      neutral: agg.neutral,
    },
    sentiment_headlines: sentimentResult.headlines.slice(0, 10).map(h => ({
      title: h.title,
      sentiment: h.sentiment,
      score: h.score,
    })),
    technical_details: techResult.details,
    market_context: {
      regime: regime.regime,
      regime_confidence: regime.confidence,
      evidence: regime.evidence,
    },
    relative_strength: {
      score: rsResult.score,
      classification: rsResult.classification,
      relative_1m: rsResult.relative1m,
      relative_3m: rsResult.relative3m,
      relative_6m: rsResult.relative6m,
      relative_12m: rsResult.relative12m,
    },
    indicators: indicators ?? undefined,
    fundamental_details: fundamentalIntel,
  };

  base.entry_readiness = computeEntryReadiness(base);

  return base;
}

// Fallback technical scoring when OHLCV bars are unavailable (close-only data)
function scoreTechnicalFallback(closes: number[], scenario: Scenario): FactorScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (closes.length < 30) {
    return { score: 50, available: false, strengths: [], weaknesses: ["Insufficient price history"] };
  }

  const ltp = closes[closes.length - 1]!;
  const _emaCalc = (data: number[], period: number) => {
    const k = 2 / (period + 1);
    let e = data[0]!;
    for (const v of data) { e = v * k + e * (1 - k); }
    return e;
  };

  const ema20 = _emaCalc(closes, 20);
  const ema50 = _emaCalc(closes, 50);
  const ema200 = _emaCalc(closes, 200);

  let score = 0;
  const above20 = ltp > ema20;
  const above50 = ltp > ema50;
  const above200 = ltp > ema200;
  if (above20 && above50 && above200) { score += 25; strengths.push("Full EMA alignment"); }
  else if (above20 && above50) { score += 18; }
  else if (above200) { score += 12; }
  else if (!above20 && !above50 && !above200) { weaknesses.push("Below all EMAs"); }
  else { score += 8; }

  if (ema20 > ema50 && ema50 > ema200) { score += 15; }
  else if (ema20 < ema50 && ema50 < ema200) { weaknesses.push("Bearish EMA stack"); }
  else { score += 7; }

  // RSI
  if (closes.length >= 15) {
    let gains = 0, losses = 0;
    for (let i = 1; i <= 14; i++) {
      const d = closes[i]! - closes[i - 1]!;
      if (d > 0) gains += d; else losses -= d;
    }
    let ag = gains / 14, al = losses / 14;
    for (let i = 15; i < closes.length; i++) {
      const d = closes[i]! - closes[i - 1]!;
      ag = (ag * 13 + (d > 0 ? d : 0)) / 14;
      al = (al * 13 + (d < 0 ? -d : 0)) / 14;
    }
    const rsi = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    if (rsi >= 70) { score += 10; weaknesses.push(`RSI ${Math.round(rsi)} overbought`); }
    else if (rsi >= 50) { score += 20; strengths.push(`RSI ${Math.round(rsi)}`); }
    else if (rsi >= 40) { score += 12; }
    else if (rsi < 30) { score += 5; weaknesses.push(`RSI ${Math.round(rsi)} oversold`); }
    else { score += 8; }
  }

  // Momentum
  const ret1m = closes.length >= 22 ? ltp / closes[closes.length - 22]! - 1 : 0;
  if (ret1m > 0.05) { score += 15; strengths.push(`+${(ret1m * 100).toFixed(1)}% 1M momentum`); }
  else if (ret1m > 0) { score += 10; }
  else if (ret1m > -0.05) { score += 5; }
  else { weaknesses.push(`${(ret1m * 100).toFixed(1)}% 1M decline`); }

  // 52W position
  const tail = closes.slice(-252);
  const mn = Math.min(...tail);
  const mx = Math.max(...tail);
  const rangePos = mx > mn ? (ltp - mn) / (mx - mn) : 0.5;
  if (rangePos > 0.7) { score += 15; }
  else if (rangePos > 0.4) { score += 10; }
  else if (rangePos < 0.2) { score += 2; weaknesses.push("Near 52W low"); }
  else { score += 5; }

  // Volatility
  const recent = closes.slice(-22);
  const rets = recent.slice(1).map((v, i) => Math.log(v / recent[i]!));
  const variance = rets.reduce((s, r) => s + r * r, 0) / rets.length;
  const annVol = Math.sqrt(variance * 252) * 100;
  if (annVol < 20) { score += 10; }
  else if (annVol < 35) { score += 7; }
  else if (annVol > 50) { score += 2; weaknesses.push("High volatility"); }
  else { score += 4; }

  return { score: clamp(score), available: true, strengths, weaknesses };
}

function buildReasoning(
  factors: FactorBreakdown,
  medium: HorizonResult,
  newsTotal: number,
  agg: SentimentResult["aggregate"],
  dataQuality: number,
  regime: MarketRegime | null,
  rs: RelativeStrengthResult | null,
  td: TechnicalDetails,
  headlines: { title: string; sentiment: string; score: number }[],
  indicators: AllIndicators | null,
  horizons: Record<Horizon, HorizonResult>
): string {
  const parts: string[] = [];

  // Lead with a clear verdict connecting the call to the main driver
  const topFactor = (["technical", "fundamental", "valuation", "sentiment", "risk"] as const)
    .reduce((best, k) => factors[k].score > factors[best].score ? k : best, "technical" as const);
  const weakFactor = (["technical", "fundamental", "valuation", "sentiment", "risk"] as const)
    .reduce((worst, k) => factors[k].available && factors[k].score < factors[worst].score ? k : worst, "technical" as const);

  const callWord = medium.call === "Buy" ? "bullish" : medium.call === "Sell" ? "bearish" : "neutral";
  parts.push(`Overall ${callWord} at ${medium.combined_score}/100 — strongest on ${topFactor} (${factors[topFactor].score}) and weakest on ${weakFactor} (${factors[weakFactor].score}).`);

  // Connect technical trend to price action
  if (indicators) {
    const trendParts: string[] = [];
    if (td.trend_score >= 65) {
      trendParts.push("price trend is bullish");
      if (indicators.goldenCross) trendParts.push("with a golden cross active");
      else if (indicators.sma50 && indicators.sma200 && indicators.sma50 > indicators.sma200)
        trendParts.push("with 50 DMA above 200 DMA");
    } else if (td.trend_score <= 35) {
      trendParts.push("price trend is bearish");
      if (indicators.deathCross) trendParts.push("with a death cross active");
      else if (indicators.sma50 && indicators.sma200 && indicators.sma50 < indicators.sma200)
        trendParts.push("with 50 DMA below 200 DMA");
    }

    if (td.momentum_score >= 65 && trendParts.length) {
      trendParts.push("and momentum confirms the move");
      if (indicators.rsi14) trendParts.push(`(RSI ${indicators.rsi14.toFixed(0)})`);
    } else if (td.momentum_score <= 35 && trendParts.length) {
      trendParts.push("but momentum is fading");
      if (indicators.rsi14) trendParts.push(`(RSI ${indicators.rsi14.toFixed(0)})`);
    }

    if (trendParts.length) parts.push(trendParts.join(" ") + ".");
  }

  // Connect news sentiment to the overall picture
  if (newsTotal > 0) {
    const posRatio = newsTotal > 0 ? agg.positive / newsTotal : 0;
    const negRatio = newsTotal > 0 ? agg.negative / newsTotal : 0;

    let sentimentNarrative = "";
    if (agg.label === "positive" || posRatio > 0.5) {
      sentimentNarrative = `News flow supports the ${callWord} case — ${agg.positive} of ${newsTotal} headlines are positive`;
      if (headlines.length > 0) {
        const topPositive = headlines.find(h => h.sentiment === "positive");
        if (topPositive) sentimentNarrative += ` (\"${topPositive.title.slice(0, 60)}\")`;
      }
    } else if (agg.label === "negative" || negRatio > 0.5) {
      sentimentNarrative = `News flow is a headwind — ${agg.negative} of ${newsTotal} headlines are negative`;
      if (headlines.length > 0) {
        const topNeg = headlines.find(h => h.sentiment === "negative");
        if (topNeg) sentimentNarrative += ` (\"${topNeg.title.slice(0, 60)}\")`;
      }
      if (medium.call === "Buy") sentimentNarrative += ", which contrasts with the technical strength";
    } else {
      sentimentNarrative = `News sentiment is mixed (${agg.positive} positive, ${agg.negative} negative of ${newsTotal})`;
    }
    parts.push(sentimentNarrative + ".");
  }

  // Connect regime to the stock's position
  if (regime && regime.confidence > 30) {
    const regimeLabel = regime.regime.replace(/_/g, " ").toLowerCase();
    if (regime.regime === "STRONG_BULL" || regime.regime === "BULL") {
      if (medium.call === "Buy") parts.push(`The broader market is in a ${regimeLabel} phase, which adds tailwind to this buy signal.`);
      else parts.push(`Despite a ${regimeLabel} market, this stock's own signals remain ${callWord}.`);
    } else if (regime.regime === "STRONG_BEAR" || regime.regime === "BEAR") {
      if (medium.call === "Sell") parts.push(`The broader market is in a ${regimeLabel} phase, reinforcing the sell signal.`);
      else parts.push(`The broader market is in a ${regimeLabel} phase — this stock is holding up relatively despite the weak market.`);
    }
  }

  // Relative strength connection
  if (rs && rs.classification !== "NEUTRAL") {
    const label = rs.classification.replace(/_/g, " ").toLowerCase();
    if (rs.classification === "MARKET_LEADER" || rs.classification === "IMPROVING") {
      parts.push(`Relative strength is ${label} vs Nifty${rs.relative3m != null ? ` (${rs.relative3m > 0 ? "+" : ""}${rs.relative3m.toFixed(1)}% vs index over 3M)` : ""} — stock is beating the market.`);
    } else if (rs.classification === "LAGGARD" || rs.classification === "WEAKENING") {
      parts.push(`Relative strength is ${label} vs Nifty${rs.relative3m != null ? ` (${rs.relative3m > 0 ? "+" : ""}${rs.relative3m.toFixed(1)}% vs index over 3M)` : ""} — stock is lagging the market.`);
    }
  }

  // Horizon divergence
  const short = horizons.short;
  const long = horizons.long;
  if (short.call !== medium.call || medium.call !== long.call) {
    const horizon_summary = `Horizons diverge: short-term ${short.call} (${short.combined_score}), medium ${medium.call} (${medium.combined_score}), long ${long.call} (${long.combined_score})`;
    if (short.call === "Sell" && medium.call === "Buy") {
      parts.push(`${horizon_summary} — short-term weakness but medium-term fundamentals are solid.`);
    } else if (short.call === "Buy" && medium.call === "Sell") {
      parts.push(`${horizon_summary} — short-term bounce possible but the larger trend is against it.`);
    } else {
      parts.push(`${horizon_summary}.`);
    }
  }

  // Key strengths/concerns as supporting evidence
  const allStrengths = Object.values(factors).flatMap(f => f.strengths).slice(0, 3);
  const allWeaknesses = Object.values(factors).flatMap(f => f.weaknesses).slice(0, 3);
  if (allStrengths.length) parts.push(`Key strengths: ${allStrengths.join("; ")}.`);
  if (allWeaknesses.length) parts.push(`Key concerns: ${allWeaknesses.join("; ")}.`);

  if (dataQuality < 80) parts.push(`Note: data quality is ${dataQuality}% — some data sources unavailable, treat with extra caution.`);

  return parts.join(" ");
}
