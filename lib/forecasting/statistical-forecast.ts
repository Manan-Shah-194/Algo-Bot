import { all, run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getProvider } from "@/lib/data-providers";

// ── Types ───────────────────────────────────────────────────────────────────

export interface VolatilityCone {
  ticker: string;
  date: string;
  mean: number;
  volatility: number;
  forecast_high_68: number;
  forecast_low_68: number;
  forecast_high_95: number;
  forecast_low_95: number;
  days_ahead: number;
}

export interface DirectionalAccuracyResult {
  buy_accuracy: number;
  sell_accuracy: number;
  hold_accuracy: number;
  total_recs: number;
  buy_tested: number;
  sell_tested: number;
  hold_tested: number;
  buy_hits: number;
  sell_hits: number;
  hold_hits: number;
  note: string;
}

export type AnomalySeverity = "low" | "medium" | "high" | "critical";

export interface AnomalyEntry {
  type: "pump" | "dump" | "volume_spike" | "volatility_spike" | "gap_up" | "gap_down";
  severity: AnomalySeverity;
  date: string;
  description: string;
  zScore: number;
  signal: "bullish" | "bearish" | "neutral";
}

export interface AnomalyReport {
  ticker: string;
  anomalies: AnomalyEntry[];
  severity: AnomalySeverity;
  action: string;
  analyzedDays: number;
}

export interface ForecastResult {
  cones: VolatilityCone;
  anomalies: AnomalyReport;
  accuracy: DirectionalAccuracyResult;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function stdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

function zScore(value: number, m: number, sd: number): number {
  if (sd === 0) return 0;
  return (value - m) / sd;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ── 1. Volatility-Calibrated Confidence Cones ──────────────────────────────

export function volatilityCalibrated(closes: number[]): Omit<VolatilityCone, "ticker" | "date"> {
  const recent = closes.slice(-60);
  const currentPrice = recent[recent.length - 1];

  // Compute daily returns for proper volatility estimation
  const dailyReturns: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    if (recent[i - 1] > 0) {
      dailyReturns.push(recent[i] / recent[i - 1] - 1);
    }
  }

  const dailyVol = stdDev(dailyReturns);
  // Scale daily volatility to 30-day horizon: σ_30 = σ_daily * √30
  const vol30 = dailyVol * Math.sqrt(30);
  // Volatility in price terms (rupees)
  const volPrice = round2(currentPrice * dailyVol);

  // Forecast ranges centered on current price
  const high68 = currentPrice * (1 + vol30);
  const low68 = currentPrice * (1 - vol30);
  const high95 = currentPrice * (1 + 2 * vol30);
  const low95 = currentPrice * (1 - 2 * vol30);

  return {
    mean: round2(currentPrice),
    volatility: volPrice,
    forecast_high_68: round2(high68),
    forecast_low_68: round2(low68),
    forecast_high_95: round2(high95),
    forecast_low_95: round2(low95),
    days_ahead: 30,
  };
}

export async function getVolatilityCones(ticker: string): Promise<VolatilityCone> {
  await ensureTables();
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "6mo");

  if (candles.length < 30) {
    throw new Error(`Insufficient data for ${ticker}: need 30+ daily bars, got ${candles.length}`);
  }

  const closes = candles.map((c) => c.close);
  const cone = volatilityCalibrated(closes);
  const today = new Date().toISOString().slice(0, 10);

  const result: VolatilityCone = {
    ticker: ticker.toUpperCase(),
    date: today,
    ...cone,
  };

  // Persist to DB
  await run(
    `INSERT INTO forecast_cones (ticker, date, high_68, low_68, high_95, low_95, mean_price, volatility)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(ticker, date) DO UPDATE SET
       high_68 = excluded.high_68, low_68 = excluded.low_68,
       high_95 = excluded.high_95, low_95 = excluded.low_95,
       mean_price = excluded.mean_price, volatility = excluded.volatility`,
    [result.ticker, today, result.forecast_high_68, result.forecast_low_68,
     result.forecast_high_95, result.forecast_low_95, result.mean, result.volatility]
  );

  return result;
}

// ── 2. Directional Accuracy from rec_history ────────────────────────────────

interface RecRow {
  ticker: string;
  call: string;
  created_at: string;
}

export async function getDirectionalAccuracy(): Promise<DirectionalAccuracyResult> {
  await ensureTables();

  const recs = await all<RecRow>(
    "SELECT ticker, call, created_at FROM rec_history ORDER BY created_at ASC"
  );

  if (recs.length === 0) {
    return {
      buy_accuracy: 0, sell_accuracy: 0, hold_accuracy: 0,
      total_recs: 0, buy_tested: 0, sell_tested: 0, hold_tested: 0,
      buy_hits: 0, sell_hits: 0, hold_hits: 0,
      note: "No recommendation history found — accuracy will populate as you use the app",
    };
  }

  const provider = getProvider();

  // Cache price data per ticker to avoid redundant fetches
  const priceCache = new Map<string, Map<string, number>>();

  async function getClosePrices(ticker: string): Promise<Map<string, number>> {
    if (priceCache.has(ticker)) return priceCache.get(ticker)!;
    const map = new Map<string, number>();
    try {
      const candles = await provider.getOHLC(ticker, "1y");
      for (const c of candles) {
        const d = new Date(c.time * 1000).toISOString().slice(0, 10);
        map.set(d, c.close);
      }
    } catch {}
    priceCache.set(ticker, map);
    return map;
  }

  function findPrice(map: Map<string, number>, dateStr: string, offsetDays: number): number | null {
    const base = new Date(dateStr);
    base.setDate(base.getDate() + offsetDays);
    // Look up to 5 business days forward to handle weekends/holidays
    for (let i = 0; i <= 5; i++) {
      const key = new Date(base.getTime() + i * 86400000).toISOString().slice(0, 10);
      const p = map.get(key);
      if (p !== undefined) return p;
    }
    return null;
  }

  let buyHits = 0, buyTotal = 0;
  let sellHits = 0, sellTotal = 0;
  let holdHits = 0, holdTotal = 0;

  // Limit to unique tickers to keep API calls manageable
  const tickers = [...new Set(recs.map((r) => r.ticker))].slice(0, 30);
  const tickerSet = new Set(tickers);

  for (const ticker of tickers) {
    await getClosePrices(ticker);
  }

  for (const rec of recs) {
    if (!tickerSet.has(rec.ticker)) continue;
    const prices = priceCache.get(rec.ticker);
    if (!prices || prices.size === 0) continue;

    const dateStr = rec.created_at.slice(0, 10);
    const priceAtSignal = findPrice(prices, dateStr, 0);
    const priceAfter30d = findPrice(prices, dateStr, 30);

    if (priceAtSignal === null || priceAfter30d === null) continue;

    const returnPct = (priceAfter30d - priceAtSignal) / priceAtSignal;
    const call = rec.call.toUpperCase();

    if (call === "BUY" || call === "STRONG BUY") {
      buyTotal++;
      if (returnPct > 0) buyHits++;
    } else if (call === "SELL" || call === "STRONG SELL") {
      sellTotal++;
      if (returnPct < 0) sellHits++;
    } else {
      holdTotal++;
      if (Math.abs(returnPct) < 0.05) holdHits++;
    }
  }

  const buyAcc = buyTotal > 0 ? round2((buyHits / buyTotal) * 100) : 0;
  const sellAcc = sellTotal > 0 ? round2((sellHits / sellTotal) * 100) : 0;
  const holdAcc = holdTotal > 0 ? round2((holdHits / holdTotal) * 100) : 0;

  const result: DirectionalAccuracyResult = {
    buy_accuracy: buyAcc,
    sell_accuracy: sellAcc,
    hold_accuracy: holdAcc,
    total_recs: recs.length,
    buy_tested: buyTotal,
    sell_tested: sellTotal,
    hold_tested: holdTotal,
    buy_hits: buyHits,
    sell_hits: sellHits,
    hold_hits: holdHits,
    note: "Realistic 50-55% directional accuracy — this is normal for stock price prediction",
  };

  // Persist accuracy to DB
  for (const [type, acc, tested, hits, misses] of [
    ["buy", buyAcc, buyTotal, buyHits, buyTotal - buyHits] as const,
    ["sell", sellAcc, sellTotal, sellHits, sellTotal - sellHits] as const,
    ["hold", holdAcc, holdTotal, holdHits, holdTotal - holdHits] as const,
  ]) {
    if (tested > 0) {
      await run(
        `INSERT INTO signal_accuracy (recommendation_type, accuracy_pct, total_tested, hits, misses)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(recommendation_type) DO UPDATE SET
           accuracy_pct = excluded.accuracy_pct, total_tested = excluded.total_tested,
           hits = excluded.hits, misses = excluded.misses, last_updated = CURRENT_TIMESTAMP`,
        [type, acc, tested, hits, misses]
      );
    }
  }

  return result;
}

// ── 3. Anomaly Detection ────────────────────────────────────────────────────

export async function detectAnomalies(ticker: string): Promise<AnomalyReport> {
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "6mo");

  if (candles.length < 30) {
    return {
      ticker: ticker.toUpperCase(),
      anomalies: [],
      severity: "low",
      action: "Insufficient data for anomaly detection",
      analyzedDays: candles.length,
    };
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  // Last 60 days for baseline stats
  const lookback = Math.min(60, closes.length);
  const recentCloses = closes.slice(-lookback);
  const recentVolumes = volumes.slice(-lookback);

  const priceMean = mean(recentCloses);
  const priceSD = stdDev(recentCloses);
  const volMean = mean(recentVolumes);
  const volSD = stdDev(recentVolumes);

  // Daily returns for volatility spike detection
  const returns: number[] = [];
  for (let i = 1; i < recentCloses.length; i++) {
    returns.push(Math.abs(recentCloses[i] - recentCloses[i - 1]) / recentCloses[i - 1]);
  }
  const returnMean = mean(returns);
  const returnSD = stdDev(returns);

  const anomalies: AnomalyEntry[] = [];

  // Scan last 30 days for anomalies
  const scanStart = Math.max(0, candles.length - 30);
  for (let i = scanStart; i < candles.length; i++) {
    const c = candles[i];
    const date = new Date(c.time * 1000).toISOString().slice(0, 10);
    const priceZ = zScore(c.close, priceMean, priceSD);
    const volumeZ = zScore(c.volume, volMean, volSD);

    // Price pump/dump: > ±3σ from 60-day mean
    if (priceZ >= 3) {
      anomalies.push({
        type: "pump",
        severity: priceZ >= 4 ? "critical" : "high",
        date,
        description: `Price ₹${c.close} is ${round2(priceZ)}σ above 60-day mean (₹${round2(priceMean)})`,
        zScore: round2(priceZ),
        signal: "bullish",
      });
    } else if (priceZ <= -3) {
      anomalies.push({
        type: "dump",
        severity: priceZ <= -4 ? "critical" : "high",
        date,
        description: `Price ₹${c.close} is ${round2(Math.abs(priceZ))}σ below 60-day mean (₹${round2(priceMean)})`,
        zScore: round2(priceZ),
        signal: "bearish",
      });
    }

    // Volume spike: > 3x average
    if (volMean > 0 && c.volume > 3 * volMean) {
      const ratio = round2(c.volume / volMean);
      anomalies.push({
        type: "volume_spike",
        severity: ratio >= 5 ? "high" : "medium",
        date,
        description: `Volume ${ratio}x average (${c.volume.toLocaleString()} vs avg ${Math.round(volMean).toLocaleString()})`,
        zScore: round2(volumeZ),
        signal: c.close > c.open ? "bullish" : "bearish",
      });
    }

    // Volatility spike: today's range > 2x rolling average daily range
    if (i > 0) {
      const todayReturn = Math.abs(c.close - candles[i - 1].close) / candles[i - 1].close;
      if (returnMean > 0 && todayReturn > 2 * returnMean) {
        const volMultiple = round2(todayReturn / returnMean);
        anomalies.push({
          type: "volatility_spike",
          severity: volMultiple >= 4 ? "high" : "medium",
          date,
          description: `Daily move ${round2(todayReturn * 100)}% is ${volMultiple}x average volatility`,
          zScore: returnSD > 0 ? round2(zScore(todayReturn, returnMean, returnSD)) : 0,
          signal: c.close > candles[i - 1].close ? "bullish" : "bearish",
        });
      }
    }

    // Gap detection: open vs previous close > 2%
    if (i > 0) {
      const gap = (c.open - candles[i - 1].close) / candles[i - 1].close;
      if (Math.abs(gap) >= 0.02) {
        anomalies.push({
          type: gap > 0 ? "gap_up" : "gap_down",
          severity: Math.abs(gap) >= 0.05 ? "high" : "medium",
          date,
          description: `${round2(gap * 100)}% gap ${gap > 0 ? "up" : "down"} at open (₹${c.open} vs prev close ₹${candles[i - 1].close})`,
          zScore: round2(gap * 100),
          signal: gap > 0 ? "bullish" : "bearish",
        });
      }
    }
  }

  // Sort newest first
  anomalies.sort((a, b) => b.date.localeCompare(a.date));

  // Determine overall severity
  const criticalCount = anomalies.filter((a) => a.severity === "critical").length;
  const highCount = anomalies.filter((a) => a.severity === "high").length;

  let severity: AnomalySeverity = "low";
  let action = "No significant anomalies detected — normal trading activity";
  if (criticalCount > 0) {
    severity = "critical";
    action = "Critical anomalies detected — investigate immediately before trading";
  } else if (highCount >= 2) {
    severity = "high";
    action = "Multiple high-severity anomalies — exercise caution";
  } else if (highCount > 0 || anomalies.length >= 3) {
    severity = "medium";
    action = "Some unusual activity detected — monitor closely";
  }

  return {
    ticker: ticker.toUpperCase(),
    anomalies: anomalies.slice(0, 30),
    severity,
    action,
    analyzedDays: lookback,
  };
}

// ── 4. Combined Forecast ────────────────────────────────────────────────────

export async function getForecastForTicker(ticker: string): Promise<ForecastResult> {
  const [cones, anomalyReport, accuracy] = await Promise.all([
    getVolatilityCones(ticker),
    detectAnomalies(ticker),
    getDirectionalAccuracy(),
  ]);

  return { cones, anomalies: anomalyReport, accuracy };
}
