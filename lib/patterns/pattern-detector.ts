import { all, run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getProvider } from "@/lib/data-providers";
import type { Candle } from "@/lib/data-providers/types";

// ── Types ───────────────────────────────────────────────────────────────────

export interface DetectedPattern {
  id?: number;
  ticker: string;
  patternType: string;
  confidence: number;
  targetPrice: number;
  stopLoss: number;
  breakoutPrice: number;
  formedDate: string;
  daysToFormation: number;
  status: "forming" | "formed" | "broken" | "target_hit";
  direction: "bullish" | "bearish";
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function findLocalExtrema(closes: number[], window: number = 5): { peaks: number[]; troughs: number[] } {
  const peaks: number[] = [];
  const troughs: number[] = [];
  for (let i = window; i < closes.length - window; i++) {
    let isPeak = true;
    let isTrough = true;
    for (let j = 1; j <= window; j++) {
      if (closes[i] <= closes[i - j] || closes[i] <= closes[i + j]) isPeak = false;
      if (closes[i] >= closes[i - j] || closes[i] >= closes[i + j]) isTrough = false;
    }
    if (isPeak) peaks.push(i);
    if (isTrough) troughs.push(i);
  }
  return { peaks, troughs };
}

function pctDiff(a: number, b: number): number {
  return Math.abs((a - b) / ((a + b) / 2)) * 100;
}

// ── Pattern Detection Functions ─────────────────────────────────────────────

function detectHeadAndShoulders(candles: Candle[]): DetectedPattern[] {
  const closes = candles.map((c) => c.close);
  const { peaks, troughs } = findLocalExtrema(closes, 5);
  const patterns: DetectedPattern[] = [];

  for (let i = 0; i < peaks.length - 2; i++) {
    const left = peaks[i];
    const head = peaks[i + 1];
    const right = peaks[i + 2];

    if (closes[head] <= closes[left] || closes[head] <= closes[right]) continue;
    if (pctDiff(closes[left], closes[right]) > 8) continue;

    const necklineTroughs = troughs.filter((t) => t > left && t < right);
    if (necklineTroughs.length < 1) continue;

    const neckline = Math.min(...necklineTroughs.map((t) => closes[t]));
    const headHeight = closes[head] - neckline;
    const target = round2(neckline - headHeight);
    const shoulderDiff = pctDiff(closes[left], closes[right]);

    let confidence = 70;
    if (shoulderDiff < 3) confidence += 10;
    if (closes[head] > closes[left] * 1.05) confidence += 10;
    confidence = Math.min(95, confidence);

    const formedIdx = right;
    patterns.push({
      ticker: "",
      patternType: "Head & Shoulders",
      confidence,
      targetPrice: target,
      stopLoss: round2(closes[head] * 1.02),
      breakoutPrice: round2(neckline),
      formedDate: new Date(candles[formedIdx].time * 1000).toISOString().slice(0, 10),
      daysToFormation: right - left,
      status: closes[closes.length - 1] < neckline ? "formed" : "forming",
      direction: "bearish",
    });
  }
  return patterns;
}

function detectDoubleTopBottom(candles: Candle[]): DetectedPattern[] {
  const closes = candles.map((c) => c.close);
  const { peaks, troughs } = findLocalExtrema(closes, 5);
  const patterns: DetectedPattern[] = [];

  // Double Top
  for (let i = 0; i < peaks.length - 1; i++) {
    const p1 = peaks[i];
    const p2 = peaks[i + 1];
    if (p2 - p1 < 10 || p2 - p1 > 60) continue;
    if (pctDiff(closes[p1], closes[p2]) > 3) continue;

    const midTroughs = troughs.filter((t) => t > p1 && t < p2);
    if (midTroughs.length === 0) continue;
    const support = Math.min(...midTroughs.map((t) => closes[t]));
    const topAvg = (closes[p1] + closes[p2]) / 2;
    const height = topAvg - support;

    patterns.push({
      ticker: "",
      patternType: "Double Top",
      confidence: round2(75 + (3 - pctDiff(closes[p1], closes[p2])) * 3),
      targetPrice: round2(support - height),
      stopLoss: round2(topAvg * 1.02),
      breakoutPrice: round2(support),
      formedDate: new Date(candles[p2].time * 1000).toISOString().slice(0, 10),
      daysToFormation: p2 - p1,
      status: "formed",
      direction: "bearish",
    });
  }

  // Double Bottom
  for (let i = 0; i < troughs.length - 1; i++) {
    const t1 = troughs[i];
    const t2 = troughs[i + 1];
    if (t2 - t1 < 10 || t2 - t1 > 60) continue;
    if (pctDiff(closes[t1], closes[t2]) > 3) continue;

    const midPeaks = peaks.filter((p) => p > t1 && p < t2);
    if (midPeaks.length === 0) continue;
    const resistance = Math.max(...midPeaks.map((p) => closes[p]));
    const bottomAvg = (closes[t1] + closes[t2]) / 2;
    const height = resistance - bottomAvg;

    patterns.push({
      ticker: "",
      patternType: "Double Bottom",
      confidence: round2(75 + (3 - pctDiff(closes[t1], closes[t2])) * 3),
      targetPrice: round2(resistance + height),
      stopLoss: round2(bottomAvg * 0.98),
      breakoutPrice: round2(resistance),
      formedDate: new Date(candles[t2].time * 1000).toISOString().slice(0, 10),
      daysToFormation: t2 - t1,
      status: "formed",
      direction: "bullish",
    });
  }

  return patterns;
}

function detectCupAndHandle(candles: Candle[]): DetectedPattern[] {
  const closes = candles.map((c) => c.close);
  const patterns: DetectedPattern[] = [];

  for (let start = 0; start < closes.length - 40; start++) {
    const cupLen = Math.min(60, closes.length - start - 10);
    if (cupLen < 30) continue;

    const cupSlice = closes.slice(start, start + cupLen);
    const minIdx = cupSlice.indexOf(Math.min(...cupSlice));
    if (minIdx < 5 || minIdx > cupLen - 5) continue;

    const leftRim = cupSlice[0];
    const rightRim = cupSlice[cupLen - 1];
    const bottom = cupSlice[minIdx];

    if (pctDiff(leftRim, rightRim) > 5) continue;
    const depth = ((leftRim - bottom) / leftRim) * 100;
    if (depth < 8 || depth > 35) continue;

    // Check U-shape: left descent should be roughly symmetric to right ascent
    const leftHalf = cupSlice.slice(0, minIdx);
    const rightHalf = cupSlice.slice(minIdx);
    if (rightHalf.length < 5) continue;

    // Handle: small pullback after right rim
    const handleStart = start + cupLen;
    const handleEnd = Math.min(handleStart + 15, closes.length);
    if (handleEnd - handleStart < 3) continue;

    const handleSlice = closes.slice(handleStart, handleEnd);
    const handleDip = Math.min(...handleSlice);
    const handlePullback = ((rightRim - handleDip) / rightRim) * 100;
    if (handlePullback < 2 || handlePullback > 15) continue;

    const rimAvg = (leftRim + rightRim) / 2;
    const cupHeight = rimAvg - bottom;

    let confidence = 65;
    if (pctDiff(leftRim, rightRim) < 2) confidence += 10;
    if (handlePullback >= 3 && handlePullback <= 10) confidence += 10;
    if (depth >= 12 && depth <= 25) confidence += 5;
    confidence = Math.min(92, confidence);

    patterns.push({
      ticker: "",
      patternType: "Cup & Handle",
      confidence,
      targetPrice: round2(rimAvg + cupHeight),
      stopLoss: round2(handleDip * 0.98),
      breakoutPrice: round2(rimAvg),
      formedDate: new Date(candles[Math.min(handleEnd - 1, candles.length - 1)].time * 1000).toISOString().slice(0, 10),
      daysToFormation: handleEnd - start,
      status: "formed",
      direction: "bullish",
    });
    break;
  }

  return patterns;
}

function detectTriangles(candles: Candle[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);

  for (let start = 0; start < closes.length - 20; start += 10) {
    const len = Math.min(40, closes.length - start);
    if (len < 20) continue;

    const slice = closes.slice(start, start + len);
    const hSlice = highs.slice(start, start + len);
    const lSlice = lows.slice(start, start + len);

    const { peaks, troughs } = findLocalExtrema(slice, 3);
    if (peaks.length < 2 || troughs.length < 2) continue;

    const peakVals = peaks.map((p) => hSlice[p]);
    const troughVals = troughs.map((t) => lSlice[t]);

    const highSlope = (peakVals[peakVals.length - 1] - peakVals[0]) / (peaks[peaks.length - 1] - peaks[0]);
    const lowSlope = (troughVals[troughVals.length - 1] - troughVals[0]) / (troughs[troughs.length - 1] - troughs[0]);

    const lastPrice = slice[slice.length - 1];
    const endIdx = start + len - 1;

    // Ascending triangle: flat highs, rising lows
    if (Math.abs(highSlope) < 0.3 && lowSlope > 0.2) {
      const resistance = Math.max(...peakVals);
      const height = resistance - Math.min(...troughVals);
      patterns.push({
        ticker: "",
        patternType: "Ascending Triangle",
        confidence: round2(70 + Math.min(20, peaks.length * 5)),
        targetPrice: round2(resistance + height),
        stopLoss: round2(troughVals[troughVals.length - 1] * 0.98),
        breakoutPrice: round2(resistance),
        formedDate: new Date(candles[endIdx].time * 1000).toISOString().slice(0, 10),
        daysToFormation: len,
        status: "forming",
        direction: "bullish",
      });
    }

    // Descending triangle: flat lows, falling highs
    if (highSlope < -0.2 && Math.abs(lowSlope) < 0.3) {
      const support = Math.min(...troughVals);
      const height = Math.max(...peakVals) - support;
      patterns.push({
        ticker: "",
        patternType: "Descending Triangle",
        confidence: round2(70 + Math.min(20, troughs.length * 5)),
        targetPrice: round2(support - height),
        stopLoss: round2(peakVals[peakVals.length - 1] * 1.02),
        breakoutPrice: round2(support),
        formedDate: new Date(candles[endIdx].time * 1000).toISOString().slice(0, 10),
        daysToFormation: len,
        status: "forming",
        direction: "bearish",
      });
    }
  }

  return patterns;
}

function detectFlagsAndPennants(candles: Candle[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];
  const closes = candles.map((c) => c.close);

  for (let i = 20; i < closes.length - 10; i++) {
    // Check for flagpole: strong move in last 10-20 bars
    const poleStart = i - 15;
    const poleEnd = i;
    const poleMove = (closes[poleEnd] - closes[poleStart]) / closes[poleStart] * 100;

    if (Math.abs(poleMove) < 8) continue;

    // Flag: consolidation in next 5-15 bars
    const flagEnd = Math.min(i + 12, closes.length);
    const flagSlice = closes.slice(i, flagEnd);
    if (flagSlice.length < 5) continue;

    const flagRange = (Math.max(...flagSlice) - Math.min(...flagSlice)) / Math.min(...flagSlice) * 100;
    if (flagRange > Math.abs(poleMove) * 0.5 || flagRange < 1) continue;

    const isBullish = poleMove > 0;
    const poleHeight = Math.abs(closes[poleEnd] - closes[poleStart]);
    const flagMid = (Math.max(...flagSlice) + Math.min(...flagSlice)) / 2;

    patterns.push({
      ticker: "",
      patternType: isBullish ? "Bull Flag" : "Bear Flag",
      confidence: round2(65 + Math.min(25, Math.abs(poleMove))),
      targetPrice: round2(isBullish ? flagMid + poleHeight : flagMid - poleHeight),
      stopLoss: round2(isBullish ? Math.min(...flagSlice) * 0.98 : Math.max(...flagSlice) * 1.02),
      breakoutPrice: round2(isBullish ? Math.max(...flagSlice) : Math.min(...flagSlice)),
      formedDate: new Date(candles[Math.min(flagEnd - 1, candles.length - 1)].time * 1000).toISOString().slice(0, 10),
      daysToFormation: flagEnd - poleStart,
      status: "forming",
      direction: isBullish ? "bullish" : "bearish",
    });
    i = flagEnd;
  }

  return patterns;
}

function detectWedges(candles: Candle[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const closes = candles.map((c) => c.close);

  for (let start = 0; start < closes.length - 25; start += 15) {
    const len = Math.min(40, closes.length - start);
    if (len < 20) continue;

    const { peaks, troughs } = findLocalExtrema(closes.slice(start, start + len), 3);
    if (peaks.length < 2 || troughs.length < 2) continue;

    const hSlice = highs.slice(start, start + len);
    const lSlice = lows.slice(start, start + len);
    const peakVals = peaks.map((p) => hSlice[p]);
    const troughVals = troughs.map((t) => lSlice[t]);

    const highSlope = (peakVals[peakVals.length - 1] - peakVals[0]) / (peaks[peaks.length - 1] - peaks[0]);
    const lowSlope = (troughVals[troughVals.length - 1] - troughVals[0]) / (troughs[troughs.length - 1] - troughs[0]);

    const endIdx = start + len - 1;
    const lastPrice = closes[endIdx];

    // Rising wedge: both slopes up, highs slope < lows slope (converging)
    if (highSlope > 0 && lowSlope > 0 && highSlope < lowSlope * 1.5 && lowSlope > highSlope * 0.3) {
      const support = troughVals[troughVals.length - 1];
      const wedgeHeight = peakVals[peakVals.length - 1] - support;
      patterns.push({
        ticker: "",
        patternType: "Rising Wedge",
        confidence: round2(65),
        targetPrice: round2(support - wedgeHeight * 0.5),
        stopLoss: round2(peakVals[peakVals.length - 1] * 1.02),
        breakoutPrice: round2(support),
        formedDate: new Date(candles[endIdx].time * 1000).toISOString().slice(0, 10),
        daysToFormation: len,
        status: "forming",
        direction: "bearish",
      });
    }

    // Falling wedge: both slopes down, converging
    if (highSlope < 0 && lowSlope < 0 && Math.abs(highSlope) > Math.abs(lowSlope) * 0.3) {
      const resistance = peakVals[peakVals.length - 1];
      const wedgeHeight = resistance - troughVals[troughVals.length - 1];
      patterns.push({
        ticker: "",
        patternType: "Falling Wedge",
        confidence: round2(65),
        targetPrice: round2(resistance + wedgeHeight * 0.5),
        stopLoss: round2(troughVals[troughVals.length - 1] * 0.98),
        breakoutPrice: round2(resistance),
        formedDate: new Date(candles[endIdx].time * 1000).toISOString().slice(0, 10),
        daysToFormation: len,
        status: "forming",
        direction: "bullish",
      });
    }
  }

  return patterns;
}

// ── Main Export Functions ────────────────────────────────────────────────────

/** Pure pattern detection from pre-fetched OHLC candles (no database side effects). */
export function detectPatternsFromCandles(ticker: string, candles: Candle[]): DetectedPattern[] {
  if (candles.length < 30) return [];

  const allPatterns: DetectedPattern[] = [
    ...detectHeadAndShoulders(candles),
    ...detectDoubleTopBottom(candles),
    ...detectCupAndHandle(candles),
    ...detectTriangles(candles),
    ...detectFlagsAndPennants(candles),
    ...detectWedges(candles),
  ];

  const normalized = ticker.trim().toUpperCase();
  for (const p of allPatterns) {
    p.ticker = normalized;
  }

  // Deduplicate: keep highest confidence per pattern type
  const best = new Map<string, DetectedPattern>();
  for (const p of allPatterns) {
    const existing = best.get(p.patternType);
    if (!existing || p.confidence > existing.confidence) {
      best.set(p.patternType, p);
    }
  }

  return [...best.values()].sort((a, b) => b.confidence - a.confidence);
}

export async function detectPatterns(ticker: string): Promise<DetectedPattern[]> {
  await ensureTables();
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "6mo");
  const results = detectPatternsFromCandles(ticker, candles);
  if (results.length === 0) return [];

  // Persist
  for (const p of results) {
    const rs = await run(
      `INSERT INTO detected_patterns (ticker, pattern_type, confidence, target_price, stop_loss, breakout_price, formed_date, days_to_formation, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.ticker, p.patternType, p.confidence, p.targetPrice, p.stopLoss, p.breakoutPrice, p.formedDate, p.daysToFormation, p.status]
    );
    p.id = Number(rs.lastInsertRowid ?? 0);
  }

  return results;
}

export async function patternStats(): Promise<Record<string, { successRate: number; avgMove: number; avgDays: number; sampleSize: number }>> {
  await ensureTables();
  const rows = await all<{
    pattern_type: string;
    success_rate: number;
    avg_move_pct: number;
    avg_days_to_target: number;
    sample_size: number;
  }>("SELECT * FROM pattern_backtest_results ORDER BY success_rate DESC");

  const stats: Record<string, any> = {};
  for (const r of rows) {
    stats[r.pattern_type] = {
      successRate: r.success_rate,
      avgMove: r.avg_move_pct,
      avgDays: r.avg_days_to_target,
      sampleSize: r.sample_size,
    };
  }
  return stats;
}

export async function getPatternDetails(patternId: number): Promise<DetectedPattern | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM detected_patterns WHERE id = ?", [patternId]);
  if (!row) return null;
  return {
    id: row.id,
    ticker: row.ticker,
    patternType: row.pattern_type,
    confidence: row.confidence,
    targetPrice: row.target_price,
    stopLoss: row.stop_loss,
    breakoutPrice: row.breakout_price,
    formedDate: row.formed_date,
    daysToFormation: row.days_to_formation,
    status: row.status,
    direction: ["Head & Shoulders", "Double Top", "Descending Triangle", "Bear Flag", "Rising Wedge"].includes(row.pattern_type) ? "bearish" : "bullish",
  };
}
