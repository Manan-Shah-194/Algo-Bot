import { run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getProvider } from "@/lib/data-providers";
import type { Candle } from "@/lib/data-providers/types";

// ── Types ───────────────────────────────────────────────────────────────────

export interface WavePoint {
  index: number;
  price: number;
  date: string;
}

export interface ElliottWaveResult {
  waveStructure: "12345" | "ABC";
  currentWave: string;
  waves: WavePoint[];
  targets: number[];
  retracementLevels: { level: string; price: number }[];
  confidence: number;
  summary: string;
}

export interface FibonacciLevels {
  supportLevels: { level: string; price: number }[];
  resistanceLevels: { level: string; price: number }[];
}

export interface WaveProjection {
  currentWave: string;
  targetPrice: number;
  confidence: number;
  retracementLevels: { level: string; price: number }[];
  summary: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const FIB_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786, 1.0, 1.618, 2.618];

function findSwingPoints(closes: number[], window: number = 5): { highs: number[]; lows: number[] } {
  const highs: number[] = [];
  const lows: number[] = [];
  for (let i = window; i < closes.length - window; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= window; j++) {
      if (closes[i] <= closes[i - j] || closes[i] <= closes[i + j]) isHigh = false;
      if (closes[i] >= closes[i - j] || closes[i] >= closes[i + j]) isLow = false;
    }
    if (isHigh) highs.push(i);
    if (isLow) lows.push(i);
  }
  return { highs, lows };
}

function retracementPct(wave: number, retracement: number): number {
  return Math.abs(retracement / wave);
}

// ── Fibonacci Levels ────────────────────────────────────────────────────────

export function getFibonacciLevels(waveStart: number, waveEnd: number): FibonacciLevels {
  const waveSize = waveEnd - waveStart;
  const isUp = waveSize > 0;

  const supportLevels = FIB_RATIOS.slice(0, 5).map((r) => ({
    level: `${round2(r * 100)}%`,
    price: round2(isUp ? waveEnd - Math.abs(waveSize) * r : waveEnd + Math.abs(waveSize) * r),
  }));

  const resistanceLevels = FIB_RATIOS.slice(5).map((r) => ({
    level: `${round2(r * 100)}%`,
    price: round2(isUp ? waveStart + Math.abs(waveSize) * r : waveStart - Math.abs(waveSize) * r),
  }));

  return { supportLevels, resistanceLevels };
}

// ── Elliott Wave Detection ──────────────────────────────────────────────────

export function detectElliottWaves(candles: Candle[]): ElliottWaveResult | null {
  const closes = candles.map((c) => c.close);
  if (closes.length < 50) return null;

  const { highs, lows } = findSwingPoints(closes, 7);
  if (highs.length < 3 || lows.length < 3) return null;

  // Try to find 5-wave impulse (upward)
  const impulse = tryDetectImpulse(closes, candles, highs, lows);
  if (impulse) return impulse;

  // Try corrective ABC
  const corrective = tryDetectCorrective(closes, candles, highs, lows);
  if (corrective) return corrective;

  return null;
}

function tryDetectImpulse(
  closes: number[],
  candles: Candle[],
  swingHighs: number[],
  swingLows: number[]
): ElliottWaveResult | null {
  // Need alternating low-high-low-high-low-high pattern for waves 1-5
  // Wave 0 (start) = low, Wave 1 end = high, Wave 2 end = low, Wave 3 end = high, Wave 4 end = low, Wave 5 end = high

  const allSwings: { idx: number; type: "high" | "low" }[] = [];
  for (const h of swingHighs) allSwings.push({ idx: h, type: "high" });
  for (const l of swingLows) allSwings.push({ idx: l, type: "low" });
  allSwings.sort((a, b) => a.idx - b.idx);

  // Find sequences of alternating highs and lows
  for (let start = 0; start < allSwings.length - 5; start++) {
    if (allSwings[start].type !== "low") continue;

    const w0 = allSwings[start];
    // Find next high after w0
    const w1End = allSwings.find((s, i) => i > start && s.type === "high" && s.idx > w0.idx);
    if (!w1End) continue;

    // Find next low (wave 2)
    const w2End = allSwings.find((s, i) => i > allSwings.indexOf(w1End) && s.type === "low" && s.idx > w1End.idx);
    if (!w2End) continue;

    // Find next high (wave 3)
    const w3End = allSwings.find((s, i) => i > allSwings.indexOf(w2End) && s.type === "high" && s.idx > w2End.idx);
    if (!w3End) continue;

    // Find next low (wave 4)
    const w4End = allSwings.find((s, i) => i > allSwings.indexOf(w3End) && s.type === "low" && s.idx > w3End.idx);
    if (!w4End) continue;

    // Find next high (wave 5)
    const w5End = allSwings.find((s, i) => i > allSwings.indexOf(w4End) && s.type === "high" && s.idx > w4End.idx);
    if (!w5End) continue;

    const p0 = closes[w0.idx];
    const p1 = closes[w1End.idx];
    const p2 = closes[w2End.idx];
    const p3 = closes[w3End.idx];
    const p4 = closes[w4End.idx];
    const p5 = closes[w5End.idx];

    // Validate Elliott rules
    const wave1 = p1 - p0;
    const wave2ret = p1 - p2;
    const wave3 = p3 - p2;
    const wave4ret = p3 - p4;
    const wave5 = p5 - p4;

    if (wave1 <= 0 || wave3 <= 0 || wave5 <= 0) continue;

    // Wave 2 must not retrace more than 100% of Wave 1
    if (p2 <= p0) continue;

    // Wave 3 must not be the shortest
    if (wave3 < wave1 && wave3 < wave5) continue;

    // Wave 4 must not overlap Wave 1 territory
    if (p4 <= p1) continue;

    // Calculate retracement quality
    const w2retPct = retracementPct(wave1, wave2ret);
    const w4retPct = retracementPct(wave3, wave4ret);

    let confidence = 50;
    // Wave 2 typically 50-61.8%
    if (w2retPct >= 0.38 && w2retPct <= 0.786) confidence += 15;
    // Wave 3 typically 1.618x Wave 1
    const w3ratio = wave3 / wave1;
    if (w3ratio >= 1.2 && w3ratio <= 3.0) confidence += 15;
    // Wave 4 typically 38.2-50%
    if (w4retPct >= 0.236 && w4retPct <= 0.618) confidence += 10;
    // Wave 5 ~ Wave 1
    const w5ratio = wave5 / wave1;
    if (w5ratio >= 0.618 && w5ratio <= 1.618) confidence += 10;

    confidence = Math.min(90, confidence);

    // Determine current wave
    const lastIdx = closes.length - 1;
    let currentWave = "5";
    if (lastIdx <= w1End.idx) currentWave = "1";
    else if (lastIdx <= w2End.idx) currentWave = "2";
    else if (lastIdx <= w3End.idx) currentWave = "3";
    else if (lastIdx <= w4End.idx) currentWave = "4";

    const toDate = (idx: number) => new Date(candles[idx].time * 1000).toISOString().slice(0, 10);

    const waves: WavePoint[] = [
      { index: w0.idx, price: p0, date: toDate(w0.idx) },
      { index: w1End.idx, price: p1, date: toDate(w1End.idx) },
      { index: w2End.idx, price: p2, date: toDate(w2End.idx) },
      { index: w3End.idx, price: p3, date: toDate(w3End.idx) },
      { index: w4End.idx, price: p4, date: toDate(w4End.idx) },
      { index: w5End.idx, price: p5, date: toDate(w5End.idx) },
    ];

    const fibLevels = getFibonacciLevels(p0, p5);
    const targets = [
      round2(p5),
      round2(p2 + wave3 * 1.618),
      round2(p4 + wave1),
    ];

    return {
      waveStructure: "12345",
      currentWave,
      waves,
      targets,
      retracementLevels: [...fibLevels.supportLevels, ...fibLevels.resistanceLevels],
      confidence,
      summary: `Impulse wave detected. Currently in Wave ${currentWave}. Wave 3/1 ratio: ${round2(w3ratio)}x.`,
    };
  }

  return null;
}

function tryDetectCorrective(
  closes: number[],
  candles: Candle[],
  swingHighs: number[],
  swingLows: number[]
): ElliottWaveResult | null {
  // ABC corrective: high → low → high → low (or reverse)
  // Look for recent corrective pattern in last portion of data

  const recentLen = Math.min(60, closes.length);
  const recentCloses = closes.slice(-recentLen);
  const offset = closes.length - recentLen;

  const { highs, lows } = findSwingPoints(recentCloses, 5);
  if (highs.length < 1 || lows.length < 1) return null;

  // Try downward ABC: starts from a high
  for (let i = 0; i < highs.length && i < 3; i++) {
    const aStart = highs[i];
    const aEndCandidates = lows.filter((l) => l > aStart);
    if (aEndCandidates.length === 0) continue;
    const aEnd = aEndCandidates[0];

    const bEndCandidates = highs.filter((h) => h > aEnd);
    if (bEndCandidates.length === 0) continue;
    const bEnd = bEndCandidates[0];

    const cEndCandidates = lows.filter((l) => l > bEnd);
    if (cEndCandidates.length === 0) continue;
    const cEnd = cEndCandidates[0];

    const pA0 = recentCloses[aStart];
    const pA = recentCloses[aEnd];
    const pB = recentCloses[bEnd];
    const pC = recentCloses[cEnd];

    const waveA = pA0 - pA;
    const waveB = pB - pA;
    const waveC = pB - pC;

    if (waveA <= 0 || waveC <= 0) continue;

    // Wave B typically retraces 50-79% of A
    const bRetPct = waveB / waveA;
    if (bRetPct < 0.3 || bRetPct > 1.0) continue;

    let confidence = 55;
    if (bRetPct >= 0.5 && bRetPct <= 0.786) confidence += 15;
    const cARatio = waveC / waveA;
    if (cARatio >= 0.618 && cARatio <= 1.618) confidence += 15;
    confidence = Math.min(85, confidence);

    const toDate = (idx: number) => new Date(candles[offset + idx].time * 1000).toISOString().slice(0, 10);

    const lastIdx = recentCloses.length - 1;
    let currentWave = "C";
    if (lastIdx <= aEnd) currentWave = "A";
    else if (lastIdx <= bEnd) currentWave = "B";

    const fibLevels = getFibonacciLevels(pA0, pC);

    return {
      waveStructure: "ABC",
      currentWave,
      waves: [
        { index: offset + aStart, price: pA0, date: toDate(aStart) },
        { index: offset + aEnd, price: pA, date: toDate(aEnd) },
        { index: offset + bEnd, price: pB, date: toDate(bEnd) },
        { index: offset + cEnd, price: pC, date: toDate(cEnd) },
      ],
      targets: [
        round2(pA0 - waveA * 1.618),
        round2(pB - waveA),
      ],
      retracementLevels: [...fibLevels.supportLevels, ...fibLevels.resistanceLevels],
      confidence,
      summary: `Corrective ABC pattern detected. Currently in Wave ${currentWave}. B retracement: ${round2(bRetPct * 100)}%.`,
    };
  }

  return null;
}

// ── Wave Projection ─────────────────────────────────────────────────────────

export function waveProjection(result: ElliottWaveResult): WaveProjection {
  if (!result || result.waves.length < 2) {
    return {
      currentWave: "unknown",
      targetPrice: 0,
      confidence: 0,
      retracementLevels: [],
      summary: "Insufficient wave data for projection.",
    };
  }

  const w = result.waves;
  let target = 0;
  let summary = "";

  if (result.waveStructure === "12345") {
    switch (result.currentWave) {
      case "1": {
        const wave1Size = w[1].price - w[0].price;
        target = round2(w[1].price - wave1Size * 0.618);
        summary = `Wave 2 target: ${round2(0.618 * 100)}% retracement of Wave 1 at ₹${target}.`;
        break;
      }
      case "2": {
        const wave1Size = w[1].price - w[0].price;
        target = round2(w[2].price + wave1Size * 1.618);
        summary = `Wave 3 target: 1.618× Wave 1 projection from Wave 2 low at ₹${target}.`;
        break;
      }
      case "3": {
        const wave3Size = w[3].price - w[2].price;
        target = round2(w[3].price - wave3Size * 0.382);
        summary = `Wave 4 target: 38.2% retracement of Wave 3 at ₹${target}.`;
        break;
      }
      case "4": {
        const wave1Size = w[1].price - w[0].price;
        target = round2(w[4].price + wave1Size);
        summary = `Wave 5 target: Wave 1 size projection from Wave 4 low at ₹${target}.`;
        break;
      }
      case "5":
        target = result.targets[0] || w[5]?.price || 0;
        summary = "Impulse complete. Watch for ABC correction.";
        break;
    }
  } else {
    switch (result.currentWave) {
      case "A": {
        const waveASize = w[0].price - w[1].price;
        target = round2(w[1].price + waveASize * 0.618);
        summary = `Wave B bounce target: 61.8% of Wave A at ₹${target}.`;
        break;
      }
      case "B": {
        const waveASize = w[0].price - w[1].price;
        target = round2(w[2].price - waveASize);
        summary = `Wave C target: equal to Wave A size at ₹${target}.`;
        break;
      }
      case "C":
        target = result.targets[0] || 0;
        summary = "Correction may be complete. Watch for new impulse.";
        break;
    }
  }

  return {
    currentWave: result.currentWave,
    targetPrice: target,
    confidence: result.confidence,
    retracementLevels: result.retracementLevels,
    summary,
  };
}

// ── Wave Stats ──────────────────────────────────────────────────────────────

export function waveStats(result: ElliottWaveResult): Record<string, number> {
  if (!result || result.waveStructure !== "12345" || result.waves.length < 6) {
    return {};
  }
  const w = result.waves;
  const wave1 = w[1].price - w[0].price;
  const wave3 = w[3].price - w[2].price;
  const wave5 = w[5].price - w[4].price;
  const wave2ret = (w[1].price - w[2].price) / wave1;
  const wave4ret = (w[3].price - w[4].price) / wave3;

  return {
    wave3_wave1_ratio: round2(wave3 / wave1),
    wave5_wave1_ratio: round2(wave5 / wave1),
    wave2_retracement: round2(wave2ret * 100),
    wave4_retracement: round2(wave4ret * 100),
  };
}

// ── Ticker Convenience ──────────────────────────────────────────────────────

export async function getCurrentWaveStatus(ticker: string): Promise<{
  result: ElliottWaveResult | null;
  projection: WaveProjection | null;
  stats: Record<string, number>;
}> {
  await ensureTables();
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "1y");
  if (candles.length < 50) return { result: null, projection: null, stats: {} };

  const result = detectElliottWaves(candles);
  const projection = result ? waveProjection(result) : null;
  const st = result ? waveStats(result) : {};

  // Persist
  if (result) {
    await run(
      `INSERT INTO elliott_waves (ticker, wave_structure, current_wave, targets, retracement_levels)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(ticker) DO UPDATE SET
         wave_structure = excluded.wave_structure,
         current_wave = excluded.current_wave,
         targets = excluded.targets,
         retracement_levels = excluded.retracement_levels,
         detected_date = CURRENT_TIMESTAMP`,
      [
        ticker.toUpperCase(),
        result.waveStructure,
        result.currentWave,
        JSON.stringify(result.targets),
        JSON.stringify(result.retracementLevels),
      ]
    );
  }

  return { result, projection, stats: st };
}
