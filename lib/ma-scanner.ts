import { cached } from "./cache";
import { getProvider } from "./data-providers";
import {
  deathCross,
  ema,
  emaArray,
  goldenCross,
  sma,
  volumeRatio,
  type OHLCVBar,
} from "./indicators";
import { getUniverse, isValidStock, type UniverseSource } from "./universe";

export interface MACrossoverEntry {
  ticker: string;
  name: string;
  ltp: number;
  change_pct: number;
  sma20: number | null;
  sma50: number | null;
  sma100: number | null;
  sma200: number | null;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  ema200: number | null;
  dist_20: number | null;
  dist_50: number | null;
  dist_100: number | null;
  dist_200: number | null;
  dist_ema9: number | null;
  dist_ema21: number | null;
  dist_ema50: number | null;
  dist_ema200: number | null;
  crossed_20: "above" | "below" | null;
  crossed_50: "above" | "below" | null;
  crossed_100: "above" | "below" | null;
  crossed_200: "above" | "below" | null;
  crossed_ema9: "above" | "below" | null;
  crossed_ema21: "above" | "below" | null;
  crossed_ema50: "above" | "below" | null;
  crossed_ema200: "above" | "below" | null;
  recently_crossed_20: boolean;
  recently_crossed_50: boolean;
  recently_crossed_100: boolean;
  recently_crossed_200: boolean;
  recently_crossed_ema9: boolean;
  recently_crossed_ema21: boolean;
  recently_crossed_ema50: boolean;
  recently_crossed_ema200: boolean;
  golden_cross: boolean;
  death_cross: boolean;
  ema_9_21_cross: "bullish" | "bearish" | null;
  ma_alignment: "bull_stacked" | "bear_stacked" | "mixed";
  volume_ratio: number | null;
  volume_confirmed: boolean;
}

export interface MAScanResponse {
  universe: UniverseSource;
  scanned: number;
  total: number;
  offset: number;
  next_offset: number | null;
  results: MACrossoverEntry[];
  failed: string[];
  generated_at: string;
}

function round(v: number | null, decimals = 2): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

function detectRecentSMACross(closes: number[], period: number, lookback = 5): "above" | "below" | null {
  if (closes.length < period + lookback) return null;
  const current = closes[closes.length - 1]!;
  const maSeries: number[] = [];
  for (let i = lookback; i >= 0; i--) {
    const slice = closes.slice(0, closes.length - i);
    const val = sma(slice, period);
    if (val != null) maSeries.push(val);
  }
  if (maSeries.length < 2) return null;

  const pricesWindow = closes.slice(-(lookback + 1));
  const currentAbove = current > maSeries[maSeries.length - 1]!;

  for (let i = 0; i < Math.min(pricesWindow.length - 1, maSeries.length - 1); i++) {
    const wasAbove = pricesWindow[i]! > maSeries[i]!;
    if (currentAbove && !wasAbove) return "above";
    if (!currentAbove && wasAbove) return "below";
  }
  return null;
}

function detectRecentEMACross(closes: number[], period: number, lookback = 5): "above" | "below" | null {
  if (closes.length < period + lookback) return null;
  const series = emaArray(closes, period);
  if (series.length < lookback + 1) return null;
  const current = closes[closes.length - 1]!;
  const currentEma = series[series.length - 1]!;
  const currentAbove = current > currentEma;

  const offset = closes.length - series.length;
  const startIdx = Math.max(offset, closes.length - 1 - lookback);
  for (let idx = startIdx; idx < closes.length - 1; idx++) {
    const emaIdx = idx - offset;
    if (emaIdx < 0 || emaIdx >= series.length) continue;
    const wasAbove = closes[idx]! > series[emaIdx]!;
    if (currentAbove && !wasAbove) return "above";
    if (!currentAbove && wasAbove) return "below";
  }
  return null;
}

function detectEMA9vs21Cross(closes: number[], lookback = 5): "bullish" | "bearish" | null {
  if (closes.length < 21 + lookback) return null;
  const e9 = emaArray(closes, 9);
  const e21 = emaArray(closes, 21);
  // e9 starts at index 8 (period 9 - 1), e21 starts at index 20 (period 21 - 1)
  // Align tail elements: both end at closes.length - 1
  if (e9.length < lookback + 1 || e21.length < lookback + 1) return null;
  const curr9 = e9[e9.length - 1]!;
  const curr21 = e21[e21.length - 1]!;
  const currBull = curr9 > curr21;

  for (let k = lookback; k >= 1; k--) {
    const prev9 = e9[e9.length - 1 - k]!;
    const prev21 = e21[e21.length - 1 - k]!;
    const wasBull = prev9 > prev21;
    if (currBull && !wasBull) return "bullish";
    if (!currBull && wasBull) return "bearish";
  }
  return null;
}

/**
 * Pure Moving Average & Crossover Analyzer.
 * Computes SMAs (20/50/100/200), EMAs (9/21/50/200), Golden/Death Cross (50 vs 200 SMA),
 * 9/21 EMA swing crossovers, full MA stack alignment, and 1.5x+ volume confirmation.
 */
export function analyzeMACrossovers(
  ticker: string,
  bars: OHLCVBar[],
  options?: { name?: string; ltp?: number; changePct?: number }
): MACrossoverEntry | null {
  if (bars.length < 20) return null;
  const closes = bars.map((b) => b.close);
  const lastClose = closes[closes.length - 1]!;
  const prevClose = closes.length >= 2 ? closes[closes.length - 2]! : lastClose;
  const price = options?.ltp ?? lastClose;
  const changePct =
    options?.changePct ??
    (prevClose > 0 ? Math.round(((price - prevClose) / prevClose) * 10000) / 100 : 0);

  const sma20Val = sma(closes, 20);
  const sma50Val = sma(closes, 50);
  const sma100Val = sma(closes, 100);
  const sma200Val = sma(closes, 200);

  const ema9Val = ema(closes, 9);
  const ema21Val = ema(closes, 21);
  const ema50Val = ema(closes, 50);
  const ema200Val = ema(closes, 200);

  const dist = (maVal: number | null) =>
    maVal != null && maVal > 0 ? Math.round(((price - maVal) / maVal) * 10000) / 100 : null;

  const cross20 = detectRecentSMACross(closes, 20);
  const cross50 = detectRecentSMACross(closes, 50);
  const cross100 = detectRecentSMACross(closes, 100);
  const cross200 = detectRecentSMACross(closes, 200);

  const crossEma9 = detectRecentEMACross(closes, 9);
  const crossEma21 = detectRecentEMACross(closes, 21);
  const crossEma50 = detectRecentEMACross(closes, 50);
  const crossEma200 = detectRecentEMACross(closes, 200);

  const isGoldenCross = goldenCross(closes, 50, 200, 10);
  const isDeathCross = deathCross(closes, 50, 200, 10);
  const ema921Cross = detectEMA9vs21Cross(closes, 5);

  let maAlignment: MACrossoverEntry["ma_alignment"] = "mixed";
  if (
    sma20Val != null &&
    sma50Val != null &&
    sma200Val != null &&
    price > sma20Val &&
    sma20Val > sma50Val &&
    sma50Val > sma200Val
  ) {
    maAlignment = "bull_stacked";
  } else if (
    sma20Val != null &&
    sma50Val != null &&
    sma200Val != null &&
    price < sma20Val &&
    sma20Val < sma50Val &&
    sma50Val < sma200Val
  ) {
    maAlignment = "bear_stacked";
  }

  const volRat = round(volumeRatio(bars, 20), 2);
  const volConfirmed = volRat != null && volRat >= 1.5;

  return {
    ticker: ticker.toUpperCase(),
    name: options?.name || ticker.toUpperCase(),
    ltp: round(price, 2) ?? price,
    change_pct: round(changePct, 2) ?? 0,
    sma20: round(sma20Val),
    sma50: round(sma50Val),
    sma100: round(sma100Val),
    sma200: round(sma200Val),
    ema9: round(ema9Val),
    ema21: round(ema21Val),
    ema50: round(ema50Val),
    ema200: round(ema200Val),
    dist_20: dist(sma20Val),
    dist_50: dist(sma50Val),
    dist_100: dist(sma100Val),
    dist_200: dist(sma200Val),
    dist_ema9: dist(ema9Val),
    dist_ema21: dist(ema21Val),
    dist_ema50: dist(ema50Val),
    dist_ema200: dist(ema200Val),
    crossed_20: cross20,
    crossed_50: cross50,
    crossed_100: cross100,
    crossed_200: cross200,
    crossed_ema9: crossEma9,
    crossed_ema21: crossEma21,
    crossed_ema50: crossEma50,
    crossed_ema200: crossEma200,
    recently_crossed_20: cross20 != null,
    recently_crossed_50: cross50 != null,
    recently_crossed_100: cross100 != null,
    recently_crossed_200: cross200 != null,
    recently_crossed_ema9: crossEma9 != null,
    recently_crossed_ema21: crossEma21 != null,
    recently_crossed_ema50: crossEma50 != null,
    recently_crossed_ema200: crossEma200 != null,
    golden_cross: isGoldenCross,
    death_cross: isDeathCross,
    ema_9_21_cross: ema921Cross,
    ma_alignment: maAlignment,
    volume_ratio: volRat,
    volume_confirmed: volConfirmed,
  };
}

export async function processMATicker(ticker: string, withQuote = false): Promise<MACrossoverEntry | null> {
  const clean = ticker.trim().toUpperCase();
  if (!clean) return null;
  return cached(`ma-scan:v2:${withQuote ? "q" : "h"}:${clean}`, 15 * 60 * 1000, async () => {
    const provider = getProvider();
    const [bars, quote] = await Promise.all([
      provider.getHistoryOHLCV(clean, "2y").catch(() => [] as OHLCVBar[]),
      withQuote ? provider.getQuote(clean).catch(() => null) : Promise.resolve(null),
    ]);
    if (bars.length < 20) return null;
    const changePct =
      quote && quote.prev_close > 0
        ? ((quote.ltp - quote.prev_close) / quote.prev_close) * 100
        : undefined;
    return analyzeMACrossovers(clean, bars, {
      name: quote?.name || clean,
      ltp: quote?.ltp,
      changePct,
    });
  });
}

export async function scanMAUniverseChunk(
  universe: UniverseSource = "nifty50",
  offset = 0,
  limit = 25,
  signal?: AbortSignal
): Promise<MAScanResponse> {
  const throwIfAborted = () => {
    if (signal?.aborted) throw new DOMException("MA scan aborted", "AbortError");
  };
  throwIfAborted();

  const rawTickers = await getUniverse(universe);
  const allTickers = [
    ...new Set(rawTickers.map((t) => t.trim().toUpperCase()).filter((t) => t && isValidStock(t))),
  ];
  const safeOffset = Math.max(0, offset);
  const safeLimit = Math.max(1, Math.min(40, limit));
  const slice = allTickers.slice(safeOffset, safeOffset + safeLimit);
  const nextOffset =
    safeOffset + slice.length < allTickers.length ? safeOffset + slice.length : null;

  const results: MACrossoverEntry[] = [];
  const failed: string[] = [];

  for (let i = 0; i < slice.length; i += 6) {
    throwIfAborted();
    const batch = slice.slice(i, i + 6);
    const settled = await Promise.allSettled(batch.map((t) => processMATicker(t, false)));
    settled.forEach((res, idx) => {
      const sym = batch[idx]!;
      if (res.status === "fulfilled" && res.value) results.push(res.value);
      else failed.push(sym);
    });
  }

  return {
    universe,
    scanned: slice.length,
    total: allTickers.length,
    offset: safeOffset,
    next_offset: nextOffset,
    results,
    failed,
    generated_at: new Date().toISOString(),
  };
}
