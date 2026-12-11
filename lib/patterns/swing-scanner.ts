import { getProvider } from "../data-providers";
import type { Candle } from "../data-providers/types";
import { cached } from "../cache";
import { getUniverse, type UniverseSource } from "../universe";
import {
  bollingerBands,
  findSwingHighs,
  findSwingLows,
  macd,
  maSlope,
  rsi,
  sma,
  type OHLCVBar,
} from "../indicators";
import { detectPatternsFromCandles, type DetectedPattern } from "./pattern-detector";
import { detectMarketRegime, type MarketRegime } from "../regime";
import { fetchTickerNews } from "../news";
import { scoreSentiment, type SentimentResult } from "../sentiment";

export type SwingSetupCategory = "breakout" | "pullback" | "reversal" | "watch";
export type SwingDirection = "long" | "watch";

export interface SwingNewsContext {
  label: "positive" | "negative" | "neutral";
  avgScore: number;
  count: number;
  topHeadline: string | null;
}

export interface SwingScanResult {
  ticker: string;
  current_price: number;
  setup_score: number;
  category: SwingSetupCategory;
  direction: SwingDirection;
  status: "confirmed" | "forming" | "not_ready";
  trend: "uptrend" | "downtrend" | "sideways";
  trend_confidence: number;
  entry_low: number;
  entry_high: number;
  stop_loss: number;
  target: number;
  risk_reward: number;
  support: number | null;
  resistance: number | null;
  confirmations: string[];
  warnings: string[];
  reasons: string[];
  patterns: string[];
  news_sentiment: SwingNewsContext | null;
  market_regime: string | null;
  indicators: {
    sma20: number | null;
    sma50: number | null;
    sma200: number | null;
    rsi14: number | null;
    volume_ratio: number | null;
    atr_percent: number | null;
  };
}

export interface SwingScanPage {
  universe: UniverseSource;
  offset: number;
  limit: number;
  total: number;
  scanned: number;
  next_offset: number | null;
  market_regime: MarketRegime | null;
  results: SwingScanResult[];
  failed: string[];
}

const SCAN_TTL = 10 * 60 * 1000;
const SCAN_CACHE_VERSION = "v4";
const CONCURRENCY = 8;

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function atr(bars: OHLCVBar[], period = 14): number | null {
  if (bars.length < period + 1) return null;
  const ranges = bars.slice(-period).map((bar, index) => {
    const previous = bars[bars.length - period + index - 1]?.close ?? bar.close;
    return Math.max(bar.high - bar.low, Math.abs(bar.high - previous), Math.abs(bar.low - previous));
  });
  return average(ranges);
}

function nearestLevels(
  bars: OHLCVBar[],
  price: number
): { support: number | null; resistance: number | null; nextResistance: number | null } {
  const highs = findSwingHighs(bars, 3, 10);
  const lows = findSwingLows(bars, 3, 10);
  const tolerance = price * 0.015;
  const supports = lows.map(point => point.price).filter(level => level < price * 0.995);
  const resistances = highs.map(point => point.price).filter(level => level > price * 1.005);

  const clusterAll = (levels: number[]): number[] => {
    if (!levels.length) return [];
    const grouped: number[][] = [];
    for (const level of levels) {
      const group = grouped.find(items => Math.abs(level - items[0]!) <= tolerance);
      if (group) group.push(level);
      else grouped.push([level]);
    }
    return grouped
      .map(items => round(average(items)!))
      .sort((a, b) => Math.abs(a - price) - Math.abs(b - price));
  };

  const supportClusters = clusterAll(supports);
  const resistanceClusters = clusterAll(resistances);
  const higherResistances = resistanceClusters.filter(r => r > price * 1.03);

  return {
    support: supportClusters[0] ?? null,
    resistance: resistanceClusters[0] ?? null,
    nextResistance: higherResistances[0] ?? null,
  };
}

function trendFromStructure(bars: OHLCVBar[]): { trend: SwingScanResult["trend"]; confidence: number } {
  const highs = findSwingHighs(bars, 3, 5);
  const lows = findSwingLows(bars, 3, 5);
  if (highs.length < 2 || lows.length < 2) return { trend: "sideways", confidence: 30 };

  const recentHighs = highs.slice(-3);
  const recentLows = lows.slice(-3);
  let higher = 0;
  let lower = 0;
  // Require >0.4% separation so flat horizontal boxes with micro-noise don't false-trigger downtrend/uptrend.
  const tol = 0.004;
  for (let i = 1; i < recentHighs.length; i++) {
    const prev = recentHighs[i - 1]!.price;
    const curr = recentHighs[i]!.price;
    if (curr > prev * (1 + tol)) higher++;
    else if (curr < prev * (1 - tol)) lower++;
  }
  for (let i = 1; i < recentLows.length; i++) {
    const prev = recentLows[i - 1]!.price;
    const curr = recentLows[i]!.price;
    if (curr > prev * (1 + tol)) higher++;
    else if (curr < prev * (1 - tol)) lower++;
  }

  if (higher >= 3) return { trend: "uptrend", confidence: Math.min(90, 50 + higher * 12) };
  if (lower >= 3) return { trend: "downtrend", confidence: Math.min(90, 50 + lower * 12) };
  if (higher - lower >= 2) return { trend: "uptrend", confidence: 48 };
  if (lower - higher >= 2) return { trend: "downtrend", confidence: 48 };
  return { trend: "sideways", confidence: 50 };
}

/**
 * Pure swing setup scorer combining price structure, indicators, chart patterns,
 * NIFTY market regime, and ticker news sentiment.
 */
export function analyzeSwingBars(
  ticker: string,
  bars: OHLCVBar[],
  options?: {
    patterns?: DetectedPattern[];
    regime?: MarketRegime | null;
    sentiment?: SentimentResult | null;
  }
): SwingScanResult | null {
  if (bars.length < 60) return null;
  const price = bars.at(-1)!.close;
  if (!Number.isFinite(price) || price <= 0) return null;

  const closes = bars.map(bar => bar.close);
  const volumes = bars.map(bar => bar.volume).filter(volume => Number.isFinite(volume) && volume > 0);
  const { trend, confidence } = trendFromStructure(bars);
  const levels = nearestLevels(bars, price);
  const sma20 = sma(closes, 20);
  const sma50 = sma(closes, 50);
  const sma200 = sma(closes, 200);
  const slope20 = maSlope(closes, 20, 5);
  const slope50 = maSlope(closes, 50, 5);
  const rsi14 = rsi(closes, 14);
  const macdValue = macd(closes);
  const bands = bollingerBands(closes, 20, 2);
  const averageVolume = average(volumes.slice(-21, -1));
  const currentVolume = bars.at(-1)!.volume;
  const volumeRatio = averageVolume && currentVolume > 0 ? currentVolume / averageVolume : null;
  const atrValue = atr(bars);
  const atrPercent = atrValue ? (atrValue / price) * 100 : null;
  const previous20High = Math.max(...bars.slice(-21, -1).map(bar => bar.high));
  const previousClose = bars.at(-2)!.close;
  const bullishCandle = bars.at(-1)!.close > bars.at(-1)!.open && bars.at(-1)!.close > previousClose;
  const breakout = price > previous20High && previousClose <= previous20High * 1.015;
  const nearSupport = levels.support != null && ((price - levels.support) / price) <= 0.035;
  const pullback = trend === "uptrend" && (nearSupport || (sma20 != null && Math.abs(price - sma20) / price <= 0.03)) && price >= (sma50 ?? 0);
  const bullishReversal = nearSupport && bullishCandle && (rsi14 == null || rsi14 < 55);
  const volumeConfirmed = volumeRatio != null && volumeRatio >= 1.2;
  const longStructure = trend === "uptrend"
    && (sma50 == null || price > sma50)
    && (sma200 == null || price > sma200)
    && (slope50 == null || slope50 > 0);
  // Real swing breakouts frequently launch out of a sideways consolidation base before 3 higher swings register.
  const breakoutBaseAligned = (trend === "uptrend" || trend === "sideways")
    && (sma50 == null || price > sma50)
    && (sma200 == null || price > sma200 * 0.98)
    && (sma20 == null || price > sma20)
    && (slope20 == null || slope20 >= -0.5);
  const trendAlignedLong = longStructure && (sma20 == null || price > sma20) && (slope20 == null || slope20 > 0);
  const maxBreakoutRsi = volumeRatio != null && volumeRatio >= 1.8 ? 82 : 76;
  const momentumBreakoutLong = rsi14 != null && rsi14 >= 48 && rsi14 <= maxBreakoutRsi && (macdValue == null || macdValue.histogram >= 0);
  const momentumLong = rsi14 != null && rsi14 >= 45 && rsi14 <= 72 && (macdValue == null || macdValue.histogram >= 0);
  const pullbackVolume = volumeRatio != null && volumeRatio >= 0.8;
  const squeeze = bands != null && bands.width < 12;

  let category: SwingSetupCategory = "watch";
  let direction: SwingDirection = "watch";
  const confirmations: string[] = [];
  const warnings: string[] = [];
  const reasons: string[] = [];
  let score = 25;

  if (breakout && (trendAlignedLong || (breakoutBaseAligned && volumeConfirmed))) {
    category = "breakout";
    direction = "long";
    score += 28;
    reasons.push(
      trend === "sideways"
        ? "Price broke out of a consolidation base above the previous 20-day high"
        : "Price closed above the previous 20-day high"
    );
    if (volumeConfirmed) { score += 18; confirmations.push(`Volume is ${volumeRatio!.toFixed(1)}x the 20-day average`); }
    else warnings.push("Breakout volume is not yet convincing");
    if (bullishCandle) { score += 8; confirmations.push("Breakout candle closed bullish"); }
    if (trend === "sideways") confirmations.push("Emerging sideways-to-uptrend base breakout");
  } else if (pullback && longStructure) {
    category = "pullback";
    direction = "long";
    score += 25;
    reasons.push("Uptrend is pulling back into a support or moving-average zone");
    if (bullishCandle) { score += 12; confirmations.push("Buyers are showing up on the latest candle"); }
    else warnings.push("Wait for a bullish confirmation candle");
    if (slope20 != null && slope20 > 0) { score += 8; confirmations.push("20-day average is rising"); }
  } else if (bullishReversal) {
    category = "reversal";
    direction = "long";
    score += 27;
    reasons.push("Price is testing support with a bullish reversal candle");
    if (rsi14 != null && rsi14 < 40) { score += 10; confirmations.push(`RSI is recovering from an oversold area (${rsi14.toFixed(0)})`); }
    else warnings.push("RSI is not deeply oversold; confirmation matters");
  } else if (squeeze) {
    category = "watch";
    direction = "watch";
    score += 15;
    reasons.push("Volatility is compressed; wait for a bullish breakout before considering a long trade");
    warnings.push("Watch only — no directional trade is recommended yet");
  } else if (trend === "downtrend") {
    reasons.push("Stock is in a downtrend (lower highs / lower lows); avoid long swing entries until structure turns bullish");
    warnings.push("Structural bearish trend — not a long swing candidate");
  } else {
    reasons.push("No complete swing trigger yet; keep this stock on watch only if the structure improves");
  }

  const isLong = direction === "long";
  const fallbackRisk = atrValue ?? price * 0.025;
  const support = levels.support;
  const resistance = levels.resistance;
  const entry = price;
  const rawSupportStop = support != null && support < entry && (entry - support) <= fallbackRisk * 2.5
    ? support - fallbackRisk * 0.15
    : entry - fallbackRisk * 1.1;
  let stop = isLong ? rawSupportStop : entry - fallbackRisk;
  stop = Math.max(0.01, stop);
  const risk = Math.max(entry * 0.01, Math.abs(entry - stop));

  // Avoid choking fresh breakouts on an immediate minor pivot resistance just ~1% overhead.
  const candidateResistance =
    resistance != null && (resistance - entry) >= risk * 1.8
      ? resistance
      : levels.nextResistance != null && (levels.nextResistance - entry) >= risk * 1.8
        ? levels.nextResistance
        : null;
  let target = isLong ? (candidateResistance ?? entry + Math.max(risk * 2.2, fallbackRisk * 2.4)) : entry + fallbackRisk * 2;
  if (isLong && target <= entry) target = entry + risk * 2.2;
  const reward = Math.abs(target - entry);
  const riskReward = risk > 0 ? round(reward / risk, 1) : 0;
  if (isLong && riskReward >= 1.8) { score += 10; confirmations.push(`Projected reward-to-risk is ${riskReward}:1`); }
  else if (isLong) { score -= 10; warnings.push(`Projected reward-to-risk is only ${riskReward}:1`); }
  if (atrPercent != null && (atrPercent < 1 || atrPercent > 8)) warnings.push(atrPercent < 1 ? "Low volatility may limit the swing" : "High volatility needs smaller position sizing");
  if (sma200 != null && isLong && price < sma200) warnings.push("Price is against the 200-day trend");
  const activeMomentumLong = category === "breakout" ? momentumBreakoutLong : momentumLong;
  if (!activeMomentumLong && isLong) warnings.push("Momentum is mixed; avoid chasing without confirmation");

  // Chart pattern confluence
  const activePatterns = (options?.patterns ?? []).filter(p => p.status === "formed" || p.status === "forming").slice(0, 3);
  const patternLabels: string[] = [];
  for (const p of activePatterns) {
    patternLabels.push(`${p.patternType} (${Math.round(p.confidence)}%)`);
    if (p.direction === "bullish") {
      score += p.status === "formed" ? 6 : 3;
      confirmations.push(`Bullish pattern: ${p.patternType}`);
    } else if (p.direction === "bearish") {
      // Stale/tight bearish patterns shouldn't override an active high-volume breakout above 20D high
      if (category === "breakout" && volumeConfirmed && bullishCandle) {
        warnings.push(`Monitor prior ${p.patternType} resistance zone`);
      } else {
        score -= p.status === "formed" ? 8 : 4;
        warnings.push(`Bearish chart pattern: ${p.patternType}`);
      }
    }
  }

  // Market regime alignment
  const regime = options?.regime ?? null;
  if (regime) {
    if (regime.regime === "STRONG_BULL" || regime.regime === "BULL") {
      score += 4;
      confirmations.push(`NIFTY regime supportive (${regime.regime.replaceAll("_", " ")})`);
    } else if (regime.regime === "BEAR" || regime.regime === "STRONG_BEAR") {
      score -= 10;
      warnings.push(`NIFTY regime is ${regime.regime.replaceAll("_", " ")} — strict stop-loss required`);
    } else if (regime.regime === "HIGH_VOLATILITY") {
      score -= 5;
      warnings.push("Elevated NIFTY volatility — reduce position size");
    }
  }

  // News sentiment alignment
  let newsContext: SwingNewsContext | null = null;
  let strongNegativeNews = false;
  const sent = options?.sentiment ?? null;
  if (sent && sent.headlines.length > 0) {
    const { label, avgScore } = sent.aggregate;
    newsContext = {
      label,
      avgScore,
      count: sent.headlines.length,
      topHeadline: sent.headlines[0]?.title ?? null,
    };
    if (label === "positive" || avgScore >= 60) {
      score += avgScore >= 72 ? 8 : 5;
      confirmations.push(`Positive news sentiment (${avgScore}/100)`);
    } else if (label === "negative" || avgScore <= 40) {
      const penalty = avgScore <= 32 ? 14 : 8;
      score -= penalty;
      warnings.push(`Negative news headwind (${avgScore}/100)`);
      if (avgScore <= 32) strongNegativeNews = true;
    }
  }

  score = clamp(score, 0, 100);
  const setupConfirmation = isLong && !strongNegativeNews && (
    (category === "breakout" && (trendAlignedLong || breakoutBaseAligned) && volumeConfirmed && bullishCandle && momentumBreakoutLong) ||
    ((category === "pullback" || category === "reversal") && longStructure && pullbackVolume && bullishCandle && momentumLong)
  );
  const status: SwingScanResult["status"] = setupConfirmation && riskReward >= 1.8 && score >= 65 && confirmations.length >= 2
    ? "confirmed"
    : score >= 50 && direction === "long" ? "forming" : "not_ready";
  if (status === "not_ready") direction = "watch";
  const entryBand = Math.max(fallbackRisk * 0.2, entry * 0.005);

  return {
    ticker: ticker.toUpperCase(),
    current_price: round(price),
    setup_score: score,
    category,
    direction,
    status,
    trend,
    trend_confidence: confidence,
    entry_low: round(Math.max(0.01, entry - entryBand)),
    entry_high: round(entry + entryBand),
    stop_loss: round(stop),
    target: round(target),
    risk_reward: riskReward,
    support,
    resistance,
    confirmations,
    warnings,
    reasons,
    patterns: patternLabels,
    news_sentiment: newsContext,
    market_regime: regime?.regime ?? null,
    indicators: {
      sma20: sma20 == null ? null : round(sma20),
      sma50: sma50 == null ? null : round(sma50),
      sma200: sma200 == null ? null : round(sma200),
      rsi14: rsi14 == null ? null : round(rsi14, 1),
      volume_ratio: volumeRatio == null ? null : round(volumeRatio, 1),
      atr_percent: atrPercent == null ? null : round(atrPercent, 1),
    },
  };
}

async function fetchTickerSentimentSafe(ticker: string): Promise<SentimentResult | null> {
  try {
    const items = await Promise.race([
      fetchTickerNews(ticker),
      new Promise<[]>(resolve => setTimeout(() => resolve([]), 3500)),
    ]);
    if (!items.length) return null;
    return await Promise.race([
      scoreSentiment(items.slice(0, 8)),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 4000)),
    ]);
  } catch {
    return null;
  }
}

async function scanTickerInternal(
  ticker: string,
  regime: MarketRegime | null,
  withNews: boolean
): Promise<SwingScanResult | null> {
  return cached(`swing-scan:${SCAN_CACHE_VERSION}:${withNews ? "full" : "tech"}:${ticker}`, SCAN_TTL, async () => {
    const provider = getProvider();
    const candles: Candle[] = await provider.getOHLC(ticker, "1y");
    if (candles.length < 60) return null;
    const patterns = detectPatternsFromCandles(ticker, candles);
    const sentiment = withNews ? await fetchTickerSentimentSafe(ticker) : null;
    return analyzeSwingBars(ticker, candles, { patterns, regime, sentiment });
  });
}

export async function scanSwingTicker(ticker: string): Promise<SwingScanResult | null> {
  const normalized = ticker.trim().toUpperCase();
  if (!normalized) return null;
  const regime = await detectMarketRegime().catch(() => null);
  return scanTickerInternal(normalized, regime, true);
}

export async function scanSwingUniverse(
  universe: UniverseSource = "all_nse",
  offset = 0,
  limit = 50,
  signal?: AbortSignal,
): Promise<SwingScanPage> {
  const throwIfAborted = () => {
    if (signal?.aborted) throw new DOMException("Swing scan cancelled", "AbortError");
  };
  throwIfAborted();
  const [tickers, regime] = await Promise.all([
    getUniverse(universe),
    detectMarketRegime().catch(() => null),
  ]);
  throwIfAborted();
  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = clamp(Math.floor(limit), 1, 100);
  const pageTickers = tickers.slice(safeOffset, safeOffset + safeLimit);
  const results: SwingScanResult[] = [];
  const failed: string[] = [];

  for (let index = 0; index < pageTickers.length; index += CONCURRENCY) {
    throwIfAborted();
    const batch = pageTickers.slice(index, index + CONCURRENCY);
    const settled = await Promise.allSettled(batch.map(t => scanTickerInternal(t, regime, false)));
    settled.forEach((result, batchIndex) => {
      const ticker = batch[batchIndex]!;
      if (result.status === "fulfilled" && result.value) results.push(result.value);
      else failed.push(ticker);
    });
  }

  // Enrich top promising setups (score >= 55) in this batch with news sentiment
  const topCandidates = results
    .filter(r => r.setup_score >= 55 && r.direction === "long")
    .sort((a, b) => b.setup_score - a.setup_score)
    .slice(0, 6);

  if (topCandidates.length > 0) {
    throwIfAborted();
    await Promise.allSettled(
      topCandidates.map(async (item) => {
        const enriched = await scanTickerInternal(item.ticker, regime, true);
        if (enriched) {
          const idx = results.findIndex(r => r.ticker === item.ticker);
          if (idx >= 0) results[idx] = enriched;
        }
      })
    );
  }

  results.sort((a, b) => b.setup_score - a.setup_score || b.risk_reward - a.risk_reward);
  const nextOffset = safeOffset + pageTickers.length < tickers.length ? safeOffset + pageTickers.length : null;
  return {
    universe,
    offset: safeOffset,
    limit: safeLimit,
    total: tickers.length,
    scanned: pageTickers.length,
    next_offset: nextOffset,
    market_regime: regime,
    results,
    failed,
  };
}
