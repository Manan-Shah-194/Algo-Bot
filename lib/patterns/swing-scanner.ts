import { getProvider } from "../data-providers";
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

export type SwingSetupCategory = "breakout" | "pullback" | "reversal" | "breakdown" | "watch";
export type SwingDirection = "long" | "short" | "watch";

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
  results: SwingScanResult[];
  failed: string[];
}

const SCAN_TTL = 10 * 60 * 1000;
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

function nearestLevels(bars: OHLCVBar[], price: number): { support: number | null; resistance: number | null } {
  const highs = findSwingHighs(bars, 3, 10);
  const lows = findSwingLows(bars, 3, 10);
  const tolerance = price * 0.015;
  const supports = lows.map(point => point.price).filter(level => level < price * 0.995);
  const resistances = highs.map(point => point.price).filter(level => level > price * 1.005);

  // Merge nearby swing levels so a cluster is treated as one trade level.
  const cluster = (levels: number[]): number | null => {
    if (!levels.length) return null;
    const grouped: number[][] = [];
    for (const level of levels) {
      const group = grouped.find(items => Math.abs(level - items[0]!) <= tolerance);
      if (group) group.push(level);
      else grouped.push([level]);
    }
    const closest = grouped.sort((a, b) => Math.abs(average(a)! - price) - Math.abs(average(b)! - price))[0];
    return closest ? round(average(closest)!) : null;
  };

  return { support: cluster(supports), resistance: cluster(resistances) };
}

function trendFromStructure(bars: OHLCVBar[]): { trend: SwingScanResult["trend"]; confidence: number } {
  const highs = findSwingHighs(bars, 3, 5);
  const lows = findSwingLows(bars, 3, 5);
  if (highs.length < 2 || lows.length < 2) return { trend: "sideways", confidence: 30 };

  const recentHighs = highs.slice(-3);
  const recentLows = lows.slice(-3);
  let higher = 0;
  let lower = 0;
  for (let i = 1; i < recentHighs.length; i++) recentHighs[i]!.price > recentHighs[i - 1]!.price ? higher++ : lower++;
  for (let i = 1; i < recentLows.length; i++) recentLows[i]!.price > recentLows[i - 1]!.price ? higher++ : lower++;

  if (higher >= 3) return { trend: "uptrend", confidence: Math.min(90, 50 + higher * 12) };
  if (lower >= 3) return { trend: "downtrend", confidence: Math.min(90, 50 + lower * 12) };
  if (higher > lower) return { trend: "uptrend", confidence: 45 };
  if (lower > higher) return { trend: "downtrend", confidence: 45 };
  return { trend: "sideways", confidence: 50 };
}

function scanBars(ticker: string, bars: OHLCVBar[]): SwingScanResult | null {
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
  const previous20Low = Math.min(...bars.slice(-21, -1).map(bar => bar.low));
  const previousClose = bars.at(-2)!.close;
  const bullishCandle = bars.at(-1)!.close > bars.at(-1)!.open && bars.at(-1)!.close > previousClose;
  const bearishCandle = bars.at(-1)!.close < bars.at(-1)!.open && bars.at(-1)!.close < previousClose;
  const breakout = price > previous20High && previousClose <= previous20High * 1.005;
  const breakdown = price < previous20Low && previousClose >= previous20Low * 0.995;
  const nearSupport = levels.support != null && ((price - levels.support) / price) <= 0.035;
  const nearResistance = levels.resistance != null && ((levels.resistance - price) / price) <= 0.035;
  const pullback = trend === "uptrend" && (nearSupport || (sma20 != null && Math.abs(price - sma20) / price <= 0.03)) && price >= (sma50 ?? 0);
  const shortPullback = trend === "downtrend" && (nearResistance || (sma20 != null && Math.abs(price - sma20) / price <= 0.03)) && (sma50 == null || price <= sma50);
  const bullishReversal = nearSupport && bullishCandle && (rsi14 == null || rsi14 < 55);
  const bearishReversal = nearResistance && bearishCandle && (rsi14 == null || rsi14 > 45);
  const volumeConfirmed = volumeRatio != null && volumeRatio >= 1.2;
  const trendAlignedLong = trend === "uptrend" && (sma20 == null || price > sma20) && (slope50 == null || slope50 >= -0.2);
  const trendAlignedShort = trend === "downtrend" && (sma20 == null || price < sma20) && (slope50 == null || slope50 <= 0.2);
  const momentumLong = (rsi14 == null || (rsi14 >= 45 && rsi14 <= 72)) && (macdValue == null || macdValue.histogram >= 0);
  const momentumShort = (rsi14 == null || (rsi14 >= 28 && rsi14 <= 55)) && (macdValue == null || macdValue.histogram <= 0);
  const squeeze = bands != null && bands.width < 12;

  let category: SwingSetupCategory = "watch";
  let direction: SwingDirection = "watch";
  const confirmations: string[] = [];
  const warnings: string[] = [];
  const reasons: string[] = [];
  let score = 25;

  if (breakout && trendAlignedLong) {
    category = "breakout";
    direction = "long";
    score += 28;
    reasons.push("Price closed above the previous 20-day high");
    if (volumeConfirmed) { score += 18; confirmations.push(`Volume is ${volumeRatio!.toFixed(1)}x the 20-day average`); }
    else warnings.push("Breakout volume is not yet convincing");
    if (bullishCandle) { score += 8; confirmations.push("Breakout candle closed bullish"); }
  } else if (breakdown && trendAlignedShort) {
    category = "breakdown";
    direction = "short";
    score += 28;
    reasons.push("Price closed below the previous 20-day low");
    if (volumeConfirmed) { score += 18; confirmations.push(`Volume is ${volumeRatio!.toFixed(1)}x the 20-day average`); }
    else warnings.push("Breakdown volume is not yet convincing");
    if (bearishCandle) { score += 8; confirmations.push("Breakdown candle closed bearish"); }
  } else if (pullback && trendAlignedLong) {
    category = "pullback";
    direction = "long";
    score += 25;
    reasons.push("Uptrend is pulling back into a support or moving-average zone");
    if (bullishCandle) { score += 12; confirmations.push("Buyers are showing up on the latest candle"); }
    else warnings.push("Wait for a bullish confirmation candle");
    if (slope20 != null && slope20 > 0) { score += 8; confirmations.push("20-day average is rising"); }
  } else if (shortPullback && trendAlignedShort) {
    category = "pullback";
    direction = "short";
    score += 25;
    reasons.push("Downtrend is retracing into a resistance or moving-average zone");
    if (bearishCandle) { score += 12; confirmations.push("Sellers are showing up on the latest candle"); }
    else warnings.push("Wait for a bearish confirmation candle");
    if (slope20 != null && slope20 < 0) { score += 8; confirmations.push("20-day average is falling"); }
  } else if (bullishReversal) {
    category = "reversal";
    direction = "long";
    score += 27;
    reasons.push("Price is testing support with a bullish reversal candle");
    if (rsi14 != null && rsi14 < 40) { score += 10; confirmations.push(`RSI is recovering from an oversold area (${rsi14.toFixed(0)})`); }
    else warnings.push("RSI is not deeply oversold; confirmation matters");
  } else if (bearishReversal) {
    category = "reversal";
    direction = "short";
    score += 27;
    reasons.push("Price is testing resistance with a bearish rejection candle");
    if (rsi14 != null && rsi14 > 60) { score += 10; confirmations.push(`RSI is rolling over from an elevated area (${rsi14.toFixed(0)})`); }
    else warnings.push("RSI is not deeply overbought; confirmation matters");
  } else if (squeeze) {
    category = "watch";
    direction = trend === "downtrend" ? "short" : "long";
    score += 15;
    reasons.push("Volatility is compressed; a directional move may be developing");
    warnings.push("Wait for a confirmed breakout with volume");
  } else {
    reasons.push("No complete swing trigger yet; keep this stock on watch only if the structure improves");
  }

  const isLong = direction === "long";
  const isShort = direction === "short";
  const fallbackRisk = atrValue ?? price * 0.02;
  const support = levels.support;
  const resistance = levels.resistance;
  const entry = price;
  let stop = isLong ? (support != null && support < entry ? support - fallbackRisk * 0.15 : entry - fallbackRisk) : isShort ? (resistance != null && resistance > entry ? resistance + fallbackRisk * 0.15 : entry + fallbackRisk) : entry - fallbackRisk;
  let target = isLong ? (resistance != null && resistance > entry ? resistance : entry + fallbackRisk * 2) : isShort ? (support != null && support < entry ? support : entry - fallbackRisk * 2) : entry + fallbackRisk * 2;
  stop = Math.max(0.01, stop);
  if (isLong && target <= entry) target = entry + fallbackRisk * 2;
  if (isShort && target >= entry) target = Math.max(0.01, entry - fallbackRisk * 2);
  const risk = Math.abs(entry - stop);
  const reward = Math.abs(target - entry);
  const riskReward = risk > 0 ? round(reward / risk, 1) : 0;
  if ((isLong || isShort) && riskReward >= 2) { score += 10; confirmations.push(`Projected reward-to-risk is ${riskReward}:1`); }
  else if (isLong || isShort) { score -= 10; warnings.push(`Projected reward-to-risk is only ${riskReward}:1`); }
  if (atrPercent != null && (atrPercent < 1 || atrPercent > 8)) warnings.push(atrPercent < 1 ? "Low volatility may limit the swing" : "High volatility needs smaller position sizing");
  if (sma200 != null && ((isLong && price < sma200) || (isShort && price > sma200))) warnings.push("Price is against the 200-day trend");
  if (!momentumLong && isLong) warnings.push("Momentum is mixed; avoid chasing without confirmation");
  if (!momentumShort && isShort) warnings.push("Momentum is mixed; avoid chasing without confirmation");

  score = clamp(score, 0, 100);
  const status: SwingScanResult["status"] = score >= 70 && confirmations.length >= 2 ? "confirmed" : score >= 50 ? "forming" : "not_ready";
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

async function scanTicker(ticker: string): Promise<SwingScanResult | null> {
  return cached(`swing-scan:${ticker}`, SCAN_TTL, async () => {
    const provider = getProvider();
    const bars = await provider.getHistoryOHLCV(ticker, "1y");
    return scanBars(ticker, bars);
  });
}

export async function scanSwingTicker(ticker: string): Promise<SwingScanResult | null> {
  const normalized = ticker.trim().toUpperCase();
  if (!normalized) return null;
  return scanTicker(normalized);
}

export async function scanSwingUniverse(
  universe: UniverseSource = "all_nse",
  offset = 0,
  limit = 50,
): Promise<SwingScanPage> {
  const tickers = await getUniverse(universe);
  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = clamp(Math.floor(limit), 1, 100);
  const pageTickers = tickers.slice(safeOffset, safeOffset + safeLimit);
  const results: SwingScanResult[] = [];
  const failed: string[] = [];

  for (let index = 0; index < pageTickers.length; index += CONCURRENCY) {
    const batch = pageTickers.slice(index, index + CONCURRENCY);
    const settled = await Promise.allSettled(batch.map(scanTicker));
    settled.forEach((result, batchIndex) => {
      const ticker = batch[batchIndex]!;
      if (result.status === "fulfilled" && result.value) results.push(result.value);
      else failed.push(ticker);
    });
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
    results,
    failed,
  };
}
