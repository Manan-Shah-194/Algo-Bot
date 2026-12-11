import {
  fetchBhavcopy,
  fetchDeliveryData,
  fetchBulkDeals,
  fetchBlockDeals,
  fetchFIIDIIActivity,
  fetchAllNSEEquityList,
  isPureEquitySymbol,
  getLastTradingDate,
  getTargetDate,
  type NSEBhavEntry,
  type NSEDeliveryEntry,
  type NSEBulkDeal,
  type NSEBlockDeal,
} from "./nse-data";
import { cached } from "../cache";
import { getProvider } from "../data-providers";
import type { Candle } from "../data-providers/types";
import { computeAllIndicators, findSwingHighs, findSwingLows } from "../indicators";
import { detectPatternsFromCandles, type DetectedPattern } from "../patterns/pattern-detector";
import { detectMarketRegime, type MarketRegime } from "../regime";
import { fetchTickerNews } from "../news";
import { scoreSentiment, type SentimentResult } from "../sentiment";
import { getUniverse } from "../universe";
import { candleDateIST } from "./tracker";
import { computeSectorOutlooks, type SectorPrediction } from "./sectors";
import { isFnoEligible } from "../short-selling/fno";

export type ScanScope = "liquid" | "all_nse";

const SCAN_TTL = 15 * 60 * 1000;
const MIN_LIQUID_TURNOVER_RS = 20_000_000; // ₹2 Cr minimum daily turnover to filter illiquid microcaps
const MIN_STOCK_PRICE_RS = 2; // Allow liquid penny/smallcap stocks >= ₹2 (e.g. PCJEWELLER, SUZLON)

export interface NewsSentimentSummary {
  label: "positive" | "negative" | "neutral";
  avgScore: number;
  count: number;
  topHeadlines: { title: string; sentiment: "positive" | "negative" | "neutral"; score: number }[];
}

export interface TechnicalSnapshot {
  rsi14: number | null;
  atrPct: number | null;
  atrRupees: number | null;
  macdSignal: "bullish" | "bearish" | "neutral";
  bollingerSqueeze: boolean;
  isBreakout: boolean;
  isBreakdown: boolean;
  support: number | null;
  resistance: number | null;
  suggestedSlPrice: number;
  suggestedTargetPrice: number;
  suggestedSlPct: number;
  suggestedTargetPct: number;
  patterns: string[];
}

export interface StockSignal {
  symbol: string;
  close: number;
  prevClose: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  volume: number;

  // Computed signals
  closeStrength: number; // 0-100: 100 = closed at day high, 0 = closed at day low
  bodyPct: number;
  upperWickPct: number;
  lowerWickPct: number;
  deliveryPct: number | null;
  volumeSurge: number; // ratio vs stock's own 20-day average volume

  // Factors
  factors: {
    closing_pattern: { score: number; signal: string };
    delivery: { score: number; signal: string };
    volume: { score: number; signal: string };
    momentum: { score: number; signal: string };
    candle: { score: number; signal: string };
    institutional: { score: number; signal: string };
    historical: { score: number; signal: string };
    technicals_patterns: { score: number; signal: string };
    news: { score: number; signal: string };
  };

  totalScore: number; // negative = bearish, positive = bullish
  direction: "bullish" | "bearish";
  confidence: number; // 0-100
  historyConfirmed: boolean;
  reasons: string[];
  bulkDeals: { client: string; type: "BUY" | "SELL"; qty: number; price: number }[];
  blockDeals: { client: string; type: "BUY" | "SELL"; qty: number; price: number }[];
  technicalSnapshot?: TechnicalSnapshot;
  newsSentiment?: NewsSentimentSummary;
}

export interface NextDayScanResult {
  scan_time: string;
  market_date: string;
  target_date: string;
  data_from_date: string;
  data_source: "nse" | "yahoo_fallback";
  fetch_error: string | null;
  total_scanned: number;
  bullish_picks: StockSignal[];
  bearish_picks: StockSignal[];
  fii_dii: { fii_net: number; dii_net: number } | null;
  market_breadth: { advances: number; declines: number; unchanged: number };
  market_regime: MarketRegime | null;
  top_sectors: SectorPrediction[];
  diagnostics: {
    eligible_instruments: number;
    daily_bullish_candidates: number;
    daily_bearish_candidates: number;
    historical_checked: number;
    historical_confirmed: number;
    news_checked: number;
    bullish_picks: number;
    bearish_picks: number;
    rejected: Record<string, number>;
  };
}

function computeCloseStrength(o: number, h: number, l: number, c: number): number {
  const range = h - l;
  if (range <= 0) return 50;
  return Math.round(((c - l) / range) * 100);
}

function computeCandleParts(o: number, h: number, l: number, c: number) {
  const range = h - l;
  if (range <= 0) return { bodyPct: 0, upperWickPct: 0, lowerWickPct: 0 };
  const bodyTop = Math.max(o, c);
  const bodyBot = Math.min(o, c);
  const body = bodyTop - bodyBot;
  const upperWick = h - bodyTop;
  const lowerWick = bodyBot - l;
  return {
    bodyPct: Math.round((body / range) * 100),
    upperWickPct: Math.round((upperWick / range) * 100),
    lowerWickPct: Math.round((lowerWick / range) * 100),
  };
}

function scoreClosingPattern(closeStrength: number, changePct: number): { score: number; signal: string } {
  let score = 0;
  let signal = "";
  const absMove = Math.abs(changePct);

  if (closeStrength >= 82 && changePct >= 0.8 && absMove <= 5.5) {
    score = 24 + Math.min(8, changePct * 2);
    signal = "Closed near day high on healthy gain — strong next-day continuation posture";
  } else if (closeStrength >= 72 && changePct >= 0.5 && absMove <= 6) {
    score = 18;
    signal = "Strong close in upper range";
  } else if (closeStrength >= 75 && changePct > 5.5) {
    score = 8;
    signal = `Closed near high after extended +${changePct.toFixed(1)}% spike (watch pullback)`;
  } else if (closeStrength <= 18 && changePct <= -0.8 && absMove <= 5.5) {
    score = -(24 + Math.min(8, absMove * 2));
    signal = "Closed near day low on controlled drop — strong bearish continuation posture";
  } else if (closeStrength <= 28 && changePct <= -0.5 && absMove <= 6) {
    score = -18;
    signal = "Weak close in lower range";
  } else if (closeStrength <= 25 && changePct < -5.5) {
    score = -8;
    signal = `Closed near low after sharp ${changePct.toFixed(1)}% sell-off (bounce risk)`;
  } else if (closeStrength >= 70 && changePct < -0.5) {
    score = 14;
    signal = "Recovery close — dipped but recovered to upper range (bullish reversal)";
  } else if (closeStrength <= 30 && changePct > 0.5) {
    score = -14;
    signal = "Fading close — gained but sold off to lower range (bearish reversal)";
  } else {
    signal = "Neutral closing pattern";
  }

  return { score: Math.max(-34, Math.min(34, Math.round(score))), signal };
}

function scoreDelivery(deliveryPct: number | null, changePct: number): { score: number; signal: string } {
  if (deliveryPct === null) return { score: 0, signal: "Delivery data not available" };

  let score = 0;
  let signal = "";

  if (deliveryPct >= 70 && changePct > 0) {
    score = 22;
    signal = `Very high delivery ${deliveryPct.toFixed(0)}% with price up — strong accumulation`;
  } else if (deliveryPct >= 55 && changePct > 0) {
    score = 14;
    signal = `High delivery ${deliveryPct.toFixed(0)}% with gains — buying conviction`;
  } else if (deliveryPct >= 70 && changePct < -1) {
    score = -18;
    signal = `Very high delivery ${deliveryPct.toFixed(0)}% with price down — institutional selling`;
  } else if (deliveryPct >= 55 && changePct < -1) {
    score = -12;
    signal = `High delivery ${deliveryPct.toFixed(0)}% with losses — selling pressure`;
  } else if (deliveryPct < 25) {
    score = changePct > 0 ? -5 : 5;
    signal = `Low delivery ${deliveryPct.toFixed(0)}% — speculative/trader-driven move`;
  } else {
    signal = `Normal delivery ${deliveryPct.toFixed(0)}%`;
  }

  return { score, signal };
}

/**
 * Score volume surge relative to the stock's OWN 20-day average volume (never market-wide median).
 * Positive score favors bullish, negative score favors bearish.
 */
export function scoreStockVolumeSurge(
  volumeRatio: number,
  changePct: number,
  direction: "bullish" | "bearish"
): { score: number; signal: string } {
  if (!Number.isFinite(volumeRatio) || volumeRatio <= 0) {
    return { score: 0, signal: "20D volume baseline unavailable" };
  }

  const sign = direction === "bullish" ? 1 : -1;
  const priceAligned =
    (direction === "bullish" && changePct >= 0) ||
    (direction === "bearish" && changePct <= 0);

  if (volumeRatio >= 2.5) {
    return {
      score: priceAligned ? 18 * sign : 6 * sign,
      signal: `Strong ${volumeRatio.toFixed(1)}x 20D volume surge`,
    };
  }
  if (volumeRatio >= 1.8) {
    return {
      score: priceAligned ? 12 * sign : 4 * sign,
      signal: `High volume ${volumeRatio.toFixed(1)}x 20D average`,
    };
  }
  if (volumeRatio >= 1.25) {
    return {
      score: priceAligned ? 6 * sign : 2 * sign,
      signal: `Above-average volume (${volumeRatio.toFixed(1)}x 20D avg)`,
    };
  }
  if (volumeRatio < 0.6) {
    return {
      score: -6 * sign,
      signal: `Weak volume (${volumeRatio.toFixed(1)}x 20D avg) — low participation`,
    };
  }
  return { score: 0, signal: `Normal volume (${volumeRatio.toFixed(1)}x 20D avg)` };
}

export function scoreMomentum(changePct: number): { score: number; signal: string } {
  let score = 0;
  let signal = "";

  if (changePct > 6.2) {
    score = -12;
    signal = `Overextended rally +${changePct.toFixed(1)}% today — next-day profit-booking risk`;
  } else if (changePct > 4.2) {
    score = 8;
    signal = `Strong rally +${changePct.toFixed(1)}% — moderate continuation edge`;
  } else if (changePct >= 1.2) {
    score = 16;
    signal = `Sweet-spot momentum +${changePct.toFixed(1)}% — controlled breakout room`;
  } else if (changePct >= 0.4) {
    score = 7;
    signal = `Steady positive +${changePct.toFixed(1)}%`;
  } else if (changePct < -6.2) {
    score = 12;
    signal = `Overextended sell-off ${changePct.toFixed(1)}% today — oversold bounce risk`;
  } else if (changePct < -4.2) {
    score = -8;
    signal = `Sharp decline ${changePct.toFixed(1)}% — moderate bearish continuation`;
  } else if (changePct <= -1.2) {
    score = -16;
    signal = `Sweet-spot breakdown ${changePct.toFixed(1)}% — controlled downside room`;
  } else if (changePct <= -0.4) {
    score = -7;
    signal = `Mild negative ${changePct.toFixed(1)}%`;
  } else {
    signal = `Flat day (${changePct.toFixed(1)}%)`;
  }

  return { score, signal };
}

function scoreCandlePattern(
  bodyPct: number,
  upperWickPct: number,
  lowerWickPct: number,
  changePct: number
): { score: number; signal: string } {
  if (bodyPct < 30 && lowerWickPct > 50 && upperWickPct < 15 && changePct <= 0) {
    return { score: 15, signal: "Hammer candle — bullish reversal signal" };
  }
  if (bodyPct < 30 && upperWickPct > 50 && lowerWickPct < 15 && changePct >= 0) {
    return { score: -14, signal: "Shooting star — bearish reversal signal" };
  }
  if (bodyPct > 80 && changePct > 1) {
    return { score: 14, signal: "Bullish marubozu — strong conviction buying" };
  }
  if (bodyPct > 80 && changePct < -1) {
    return { score: -14, signal: "Bearish marubozu — strong conviction selling" };
  }
  if (bodyPct < 10) {
    return { score: 0, signal: "Doji — indecision, potential reversal" };
  }
  return { score: 0, signal: "Normal candle shape" };
}

function scoreInstitutional(
  bulkDeals: { client: string; type: "BUY" | "SELL"; qty: number }[],
  blockDeals: { client: string; type: "BUY" | "SELL"; qty: number }[]
): { score: number; signal: string } {
  const allDeals = [...bulkDeals, ...blockDeals];
  if (allDeals.length === 0) return { score: 0, signal: "No bulk/block deals" };

  const buys = allDeals.filter(d => d.type === "BUY");
  const sells = allDeals.filter(d => d.type === "SELL");
  const buyQty = buys.reduce((s, d) => s + d.qty, 0);
  const sellQty = sells.reduce((s, d) => s + d.qty, 0);

  if (buys.length > 0 && sells.length === 0) {
    return {
      score: 18,
      signal: `Bulk/block BUY by ${buys[0].client}${buys.length > 1 ? ` +${buys.length - 1} more` : ""}`,
    };
  }
  if (sells.length > 0 && buys.length === 0) {
    return {
      score: -18,
      signal: `Bulk/block SELL by ${sells[0].client}${sells.length > 1 ? ` +${sells.length - 1} more` : ""}`,
    };
  }
  if (buyQty > sellQty * 1.5) {
    return { score: 10, signal: `Net institutional buying (${buys.length} buys vs ${sells.length} sells)` };
  }
  if (sellQty > buyQty * 1.5) {
    return { score: -10, signal: `Net institutional selling (${sells.length} sells vs ${buys.length} buys)` };
  }
  return { score: 0, signal: `Mixed institutional activity (${buys.length} buys, ${sells.length} sells)` };
}

/**
 * Pure confluence scorer for chart patterns + RSI/MACD/Bollinger/S&R indicators.
 * Positive values support bullish, negative values support bearish.
 */
export function scoreTechnicalConfluence(
  candles: Candle[],
  patterns: DetectedPattern[],
  direction: "bullish" | "bearish"
): { score: number; signal: string; snapshot: TechnicalSnapshot } {
  const ind = computeAllIndicators(candles);
  if (!ind) {
    const fallbackPrice = candles.at(-1)?.close ?? 0;
    const round2 = (n: number) => Math.round(n * 100) / 100;
    return {
      score: 0,
      signal: "Technical indicators unavailable",
      snapshot: {
        rsi14: null,
        atrPct: null,
        atrRupees: null,
        macdSignal: "neutral",
        bollingerSqueeze: false,
        isBreakout: false,
        isBreakdown: false,
        support: null,
        resistance: null,
        suggestedSlPrice: round2(fallbackPrice * (direction === "bullish" ? 0.98 : 1.02)),
        suggestedTargetPrice: round2(fallbackPrice * (direction === "bullish" ? 1.035 : 0.965)),
        suggestedSlPct: 2,
        suggestedTargetPct: 3.5,
        patterns: [],
      },
    };
  }

  let score = 0;
  const notes: string[] = [];

  // 1. RSI momentum & overextension guard
  if (ind.rsi14 != null) {
    if (direction === "bullish") {
      if (ind.rsi14 >= 52 && ind.rsi14 <= 72) {
        score += 8;
        notes.push(`RSI ${ind.rsi14.toFixed(0)} bullish momentum`);
      } else if (ind.rsi14 > 78) {
        score -= 8;
        notes.push(`RSI ${ind.rsi14.toFixed(0)} overbought caution`);
      } else if (ind.rsi14 < 38) {
        score -= 5;
      }
    } else {
      if (ind.rsi14 >= 28 && ind.rsi14 <= 46) {
        score -= 8;
        notes.push(`RSI ${ind.rsi14.toFixed(0)} bearish momentum`);
      } else if (ind.rsi14 < 22) {
        score += 8; // penalizes overextended short
        notes.push(`RSI ${ind.rsi14.toFixed(0)} oversold bounce risk`);
      } else if (ind.rsi14 > 65) {
        score += 5;
      }
    }
  }

  // 2. MACD histogram & crossover
  let macdSignal: "bullish" | "bearish" | "neutral" = "neutral";
  if (ind.macd) {
    if (ind.macd.crossover === "bullish") {
      macdSignal = "bullish";
      score += 10;
      notes.push("MACD bullish crossover");
    } else if (ind.macd.crossover === "bearish") {
      macdSignal = "bearish";
      score -= 10;
      notes.push("MACD bearish crossover");
    } else if (ind.macd.histogram > 0 && ind.macd.histogramRising) {
      macdSignal = "bullish";
      score += 5;
      notes.push("MACD histogram rising");
    } else if (ind.macd.histogram < 0 && !ind.macd.histogramRising) {
      macdSignal = "bearish";
      score -= 5;
      notes.push("MACD histogram falling");
    }
  }

  // 3. Bollinger squeeze & Support/Resistance breakouts
  const squeeze = ind.bollingerBands != null && ind.bollingerBands.width < 12;
  const isBreakout = Boolean(ind.supportResistance?.isBreakout);
  const isBreakdown = Boolean(ind.supportResistance?.isBreakdown);
  if (isBreakout) {
    score += 10;
    notes.push("Resistance breakout");
  }
  if (isBreakdown) {
    score -= 10;
    notes.push("Support breakdown");
  }
  if (squeeze) {
    notes.push("Bollinger squeeze");
  }

  // 4. Chart / Graph Patterns
  const activePatterns = patterns
    .filter(p => p.status === "formed" || p.status === "forming")
    .slice(0, 3);
  const patternLabels: string[] = [];
  for (const p of activePatterns) {
    const label = `${p.patternType} (${Math.round(p.confidence)}%)`;
    patternLabels.push(label);
    const pts = p.status === "formed" ? 10 : 6;
    if (p.direction === "bullish") score += pts;
    else score -= pts;
  }
  if (patternLabels.length > 0) {
    notes.push(`Chart: ${patternLabels.slice(0, 2).join(", ")}`);
  }

  const clampedScore = Math.max(-35, Math.min(35, Math.round(score)));
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const price = ind.price;
  const atrVal = ind.atr14 ?? price * 0.02;
  const atrPct = price > 0 ? Math.round((atrVal / price) * 1000) / 10 : null;

  // Chart-anchored Support & Resistance from swing highs/lows capped to realistic 1-day BTST ranges
  const highs = findSwingHighs(candles, 3, 6).map(h => h.price).filter(p => p > price * 1.003);
  const lows = findSwingLows(candles, 3, 6).map(l => l.price).filter(p => p < price * 0.997);
  const nearestRes = highs.length ? Math.min(...highs) : (ind.supportResistance?.nearestResistance ?? null);
  const nearestSup = lows.length ? Math.max(...lows) : (ind.supportResistance?.nearestSupport ?? null);

  let slPrice: number;
  let tgtPrice: number;
  if (direction === "bullish") {
    const rawSl = nearestSup != null && nearestSup >= price * 0.978
      ? nearestSup - atrVal * 0.15
      : price - atrVal * 0.85;
    // 1-day BTST SL: 1.0% to 2.4%
    slPrice = Math.min(price * 0.990, Math.max(price * 0.976, rawSl));
    const minRisk = Math.max(price - slPrice, price * 0.01);
    const rawTgt = nearestRes != null && nearestRes - price >= minRisk * 1.5 && nearestRes <= price * 1.048
      ? nearestRes
      : price + Math.max(minRisk * 1.8, atrVal * 1.35);
    // Realistic 1-day target: 1.8% to 4.8%
    tgtPrice = Math.min(price * 1.048, Math.max(price * 1.018, price + minRisk * 1.55, rawTgt));
  } else {
    const rawSl = nearestRes != null && nearestRes <= price * 1.022
      ? nearestRes + atrVal * 0.15
      : price + atrVal * 0.85;
    // 1-day bearish SL: 1.0% to 2.4%
    slPrice = Math.max(price * 1.010, Math.min(price * 1.024, rawSl));
    const minRisk = Math.max(slPrice - price, price * 0.01);
    const rawTgt = nearestSup != null && price - nearestSup >= minRisk * 1.5 && nearestSup >= price * 0.952
      ? nearestSup
      : price - Math.max(minRisk * 1.8, atrVal * 1.35);
    // Realistic 1-day bearish target: 1.8% to 4.8%
    tgtPrice = Math.max(price * 0.952, Math.min(price * 0.982, price - minRisk * 1.55, rawTgt));
  }

  const slPct = Math.round((Math.abs(price - slPrice) / price) * 1000) / 10;
  const tgtPct = Math.round((Math.abs(tgtPrice - price) / price) * 1000) / 10;

  return {
    score: clampedScore,
    signal: notes.length ? notes.join("; ") : "Neutral chart & indicator posture",
    snapshot: {
      rsi14: ind.rsi14 != null ? Math.round(ind.rsi14 * 10) / 10 : null,
      atrPct,
      atrRupees: round2(atrVal),
      macdSignal,
      bollingerSqueeze: squeeze,
      isBreakout,
      isBreakdown,
      support: nearestSup != null ? round2(nearestSup) : null,
      resistance: nearestRes != null ? round2(nearestRes) : null,
      suggestedSlPrice: round2(slPrice),
      suggestedTargetPrice: round2(tgtPrice),
      suggestedSlPct: slPct,
      suggestedTargetPct: tgtPct,
      patterns: patternLabels,
    },
  };
}

/**
 * Pure news sentiment confluence scorer.
 * Positive return score supports bullish; negative supports bearish.
 */
export function scoreNewsSentimentFactor(
  sentiment: SentimentResult | null,
  direction: "bullish" | "bearish"
): { score: number; signal: string; summary: NewsSentimentSummary } {
  if (!sentiment || sentiment.headlines.length === 0) {
    return {
      score: 0,
      signal: "No recent ticker news",
      summary: { label: "neutral", avgScore: 50, count: 0, topHeadlines: [] },
    };
  }

  const { label, avgScore, positive, negative } = sentiment.aggregate;
  const count = sentiment.headlines.length;
  const topHeadlines = sentiment.headlines.slice(0, 3).map(h => ({
    title: h.title,
    sentiment: h.sentiment,
    score: h.score,
  }));
  const summary: NewsSentimentSummary = { label, avgScore, count, topHeadlines };

  let score = 0;
  let signal = `News neutral (${count} articles, ${avgScore}/100)`;

  if (label === "positive" || avgScore >= 60) {
    score = avgScore >= 72 ? 16 : 10;
    signal = direction === "bullish"
      ? `Positive news catalyst (${positive}/${count} bullish headlines, ${avgScore}/100)`
      : `Conflicting positive news (${positive}/${count} bullish headlines, ${avgScore}/100)`;
  } else if (label === "negative" || avgScore <= 40) {
    score = avgScore <= 28 ? -16 : -10;
    signal = direction === "bearish"
      ? `Negative news catalyst (${negative}/${count} bearish headlines, ${avgScore}/100)`
      : `Conflicting negative news headwind (${negative}/${count} bearish headlines, ${avgScore}/100)`;
  }

  return { score, signal, summary };
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

async function enrichHistoricalAndTechnical(
  signal: StockSignal,
  dataDate: string
): Promise<{
  confirmed: boolean;
  rejection?: string;
  histScore: number;
  histSignal: string;
  volumeRatio: number;
  techScore: number;
  techSignal: string;
  snapshot?: TechnicalSnapshot;
}> {
  try {
    const candles = await cached(`next-day-ohlc:${dataDate}:${signal.symbol}`, SCAN_TTL, () =>
      getProvider().getOHLC(signal.symbol, "6mo")
    );
    if (candles.length < 60) {
      return {
        confirmed: false,
        rejection: "insufficient_history",
        histScore: -20,
        histSignal: "Insufficient historical data",
        volumeRatio: 1,
        techScore: 0,
        techSignal: "Unavailable",
      };
    }

    const closes = candles.map(c => c.close).filter(v => Number.isFinite(v) && v > 0);
    const volumes = candles.map(c => c.volume).filter(v => Number.isFinite(v) && v > 0);
    if (closes.length < 60 || volumes.length < 25) {
      return {
        confirmed: false,
        rejection: "missing_history_volume",
        histScore: -20,
        histSignal: "Historical volume/trend data unavailable",
        volumeRatio: 1,
        techScore: 0,
        techSignal: "Unavailable",
      };
    }

    const last = closes[closes.length - 1]!;
    const sma20 = average(closes.slice(-20));
    const sma50 = average(closes.slice(-50));
    const previous20Volumes = volumes.slice(-21, -1);
    const avg20Vol = Math.max(average(previous20Volumes), 1);
    const currentVolume = signal.volume > 0 ? signal.volume : volumes[volumes.length - 1]!;
    const volumeRatio = currentVolume / avg20Vol;

    const return5 = closes.length >= 6 ? ((last / closes[closes.length - 6]!) - 1) * 100 : 0;
    const return20 = closes.length >= 21 ? ((last / closes[closes.length - 21]!) - 1) * 100 : 0;
    const priceGap = Math.abs(last - signal.close) / Math.max(signal.close, 1);

    let histScore = 0;
    if (last > sma20 && sma20 > sma50) histScore += 16;
    else if (last > sma50) histScore += 8;
    else histScore -= 16;
    if (return20 > 4) histScore += 10;
    else if (return20 > 0) histScore += 5;
    else if (return20 < -4) histScore -= 10;
    if (return5 > 0) histScore += 6;
    else if (return5 < -4) histScore -= 6;

    const patterns = detectPatternsFromCandles(signal.symbol, candles);
    const tech = scoreTechnicalConfluence(candles, patterns, signal.direction);
    const rsi = tech.snapshot.rsi14;

    // Anti-exhaustion guards: never chase stocks already up/down >6.5% today, +14% 5D, or extreme RSI
    const bullNotOverextended =
      signal.changePct <= 6.5 &&
      return5 <= 14 &&
      (rsi == null || rsi <= 74);
    const bearNotOversold =
      signal.changePct >= -6.5 &&
      return5 >= -14 &&
      (rsi == null || rsi >= 26);

    const bullishConfirmed =
      bullNotOverextended &&
      last > sma50 &&
      sma20 >= sma50 * 0.995 &&
      return20 > -1 &&
      volumeRatio >= 0.9 &&
      priceGap < 0.15;
    const bearishStructural =
      last < sma50 &&
      sma20 <= sma50 * 1.01 &&
      return20 < 2 &&
      volumeRatio >= 0.9;
    const bearishFreshBreakdown =
      last < sma20 &&
      signal.changePct <= -1.2 &&
      return5 < 0 &&
      volumeRatio >= 1.05 &&
      (rsi == null || rsi <= 52);
    const bearishConfirmed =
      bearNotOversold &&
      (bearishStructural || bearishFreshBreakdown) &&
      priceGap < 0.15;
    const confirmed = signal.direction === "bullish" ? bullishConfirmed : bearishConfirmed;

    const rejection = confirmed
      ? undefined
      : signal.direction === "bullish"
        ? (!bullNotOverextended ? "overextended_spike_or_rsi" : "trend_or_momentum_not_confirmed")
        : (!bearNotOversold
            ? "oversold_or_crash_exhausted"
            : "bearish_trend_not_confirmed");

    return {
      confirmed,
      rejection,
      histScore,
      histSignal: `6M ${signal.direction} trend ${
        signal.direction === "bullish"
          ? (last > sma20 && sma20 > sma50 ? "aligned" : "mixed")
          : (last < sma20 && sma20 < sma50 ? "aligned" : bearishFreshBreakdown ? "20D breakdown" : "mixed")
      }${signal.direction === "bearish" ? (isFnoEligible(signal.symbol) ? " · F&O short-eligible" : " · Intraday/Exit warning (Cash)") : ""}; 5D ${return5 >= 0 ? "+" : ""}${return5.toFixed(1)}%, 20D ${return20 >= 0 ? "+" : ""}${return20.toFixed(1)}%, vol ${volumeRatio.toFixed(1)}x 20D avg`,
      volumeRatio,
      techScore: tech.score,
      techSignal: tech.signal,
      snapshot: tech.snapshot,
    };
  } catch {
    return {
      confirmed: false,
      rejection: "history_provider_error",
      histScore: -20,
      histSignal: "Historical confirmation unavailable",
      volumeRatio: 1,
      techScore: 0,
      techSignal: "Unavailable",
    };
  }
}

async function buildYahooBhavcopyFallback(
  dataDate: string,
  scope: ScanScope
): Promise<{
  entries: NSEBhavEntry[];
  latestDate: string | null;
}> {
  let symbols: string[] = [];
  if (scope === "all_nse") {
    const csvSymbols = await fetchAllNSEEquityList().catch(() => []);
    if (csvSymbols.length > 0) symbols = csvSymbols;
  }

  if (symbols.length === 0) {
    const lists = await Promise.all([
      getUniverse("nifty50").catch(() => []),
      getUniverse("nifty_next50").catch(() => []),
      getUniverse("midcap100").catch(() => []),
      getUniverse("smallcap100").catch(() => []),
      getUniverse("banknifty").catch(() => []),
      getUniverse("watchlist").catch(() => []),
      getUniverse("holdings").catch(() => []),
    ]);
    symbols = Array.from(new Set(lists.flat()));
  }

  const provider = getProvider();
  const entries: NSEBhavEntry[] = [];
  let latestDate: string | null = null;
  const batchSize = scope === "all_nse" ? 20 : 15;

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(async (symbol) => {
        const candles = await cached(`next-day-ohlc:${dataDate}:${symbol}`, SCAN_TTL, () =>
          provider.getOHLC(symbol, "6mo")
        );
        if (candles.length < 2) return null;
        const last = candles[candles.length - 1]!;
        const prev = candles[candles.length - 2]!;
        if (!Number.isFinite(last.close) || last.close <= 0 || !Number.isFinite(prev.close) || prev.close <= 0) {
          return null;
        }
        const change = last.close - prev.close;
        const changePct = (change / prev.close) * 100;
        const barDate = candleDateIST(last.time);
        return {
          barDate,
          entry: {
            symbol,
            series: "EQ",
            open: last.open,
            high: last.high,
            low: last.low,
            close: last.close,
            prevClose: prev.close,
            change,
            changePct,
            volume: last.volume,
            value: (last.volume * last.close) / 100_000,
            totalTrades: 0,
          } satisfies NSEBhavEntry,
        };
      })
    );

    for (const r of settled) {
      if (r.status === "fulfilled" && r.value) {
        entries.push(r.value.entry);
        if (!latestDate || r.value.barDate > latestDate) {
          latestDate = r.value.barDate;
        }
      }
    }
  }

  return { entries, latestDate };
}

export async function scanNextDayPicks(scope: ScanScope = "liquid"): Promise<NextDayScanResult> {
  const dataDate = getLastTradingDate();
  return cached<NextDayScanResult>(`next_day_scan:v9:${scope}:${dataDate}`, SCAN_TTL, async () => {
    let bhavData: NSEBhavEntry[] = [];
    let fetchError: string | null = null;
    let dataSource: "nse" | "yahoo_fallback" = "nse";
    let dataFromDate = dataDate;

    // Fetch Bhavcopy first so NSE session cookies are primed once and any block short-circuits cleanly.
    try {
      bhavData = await fetchBhavcopy();
    } catch (e: any) {
      fetchError = e?.message || "Failed to fetch NSE data";
      console.warn("[next-day-picks] NSE bhavcopy unavailable, switching to Yahoo Finance universe:", fetchError);
    }

    if (bhavData.length === 0) {
      const fb = await buildYahooBhavcopyFallback(dataDate, scope);
      bhavData = fb.entries;
      if (bhavData.length > 0) {
        dataSource = "yahoo_fallback";
        if (fb.latestDate) dataFromDate = fb.latestDate;
      }
    }

    // Keep pure company equities only (strip ETFs/Mutual Funds/Index Funds listed under EQ)
    const equityList = await fetchAllNSEEquityList().catch(() => [] as string[]);
    const equitySet = equityList.length > 500 ? new Set(equityList.map(s => s.toUpperCase())) : null;
    bhavData = bhavData.filter(b => isPureEquitySymbol(b.symbol) && (!equitySet || equitySet.has(b.symbol.toUpperCase())));

    const [deliveryData, bulkDeals, blockDeals, fiiDii, marketRegime] = await Promise.all([
      dataSource === "nse" ? fetchDeliveryData().catch(() => [] as NSEDeliveryEntry[]) : Promise.resolve([] as NSEDeliveryEntry[]),
      dataSource === "nse" ? fetchBulkDeals().catch(() => [] as NSEBulkDeal[]) : Promise.resolve([] as NSEBulkDeal[]),
      dataSource === "nse" ? fetchBlockDeals().catch(() => [] as NSEBlockDeal[]) : Promise.resolve([] as NSEBlockDeal[]),
      fetchFIIDIIActivity().catch(() => null),
      detectMarketRegime().catch(() => null),
    ]);

    const targetDate = getTargetDate();

    if (bhavData.length === 0) {
      return {
        scan_time: new Date().toISOString(),
        market_date: dataFromDate,
        target_date: targetDate,
        data_from_date: dataFromDate,
        data_source: dataSource,
        fetch_error: fetchError,
        total_scanned: 0,
        bullish_picks: [],
        bearish_picks: [],
        fii_dii: fiiDii ? { fii_net: fiiDii.fii_net, dii_net: fiiDii.dii_net } : null,
        market_breadth: { advances: 0, declines: 0, unchanged: 0 },
        market_regime: marketRegime,
        top_sectors: [],
        diagnostics: {
          eligible_instruments: 0,
          daily_bullish_candidates: 0,
          daily_bearish_candidates: 0,
          historical_checked: 0,
          historical_confirmed: 0,
          news_checked: 0,
          bullish_picks: 0,
          bearish_picks: 0,
          rejected: {},
        },
      };
    }

    const deliveryMap = new Map<string, number>();
    for (const d of deliveryData) deliveryMap.set(d.symbol, d.deliveryPct);

    const bulkMap = new Map<string, NSEBulkDeal[]>();
    for (const d of bulkDeals) {
      if (!bulkMap.has(d.symbol)) bulkMap.set(d.symbol, []);
      bulkMap.get(d.symbol)!.push(d);
    }
    const blockMap = new Map<string, NSEBlockDeal[]>();
    for (const d of blockDeals) {
      if (!blockMap.has(d.symbol)) blockMap.set(d.symbol, []);
      blockMap.get(d.symbol)!.push(d);
    }

    // Pass 1: Score daily NSE closing/delivery/candle/institutional structure (liquidity & price gated).
    const signals: StockSignal[] = [];
    for (const b of bhavData) {
      if (!b.symbol || b.close <= 0 || b.close < MIN_STOCK_PRICE_RS) continue;
      if (b.volume > 0 && b.volume * b.close < MIN_LIQUID_TURNOVER_RS) continue;

      const hasOHLC = b.open !== b.close || b.high !== b.close || b.low !== b.close;
      const closeStrength = computeCloseStrength(b.open, b.high, b.low, b.close);
      const { bodyPct, upperWickPct, lowerWickPct } = computeCandleParts(b.open, b.high, b.low, b.close);
      const deliveryPct = deliveryMap.get(b.symbol) ?? null;

      const bDeals = (bulkMap.get(b.symbol) || []).map(d => ({ client: d.clientName, type: d.tradeType, qty: d.quantity, price: d.price }));
      const blDeals = (blockMap.get(b.symbol) || []).map(d => ({ client: d.clientName, type: d.tradeType, qty: d.quantity, price: d.price }));

      const closing = hasOHLC ? scoreClosingPattern(closeStrength, b.changePct) : { score: 0, signal: "No intraday data" };
      const delivery = scoreDelivery(deliveryPct, b.changePct);
      const volume = { score: 0, signal: "20D volume check pending" };
      const momentum = scoreMomentum(b.changePct);
      const candle = hasOHLC ? scoreCandlePattern(bodyPct, upperWickPct, lowerWickPct, b.changePct) : { score: 0, signal: "No candle data" };
      const institutional = scoreInstitutional(bDeals, blDeals);

      const totalScore = closing.score + delivery.score + momentum.score + candle.score + institutional.score;
      const reasons = [closing, delivery, momentum, candle, institutional]
        .filter(f => Math.abs(f.score) >= 5)
        .map(f => f.signal);

      signals.push({
        symbol: b.symbol,
        close: b.close,
        prevClose: b.prevClose,
        changePct: b.changePct,
        open: b.open,
        high: b.high,
        low: b.low,
        volume: b.volume,
        closeStrength,
        bodyPct,
        upperWickPct,
        lowerWickPct,
        deliveryPct,
        volumeSurge: 1,
        factors: {
          closing_pattern: closing,
          delivery,
          volume,
          momentum,
          candle,
          institutional,
          historical: { score: 0, signal: "Historical confirmation pending" },
          technicals_patterns: { score: 0, signal: "Chart & indicators pending" },
          news: { score: 0, signal: "News check pending" },
        },
        totalScore,
        direction: totalScore >= 0 ? "bullish" : "bearish",
        confidence: Math.min(95, Math.max(10, Math.round(Math.abs(totalScore) * 1.1))),
        historyConfirmed: false,
        reasons,
        bulkDeals: bDeals,
        blockDeals: blDeals,
      });
    }

    // Pass 2: Historical + 20D Volume Surge + Graph Patterns + Technical Indicators on balanced bullish & bearish top candidates.
    const topBullCandidates = signals
      .filter(s => s.totalScore >= 16)
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 40);
    const topBearCandidates = signals
      .filter(s => s.totalScore <= -16)
      .sort((a, b) => {
        const aPri = Math.abs(a.totalScore) + (isFnoEligible(a.symbol) ? 10 : 0);
        const bPri = Math.abs(b.totalScore) + (isFnoEligible(b.symbol) ? 10 : 0);
        return bPri - aPri;
      })
      .slice(0, 40);
    const historyCandidates = [...topBullCandidates, ...topBearCandidates];

    const diagnostics = {
      eligible_instruments: bhavData.length,
      daily_bullish_candidates: historyCandidates.filter(signal => signal.totalScore >= 20).length,
      daily_bearish_candidates: historyCandidates.filter(signal => signal.totalScore <= -20).length,
      historical_checked: 0,
      historical_confirmed: 0,
      news_checked: 0,
      bullish_picks: 0,
      bearish_picks: 0,
      rejected: {} as Record<string, number>,
    };

    for (let i = 0; i < historyCandidates.length; i += 6) {
      const batch = historyCandidates.slice(i, i + 6);
      const checks = await Promise.all(batch.map(signal => enrichHistoricalAndTechnical(signal, dataFromDate)));
      batch.forEach((signal, index) => {
        const res = checks[index]!;
        diagnostics.historical_checked += 1;
        if (res.confirmed) diagnostics.historical_confirmed += 1;
        else if (res.rejection) diagnostics.rejected[res.rejection] = (diagnostics.rejected[res.rejection] || 0) + 1;

        const volFactor = scoreStockVolumeSurge(res.volumeRatio, signal.changePct, signal.direction);
        signal.volumeSurge = Math.round(res.volumeRatio * 100) / 100;
        signal.factors.volume = volFactor;
        signal.factors.historical = { score: res.histScore, signal: res.histSignal };
        signal.factors.technicals_patterns = { score: res.techScore, signal: res.techSignal };
        signal.technicalSnapshot = res.snapshot;
        signal.historyConfirmed = res.confirmed;

        // Regime nudge: reward signals aligned with the broader trend without disqualifying valid counter-trend sector moves
        let regimeBias = 0;
        if (marketRegime) {
          if ((marketRegime.regime === "STRONG_BULL" || marketRegime.regime === "BULL") && signal.totalScore >= 0) regimeBias = 4;
          else if ((marketRegime.regime === "STRONG_BEAR" || marketRegime.regime === "BEAR") && signal.totalScore < 0) regimeBias = -4;
        }

        signal.totalScore += volFactor.score + res.histScore + res.techScore + regimeBias;
        if (Math.abs(volFactor.score) >= 5) signal.reasons.push(volFactor.signal);
        if (Math.abs(res.histScore) >= 5) signal.reasons.push(res.histSignal);
        if (Math.abs(res.techScore) >= 5) signal.reasons.push(res.techSignal);
        signal.direction = signal.totalScore >= 0 ? "bullish" : "bearish";
        signal.confidence = Math.min(95, Math.max(10, Math.round(Math.abs(signal.totalScore) * 0.95)));
      });
    }

    // Pass 3: News & Sentiment confluence on top confirmed candidates (max 8 bullish + 8 bearish, 5s timeout each)
    const confirmedPool = historyCandidates.filter(s => s.historyConfirmed);
    const topBullForNews = confirmedPool.filter(s => s.totalScore > 0).sort((a, b) => b.totalScore - a.totalScore).slice(0, 8);
    const topBearForNews = confirmedPool.filter(s => s.totalScore < 0).sort((a, b) => a.totalScore - b.totalScore).slice(0, 8);
    const newsCandidates = [...topBullForNews, ...topBearForNews];

    const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
      Promise.race([promise, new Promise<T>(resolve => setTimeout(() => resolve(fallback), ms))]);

    for (let i = 0; i < newsCandidates.length; i += 4) {
      const batch = newsCandidates.slice(i, i + 4);
      const newsResults = await Promise.allSettled(
        batch.map(async (sig) => {
          const items = await withTimeout(fetchTickerNews(sig.symbol), 5000, []);
          if (!items.length) return null;
          return await withTimeout(scoreSentiment(items.slice(0, 10)), 6000, null);
        })
      );

      batch.forEach((sig, index) => {
        diagnostics.news_checked += 1;
        const settled = newsResults[index]!;
        const sentiment = settled.status === "fulfilled" ? settled.value : null;
        const newsFactor = scoreNewsSentimentFactor(sentiment, sig.direction);
        sig.factors.news = { score: newsFactor.score, signal: newsFactor.signal };
        sig.newsSentiment = newsFactor.summary;
        sig.totalScore += newsFactor.score;
        if (Math.abs(newsFactor.score) >= 5) sig.reasons.push(newsFactor.signal);
        sig.direction = sig.totalScore >= 0 ? "bullish" : "bearish";
        sig.confidence = Math.min(95, Math.max(10, Math.round(Math.abs(sig.totalScore) * 0.95)));
      });
    }

    // Final publication gate (adjust score floor when NSE delivery/deals are unavailable on fallback)
    const minScore = dataSource === "nse" ? 42 : 35;
    const bullish = signals
      .filter(s => s.historyConfirmed && s.totalScore >= minScore && s.reasons.length >= 3)
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 20);

    const bearish = signals
      .filter(s => s.historyConfirmed && s.totalScore <= -minScore && s.reasons.length >= 3)
      .sort((a, b) => {
        const aRank = a.totalScore - (isFnoEligible(a.symbol) ? 6 : 0);
        const bRank = b.totalScore - (isFnoEligible(b.symbol) ? 6 : 0);
        return aRank - bRank;
      })
      .slice(0, 20);
    diagnostics.bullish_picks = bullish.length;
    diagnostics.bearish_picks = bearish.length;

    const advances = bhavData.filter(b => b.changePct > 0).length;
    const declines = bhavData.filter(b => b.changePct < 0).length;
    const unchanged = bhavData.filter(b => b.changePct === 0).length;
    const topSectors = computeSectorOutlooks(signals);

    return {
      scan_time: new Date().toISOString(),
      market_date: dataFromDate,
      target_date: targetDate,
      data_from_date: dataFromDate,
      data_source: dataSource,
      fetch_error: dataSource === "yahoo_fallback" ? fetchError : null,
      total_scanned: bhavData.length,
      bullish_picks: bullish,
      bearish_picks: bearish,
      fii_dii: fiiDii ? { fii_net: fiiDii.fii_net, dii_net: fiiDii.dii_net } : null,
      market_breadth: { advances, declines, unchanged },
      market_regime: marketRegime,
      top_sectors: topSectors,
      diagnostics,
    };
  });
}
