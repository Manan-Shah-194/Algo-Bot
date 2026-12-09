import { getUniverse, type UniverseSource } from "../universe";
import { getProvider } from "../data-providers";
import type { Candle } from "../data-providers/types";
import { computeAllIndicators, findSwingHighs, findSwingLows, type AllIndicators } from "../indicators";
import { detectPatternsFromCandles, type DetectedPattern } from "../patterns/pattern-detector";
import { detectMarketRegime, type MarketRegime } from "../regime";
import { fetchTickerNews } from "../news";
import { scoreSentiment, type SentimentResult } from "../sentiment";
import { cached } from "../cache";
import { isFnoEligible, NSE_FNO_STOCKS } from "./fno";

/* ── Types ──────────────────────────────────────────────────────────────── */

export interface ShortSignal {
  signal: string;
  type: "bearish" | "neutral" | "warning";
  detail: string;
  weight: number;
}

export interface ShortCandidate {
  ticker: string;
  ltp: number;
  change_pct: number;
  short_score: number;
  urgency: "FLASH_SHORT" | "SHORT_CANDIDATE" | "WATCH_FOR_SHORT" | "NOT_RECOMMENDED";
  is_fno: boolean;
  setup_type: "breakdown" | "resistance_rejection" | "trend_continuation" | "overbought_reversal" | "watch";
  signals: ShortSignal[];
  warnings: string[];
  patterns: string[];
  news_sentiment: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    count: number;
    topHeadline: string | null;
  } | null;
  key_levels: {
    resistance: number | null;
    support: number | null;
    stop_loss: number | null;
    target: number | null;
  };
  risk_reward: number | null;
  volume_ratio: number | null;
  summary: string;
}

export interface ShortScanReport {
  candidates: ShortCandidate[];
  market_regime: MarketRegime | null;
  fno_only: boolean;
  total_scanned: number;
  scanned_at: string;
}

export interface ShortScanPage {
  universe: UniverseSource;
  offset: number;
  limit: number;
  total: number;
  scanned: number;
  next_offset: number | null;
  market_regime: MarketRegime | null;
  candidates: ShortCandidate[];
  failed: string[];
}

/* ── Helpers ─────────────────────────────────────────────────────────── */

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function urgencyFromScore(score: number): ShortCandidate["urgency"] {
  if (score >= 75) return "FLASH_SHORT";
  if (score >= 55) return "SHORT_CANDIDATE";
  if (score >= 40) return "WATCH_FOR_SHORT";
  return "NOT_RECOMMENDED";
}

/* ── Pure Short-Setup Scoring Engine ─────────────────────────────────── */

export function scoreShortSetup(
  ticker: string,
  bars: Candle[],
  options?: {
    patterns?: DetectedPattern[];
    regime?: MarketRegime | null;
    sentiment?: SentimentResult | null;
  }
): ShortCandidate | null {
  const ind: AllIndicators | null = computeAllIndicators(bars);
  if (!ind || bars.length < 30) return null;

  const last = bars[bars.length - 1]!;
  const prev = bars[bars.length - 2]!;
  const price = ind.price;
  if (!Number.isFinite(price) || price <= 0) return null;

  const changePct = prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0;
  const bearishCandle = last.close < last.open && last.close < prev.close;
  const candleRange = last.high - last.low;
  const upperWickPct = candleRange > 0 ? ((last.high - Math.max(last.open, last.close)) / candleRange) * 100 : 0;
  const isFno = isFnoEligible(ticker);

  const signals: ShortSignal[] = [];
  const warnings: string[] = [];
  let rawScore = 0;

  // 1. Overextension / Bear-Trap Guards (DO NOT reward already-crashed oversold stocks!)
  const isOverextendedDrop = changePct <= -5;
  const isOversoldRsi = ind.rsi14 != null && ind.rsi14 < 28;
  const belowLowerBB = ind.bollingerBands != null && price < ind.bollingerBands.lower * 0.985;

  if (isOverextendedDrop) {
    rawScore -= 12;
    const msg = `Already down ${changePct.toFixed(1)}% today — chasing risks oversold bounce`;
    warnings.push(msg);
    signals.push({ signal: "Overextended daily drop", type: "warning", detail: msg, weight: -12 });
  }
  if (isOversoldRsi) {
    rawScore -= 14;
    const msg = `RSI ${ind.rsi14!.toFixed(1)} is deeply oversold — high short-squeeze risk`;
    warnings.push(msg);
    signals.push({ signal: "Oversold bounce risk", type: "warning", detail: msg, weight: -14 });
  }
  if (belowLowerBB) {
    rawScore -= 6;
    const msg = "Price stretched below lower Bollinger Band — mean-reversion risk";
    warnings.push(msg);
    signals.push({ signal: "Below lower BB stretch", type: "warning", detail: msg, weight: -6 });
  }

  // 2. Bearish Trend Structure (aligned below key moving averages)
  let dmaBearCount = 0;
  if (ind.sma20 != null && price < ind.sma20) {
    dmaBearCount++;
    signals.push({ signal: "Below 20 DMA", type: "bearish", detail: `Price ₹${price.toFixed(2)} < 20DMA ₹${ind.sma20.toFixed(2)}`, weight: 8 });
    rawScore += 8;
  }
  if (ind.sma50 != null && price < ind.sma50) {
    dmaBearCount++;
    signals.push({ signal: "Below 50 DMA", type: "bearish", detail: `Price ₹${price.toFixed(2)} < 50DMA ₹${ind.sma50.toFixed(2)}`, weight: 10 });
    rawScore += 10;
  }
  if (ind.sma200 != null && price < ind.sma200) {
    dmaBearCount++;
    signals.push({ signal: "Below 200 DMA", type: "bearish", detail: `Price ₹${price.toFixed(2)} < 200DMA ₹${ind.sma200.toFixed(2)}`, weight: 10 });
    rawScore += 10;
  }
  if (ind.sma50Slope != null && ind.sma50Slope < -0.4) {
    signals.push({ signal: "50 DMA declining", type: "bearish", detail: `Slope ${ind.sma50Slope.toFixed(2)}%`, weight: 6 });
    rawScore += 6;
  }
  if (ind.deathCross) {
    signals.push({ signal: "Death cross", type: "bearish", detail: "50 DMA below 200 DMA", weight: 8 });
    rawScore += 8;
  }

  // 3. Actionable Short Entry Triggers (breakdown OR resistance rejection OR overbought reversal)
  let setupType: ShortCandidate["setup_type"] = dmaBearCount >= 2 ? "trend_continuation" : "watch";
  const volRatio = ind.volumeRatio;
  const volConfirm = volRatio != null && volRatio >= 1.3;

  // Trigger A: Fresh Breakdown below 20-day support on rising volume (controlled -0.5% to -4.5% drop)
  if (ind.supportResistance?.isBreakdown && changePct < -0.3 && !isOverextendedDrop) {
    const w = volConfirm ? 18 : 12;
    rawScore += w;
    setupType = "breakdown";
    signals.push({
      signal: "Support breakdown",
      type: "bearish",
      detail: `Broke 20-day support${volConfirm ? ` on ${volRatio!.toFixed(1)}x volume` : ""}`,
      weight: w,
    });
  }

  // Trigger B: Resistance Rejection / Failed Rally into 20DMA / 50DMA / Swing Resistance
  const swingHighs = findSwingHighs(bars, 3, 8).map(h => h.price).filter(p => p >= price * 0.99);
  const swingLows = findSwingLows(bars, 3, 8).map(l => l.price).filter(p => p < price * 0.995);
  const nearestResCandidates = [ind.sma20, ind.sma50, ...swingHighs].filter(
    (v): v is number => v != null && v >= price * 0.995 && v <= price * 1.035
  );
  const rejectedAtResistance =
    nearestResCandidates.length > 0 &&
    (bearishCandle || upperWickPct >= 40) &&
    dmaBearCount >= 1;

  if (rejectedAtResistance) {
    const resLevel = Math.min(...nearestResCandidates);
    rawScore += 15;
    if (setupType !== "breakdown") setupType = "resistance_rejection";
    signals.push({
      signal: "Resistance rejection",
      type: "bearish",
      detail: `Rejected near ₹${resLevel.toFixed(2)}${upperWickPct >= 40 ? " with upper wick" : ""}`,
      weight: 15,
    });
  }

  // Trigger C: RSI sweet spot (32–52 bearish trend) OR Overbought Reversal (RSI > 70 with bearish candle)
  if (ind.rsi14 != null) {
    if (ind.rsi14 > 70 && (bearishCandle || upperWickPct >= 40)) {
      rawScore += 12;
      if (setupType === "watch") setupType = "overbought_reversal";
      signals.push({ signal: "Overbought reversal", type: "bearish", detail: `RSI ${ind.rsi14.toFixed(1)} turning down`, weight: 12 });
    } else if (ind.rsi14 >= 32 && ind.rsi14 <= 50 && dmaBearCount >= 2) {
      rawScore += 8;
      signals.push({ signal: "Bearish RSI zone", type: "bearish", detail: `RSI ${ind.rsi14.toFixed(1)} (room to fall before oversold)`, weight: 8 });
    }
  }

  // 4. MACD Bearish Momentum
  if (ind.macd) {
    if (ind.macd.crossover === "bearish") {
      rawScore += 10;
      signals.push({ signal: "MACD bearish crossover", type: "bearish", detail: "MACD crossed below signal line", weight: 10 });
    } else if (ind.macd.histogram < 0 && !ind.macd.histogramRising) {
      rawScore += 7;
      signals.push({ signal: "MACD falling", type: "bearish", detail: `Histogram ${ind.macd.histogram.toFixed(2)} declining`, weight: 7 });
    }
  }

  // 5. Volume Confirmation (controlled drop with above-average volume)
  if (volRatio != null && changePct < -0.5 && !isOverextendedDrop) {
    if (volRatio >= 1.8) {
      rawScore += 10;
      signals.push({ signal: "Institutional selling volume", type: "bearish", detail: `${volRatio.toFixed(1)}x avg volume on down day`, weight: 10 });
    } else if (volRatio >= 1.3) {
      rawScore += 6;
      signals.push({ signal: "Above-avg selling volume", type: "bearish", detail: `${volRatio.toFixed(1)}x avg volume`, weight: 6 });
    }
  }

  // 6. Chart / Graph Patterns
  const activePatterns = (options?.patterns ?? []).filter(p => p.status === "formed" || p.status === "forming").slice(0, 3);
  const patternLabels: string[] = [];
  for (const p of activePatterns) {
    patternLabels.push(`${p.patternType} (${Math.round(p.confidence)}%)`);
    if (p.direction === "bearish") {
      const w = p.status === "formed" ? 12 : 7;
      rawScore += w;
      signals.push({ signal: `Bearish pattern: ${p.patternType}`, type: "bearish", detail: `${p.status} (${Math.round(p.confidence)}%)`, weight: w });
    } else if (p.direction === "bullish" && p.status === "formed") {
      rawScore -= 8;
      warnings.push(`Opposing bullish pattern: ${p.patternType}`);
    }
  }

  // 7. Market Regime Alignment
  const regime = options?.regime ?? null;
  if (regime) {
    if (regime.regime === "STRONG_BEAR" || regime.regime === "BEAR") {
      rawScore += 8;
      signals.push({ signal: "Bearish market regime", type: "bearish", detail: `NIFTY in ${regime.regime.replaceAll("_", " ")}`, weight: 8 });
    } else if (regime.regime === "STRONG_BULL") {
      rawScore -= 8;
      warnings.push("NIFTY in STRONG BULL regime — counter-trend shorts are risky");
    }
  }

  // 8. News Sentiment Catalyst
  let newsContext: ShortCandidate["news_sentiment"] = null;
  const sent = options?.sentiment ?? null;
  if (sent && sent.headlines.length > 0) {
    const { label, avgScore } = sent.aggregate;
    newsContext = {
      label,
      avgScore,
      count: sent.headlines.length,
      topHeadline: sent.headlines[0]?.title ?? null,
    };
    if (label === "negative" || avgScore <= 40) {
      const w = avgScore <= 30 ? 12 : 8;
      rawScore += w;
      signals.push({ signal: "Negative news catalyst", type: "bearish", detail: `${avgScore}/100 sentiment (${sent.headlines.length} articles)`, weight: w });
    } else if (label === "positive" || avgScore >= 65) {
      rawScore -= 14;
      const msg = `Positive news flow (${avgScore}/100) — short-squeeze risk`;
      warnings.push(msg);
      signals.push({ signal: "Positive news conflict", type: "warning", detail: msg, weight: -14 });
    }
  }

  // 9. Chart-Anchored Stop Loss, Target & Risk:Reward
  const atrVal = ind.atr14 ?? price * 0.02;
  const aboveResistance = [ind.sma20, ind.sma50, ...swingHighs]
    .filter((v): v is number => v != null && v > price * 1.003);
  const resistance = aboveResistance.length ? round2(Math.min(...aboveResistance)) : round2(price + atrVal * 1.2);
  const belowSupport = [...swingLows, ind.supportResistance?.nearestSupport, ind.supportResistance?.low50]
    .filter((v): v is number => v != null && v < price * 0.992);
  const support = belowSupport.length ? round2(Math.max(...belowSupport)) : null;

  const stopLoss = round2(Math.min(price * 1.05, Math.max(price * 1.008, resistance + atrVal * 0.25)));
  const risk = stopLoss - price;
  const rawTarget = support != null && price - support >= risk * 1.3 ? support : round2(price - Math.max(risk * 1.8, atrVal * 1.9));
  const target = round2(Math.max(0.01, rawTarget));
  const reward = price - target;
  const riskReward = risk > 0 && reward > 0 ? round2(reward / risk) : null;

  if (riskReward != null && riskReward < 1.3) {
    rawScore -= 10;
    warnings.push(`Poor Risk:Reward (1:${riskReward}) — target too close to support`);
  }

  if (!isFno) {
    warnings.push("Non-F&O cash stock: intraday MIS short only (cannot carry overnight)");
  }

  const shortScore = clamp(rawScore, 0, 100);
  const urgency = urgencyFromScore(shortScore);
  const bearishCount = signals.filter(s => s.type === "bearish").length;

  const summaryParts: string[] = [];
  if (setupType === "breakdown") summaryParts.push("Support breakdown");
  else if (setupType === "resistance_rejection") summaryParts.push("Resistance rejection");
  else if (setupType === "overbought_reversal") summaryParts.push("Overbought reversal");
  else summaryParts.push("Bearish trend structure");
  if (volRatio != null && volRatio >= 1.3) summaryParts.push(`${volRatio.toFixed(1)}x vol`);
  if (patternLabels.length) summaryParts.push(patternLabels[0]!);
  if (newsContext && newsContext.label === "negative") summaryParts.push("negative news");
  summaryParts.push(`${bearishCount} bearish signals${isFno ? " · F&O eligible" : " · Intraday only"}`);

  return {
    ticker: ticker.toUpperCase(),
    ltp: round2(price),
    change_pct: round2(changePct),
    short_score: shortScore,
    urgency,
    is_fno: isFno,
    setup_type: setupType,
    signals,
    warnings,
    patterns: patternLabels,
    news_sentiment: newsContext,
    key_levels: {
      resistance,
      support,
      stop_loss: stopLoss,
      target,
    },
    risk_reward: riskReward,
    volume_ratio: volRatio != null ? round2(volRatio) : null,
    summary: summaryParts.join(", ") + `. Score: ${shortScore}/100.`,
  };
}

/* ── Main scanner ────────────────────────────────────────────────────── */

const SCAN_TTL = 15 * 60 * 1000; // 15 minutes
const BATCH_SIZE = 12;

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

export async function scanShortTicker(ticker: string): Promise<ShortCandidate | null> {
  const normalized = ticker.trim().toUpperCase();
  if (!normalized) return null;
  const regime = await detectMarketRegime().catch(() => null);
  const provider = getProvider();
  const bars = await provider.getOHLC(normalized, "1y");
  if (bars.length < 60) return null;
  const patterns = detectPatternsFromCandles(normalized, bars);
  const sentiment = await fetchTickerSentimentSafe(normalized);
  return scoreShortSetup(normalized, bars, { patterns, regime, sentiment });
}

export async function scanShortUniverse(
  universe: UniverseSource = "fno",
  offset = 0,
  limit = 20,
  fnoOnly = false,
  signal?: AbortSignal
): Promise<ShortScanPage> {
  const throwIfAborted = () => {
    if (signal?.aborted) throw new DOMException("Short scan cancelled", "AbortError");
  };
  throwIfAborted();

  const [rawTickers, regime] = await Promise.all([
    getUniverse(universe),
    detectMarketRegime().catch(() => null),
  ]);
  throwIfAborted();

  const tickers = fnoOnly ? rawTickers.filter(isFnoEligible) : rawTickers;
  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const pageTickers = tickers.slice(safeOffset, safeOffset + safeLimit);
  const provider = getProvider();

  const rawEntries: { candidate: ShortCandidate; bars: Candle[]; patterns: DetectedPattern[] }[] = [];
  const failed: string[] = [];

  for (let i = 0; i < pageTickers.length; i += 8) {
    throwIfAborted();
    const batch = pageTickers.slice(i, i + 8);
    const settled = await Promise.allSettled(
      batch.map(async (symbol) => {
        const bars = await cached(`short-ohlc:v2:${symbol}`, SCAN_TTL, () => provider.getOHLC(symbol, "1y"));
        if (bars.length < 60) return null;
        const patterns = detectPatternsFromCandles(symbol, bars);
        const candidate = scoreShortSetup(symbol, bars, { patterns, regime });
        if (!candidate) return null;
        return { candidate, bars, patterns };
      })
    );

    settled.forEach((r, idx) => {
      const sym = batch[idx]!;
      if (r.status === "fulfilled" && r.value) {
        rawEntries.push(r.value);
      } else {
        failed.push(sym);
      }
    });
  }

  // Enrich top 5 promising short setups in this batch with news sentiment
  rawEntries.sort((a, b) => b.candidate.short_score - a.candidate.short_score);
  const topForNews = rawEntries.filter(e => e.candidate.short_score >= 35).slice(0, 5);
  await Promise.allSettled(
    topForNews.map(async (entry, idx) => {
      throwIfAborted();
      const sentiment = await fetchTickerSentimentSafe(entry.candidate.ticker);
      if (sentiment) {
        const updated = scoreShortSetup(entry.candidate.ticker, entry.bars, {
          patterns: entry.patterns,
          regime,
          sentiment,
        });
        if (updated) rawEntries[idx]!.candidate = updated;
      }
    })
  );

  const candidates = rawEntries
    .map(r => r.candidate)
    .filter(c => c.short_score >= 30)
    .sort((a, b) => b.short_score - a.short_score);

  const nextOffset = safeOffset + pageTickers.length < tickers.length ? safeOffset + pageTickers.length : null;

  return {
    universe,
    offset: safeOffset,
    limit: safeLimit,
    total: tickers.length,
    scanned: pageTickers.length,
    next_offset: nextOffset,
    market_regime: regime,
    candidates,
    failed,
  };
}

export async function scanShortMarket(fnoOnly = true): Promise<ShortScanReport> {
  return cached(`short_selling_scan:v2:${fnoOnly ? "fno" : "all"}`, SCAN_TTL, async () => {
    const [allUniverse, regime] = await Promise.all([
      fnoOnly ? Promise.resolve([...NSE_FNO_STOCKS]) : getUniverse("all"),
      detectMarketRegime().catch(() => null),
    ]);

    const symbols = Array.from(new Set(allUniverse.map(s => s.toUpperCase())));
    const provider = getProvider();
    const rawCandidates: { candidate: ShortCandidate; bars: Candle[]; patterns: DetectedPattern[] }[] = [];

    for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
      const batch = symbols.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(
        batch.map(async (symbol) => {
          const bars = await provider.getOHLC(symbol, "1y");
          if (bars.length < 60) return null;
          const patterns = detectPatternsFromCandles(symbol, bars);
          const candidate = scoreShortSetup(symbol, bars, { patterns, regime });
          if (!candidate || candidate.short_score < 35) return null;
          return { candidate, bars, patterns };
        })
      );

      for (const r of settled) {
        if (r.status === "fulfilled" && r.value) {
          rawCandidates.push(r.value);
        }
      }
    }

    // Enrich top 12 candidates with news sentiment
    rawCandidates.sort((a, b) => b.candidate.short_score - a.candidate.short_score);
    const topForNews = rawCandidates.slice(0, 12);
    await Promise.allSettled(
      topForNews.map(async (entry, idx) => {
        const sentiment = await fetchTickerSentimentSafe(entry.candidate.ticker);
        if (sentiment) {
          const updated = scoreShortSetup(entry.candidate.ticker, entry.bars, {
            patterns: entry.patterns,
            regime,
            sentiment,
          });
          if (updated) rawCandidates[idx]!.candidate = updated;
        }
      })
    );

    const candidates = rawCandidates
      .map(r => r.candidate)
      .filter(c => c.short_score >= 40)
      .sort((a, b) => b.short_score - a.short_score);

    return {
      candidates,
      market_regime: regime,
      fno_only: fnoOnly,
      total_scanned: symbols.length,
      scanned_at: new Date().toISOString(),
    };
  });
}

export async function scanShortCandidates(fnoOnly = true): Promise<ShortCandidate[]> {
  const report = await scanShortMarket(fnoOnly);
  return report.candidates;
}
