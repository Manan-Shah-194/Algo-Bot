// Phase 8A: Reusable technical indicator module
// All functions handle insufficient history by returning null.
// No NaN or Infinity values are ever returned.

export interface OHLCVBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function safeNum(v: number): number | null {
  if (!Number.isFinite(v)) return null;
  return v;
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ── Moving Averages ────────────────────────────────────────────────────────

export function sma(data: number[], period: number): number | null {
  if (data.length < period || period <= 0) return null;
  const slice = data.slice(-period);
  return safeNum(slice.reduce((s, v) => s + v, 0) / period);
}

export function smaArray(data: number[], period: number): number[] {
  if (data.length < period || period <= 0) return [];
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i];
    if (i >= period) sum -= data[i - period];
    if (i >= period - 1) out.push(sum / period);
  }
  return out;
}

export function emaArray(data: number[], period: number): number[] {
  if (!data.length || period <= 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [];
  let e = data[0];
  for (const v of data) {
    e = v * k + e * (1 - k);
    out.push(e);
  }
  return out;
}

export function ema(data: number[], period: number): number | null {
  const arr = emaArray(data, period);
  return arr.length > 0 ? safeNum(arr[arr.length - 1]!) : null;
}

export function maSlope(data: number[], period: number, lookback = 5): number | null {
  const arr = smaArray(data, period);
  if (arr.length < lookback + 1) return null;
  const current = arr[arr.length - 1]!;
  const prev = arr[arr.length - 1 - lookback]!;
  if (prev === 0) return null;
  return safeNum(((current - prev) / prev) * 100);
}

// ── Cross Detection ────────────────────────────────────────────────────────

export function goldenCross(closes: number[], shortPeriod = 50, longPeriod = 200, lookback = 10): boolean {
  const shortMA = smaArray(closes, shortPeriod);
  const longMA = smaArray(closes, longPeriod);
  if (shortMA.length < lookback + 1 || longMA.length < lookback + 1) return false;
  const offset = shortMA.length - longMA.length;
  const currentShort = shortMA[shortMA.length - 1]!;
  const currentLong = longMA[longMA.length - 1]!;
  if (currentShort <= currentLong) return false;
  for (let i = 1; i <= lookback; i++) {
    const si = shortMA.length - 1 - i;
    const li = longMA.length - 1 - i;
    if (si < 0 || li < 0) continue;
    if (shortMA[si]! < longMA[li]!) return true;
  }
  return false;
}

export function deathCross(closes: number[], shortPeriod = 50, longPeriod = 200, lookback = 10): boolean {
  const shortMA = smaArray(closes, shortPeriod);
  const longMA = smaArray(closes, longPeriod);
  if (shortMA.length < lookback + 1 || longMA.length < lookback + 1) return false;
  const offset = shortMA.length - longMA.length;
  const currentShort = shortMA[shortMA.length - 1]!;
  const currentLong = longMA[longMA.length - 1]!;
  if (currentShort >= currentLong) return false;
  for (let i = 1; i <= lookback; i++) {
    const si = shortMA.length - 1 - i;
    const li = longMA.length - 1 - i;
    if (si < 0 || li < 0) continue;
    if (shortMA[si]! > longMA[li]!) return true;
  }
  return false;
}

// ── RSI ────────────────────────────────────────────────────────────────────

export function rsi(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i]! - closes[i - 1]!;
    if (d > 0) gains += d; else losses -= d;
  }
  let ag = gains / period, al = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i]! - closes[i - 1]!;
    ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
    al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
  }
  if (al === 0) return 100;
  return safeNum(100 - 100 / (1 + ag / al));
}

// ── MACD ───────────────────────────────────────────────────────────────────

export interface MACDResult {
  macd: number;
  signal: number;
  histogram: number;
  crossover: "bullish" | "bearish" | null;
  histogramRising: boolean;
}

export function macd(closes: number[], fast = 12, slow = 26, signalPeriod = 9): MACDResult | null {
  if (closes.length < slow + signalPeriod) return null;
  const fastEMA = emaArray(closes, fast);
  const slowEMA = emaArray(closes, slow);
  const macdLine: number[] = [];
  for (let i = 0; i < fastEMA.length; i++) {
    macdLine.push(fastEMA[i]! - slowEMA[i]!);
  }
  const signalLine = emaArray(macdLine, signalPeriod);
  if (signalLine.length < 2) return null;

  const m = macdLine[macdLine.length - 1]!;
  const s = signalLine[signalLine.length - 1]!;
  const h = m - s;
  const prevM = macdLine[macdLine.length - 2]!;
  const prevS = signalLine[signalLine.length - 2]!;
  const prevH = prevM - prevS;

  let crossover: "bullish" | "bearish" | null = null;
  if (m > s && prevM <= prevS) crossover = "bullish";
  else if (m < s && prevM >= prevS) crossover = "bearish";

  return {
    macd: safeNum(m) ?? 0,
    signal: safeNum(s) ?? 0,
    histogram: safeNum(h) ?? 0,
    crossover,
    histogramRising: h > prevH,
  };
}

// ── Rate of Change ─────────────────────────────────────────────────────────

export function roc(closes: number[], period: number): number | null {
  if (closes.length < period + 1 || period <= 0) return null;
  const prev = closes[closes.length - 1 - period]!;
  if (prev === 0) return null;
  return safeNum(((closes[closes.length - 1]! - prev) / prev) * 100);
}

// ── Momentum (return over N trading days) ──────────────────────────────────

export function momentum(closes: number[], days: number): number | null {
  return roc(closes, days);
}

// ── ADX, +DI, -DI ─────────────────────────────────────────────────────────

export interface ADXResult {
  adx: number;
  plusDI: number;
  minusDI: number;
}

export function adx(bars: OHLCVBar[], period = 14): ADXResult | null {
  if (bars.length < period * 2 + 1) return null;

  const trueRanges: number[] = [];
  const plusDMs: number[] = [];
  const minusDMs: number[] = [];

  for (let i = 1; i < bars.length; i++) {
    const curr = bars[i]!;
    const prev = bars[i - 1]!;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    trueRanges.push(tr);

    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    plusDMs.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDMs.push(downMove > upMove && downMove > 0 ? downMove : 0);
  }

  if (trueRanges.length < period * 2) return null;

  let smoothTR = trueRanges.slice(0, period).reduce((s, v) => s + v, 0);
  let smoothPlusDM = plusDMs.slice(0, period).reduce((s, v) => s + v, 0);
  let smoothMinusDM = minusDMs.slice(0, period).reduce((s, v) => s + v, 0);

  const dxValues: number[] = [];

  for (let i = period; i < trueRanges.length; i++) {
    smoothTR = smoothTR - smoothTR / period + trueRanges[i]!;
    smoothPlusDM = smoothPlusDM - smoothPlusDM / period + plusDMs[i]!;
    smoothMinusDM = smoothMinusDM - smoothMinusDM / period + minusDMs[i]!;

    const pdi = smoothTR > 0 ? (smoothPlusDM / smoothTR) * 100 : 0;
    const mdi = smoothTR > 0 ? (smoothMinusDM / smoothTR) * 100 : 0;
    const diSum = pdi + mdi;
    const dx = diSum > 0 ? (Math.abs(pdi - mdi) / diSum) * 100 : 0;
    dxValues.push(dx);
  }

  if (dxValues.length < period) return null;

  let adxVal = dxValues.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < dxValues.length; i++) {
    adxVal = (adxVal * (period - 1) + dxValues[i]!) / period;
  }

  const lastSmTR = smoothTR;
  const lastSmPDM = smoothPlusDM;
  const lastSmMDM = smoothMinusDM;
  const pDI = lastSmTR > 0 ? (lastSmPDM / lastSmTR) * 100 : 0;
  const mDI = lastSmTR > 0 ? (lastSmMDM / lastSmTR) * 100 : 0;

  return {
    adx: safeNum(adxVal) ?? 0,
    plusDI: safeNum(pDI) ?? 0,
    minusDI: safeNum(mDI) ?? 0,
  };
}

// ── ATR ────────────────────────────────────────────────────────────────────

export function atr(bars: OHLCVBar[], period = 14): number | null {
  if (bars.length < period + 1) return null;

  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const curr = bars[i]!;
    const prev = bars[i - 1]!;
    trs.push(Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    ));
  }

  let atrVal = trs.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atrVal = (atrVal * (period - 1) + trs[i]!) / period;
  }

  return safeNum(atrVal);
}

export function atrPercent(bars: OHLCVBar[], period = 14): number | null {
  const a = atr(bars, period);
  if (a == null) return null;
  const lastClose = bars[bars.length - 1]?.close;
  if (!lastClose || lastClose === 0) return null;
  return safeNum((a / lastClose) * 100);
}

// ── Bollinger Bands ────────────────────────────────────────────────────────

export interface BollingerBands {
  upper: number;
  middle: number;
  lower: number;
  width: number;
  percentB: number;
}

export function bollingerBands(closes: number[], period = 20, stdDevMult = 2): BollingerBands | null {
  if (closes.length < period) return null;
  const slice = closes.slice(-period);
  const mean = slice.reduce((s, v) => s + v, 0) / period;
  const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / period;
  const stdDev = Math.sqrt(variance);

  const upper = mean + stdDevMult * stdDev;
  const lower = mean - stdDevMult * stdDev;
  const current = closes[closes.length - 1]!;
  const width = mean > 0 ? ((upper - lower) / mean) * 100 : 0;
  const range = upper - lower;
  const percentB = range > 0 ? ((current - lower) / range) * 100 : 50;

  return {
    upper: safeNum(upper) ?? 0,
    middle: safeNum(mean) ?? 0,
    lower: safeNum(lower) ?? 0,
    width: safeNum(width) ?? 0,
    percentB: safeNum(percentB) ?? 50,
  };
}

// ── Realized Volatility ────────────────────────────────────────────────────

export function realizedVolatility(closes: number[], period = 20): number | null {
  if (closes.length < period + 1) return null;
  const slice = closes.slice(-(period + 1));
  const logReturns: number[] = [];
  for (let i = 1; i < slice.length; i++) {
    if (slice[i - 1]! <= 0) continue;
    logReturns.push(Math.log(slice[i]! / slice[i - 1]!));
  }
  if (logReturns.length < 2) return null;
  const mean = logReturns.reduce((s, v) => s + v, 0) / logReturns.length;
  const variance = logReturns.reduce((s, v) => s + (v - mean) ** 2, 0) / logReturns.length;
  return safeNum(Math.sqrt(variance * 252) * 100);
}

export function volatilityState(
  currentVol: number | null,
  longVol: number | null
): "expansion" | "contraction" | "normal" | null {
  if (currentVol == null || longVol == null || longVol === 0) return null;
  const ratio = currentVol / longVol;
  if (ratio > 1.3) return "expansion";
  if (ratio < 0.7) return "contraction";
  return "normal";
}

// ── Volume Indicators ──────────────────────────────────────────────────────

export function volumeRatio(bars: OHLCVBar[], period = 20): number | null {
  if (bars.length < period + 1) return null;
  const recent = bars.slice(-period - 1, -1);
  const avgVol = recent.reduce((s, b) => s + b.volume, 0) / recent.length;
  if (avgVol === 0) return null;
  return safeNum(bars[bars.length - 1]!.volume / avgVol);
}

export function volumeTrend(bars: OHLCVBar[], period = 20): number | null {
  if (bars.length < period * 2) return null;
  const recent = bars.slice(-period);
  const prior = bars.slice(-period * 2, -period);
  const recentAvg = recent.reduce((s, b) => s + b.volume, 0) / recent.length;
  const priorAvg = prior.reduce((s, b) => s + b.volume, 0) / prior.length;
  if (priorAvg === 0) return null;
  return safeNum(((recentAvg - priorAvg) / priorAvg) * 100);
}

export function breakoutVolumeConfirmation(bars: OHLCVBar[], period = 20, threshold = 1.5): boolean {
  const vr = volumeRatio(bars, period);
  return vr != null && vr >= threshold;
}

export function obv(bars: OHLCVBar[]): number | null {
  if (bars.length < 2) return null;
  let obvVal = 0;
  for (let i = 1; i < bars.length; i++) {
    if (bars[i]!.close > bars[i - 1]!.close) obvVal += bars[i]!.volume;
    else if (bars[i]!.close < bars[i - 1]!.close) obvVal -= bars[i]!.volume;
  }
  return safeNum(obvVal);
}

export function obvTrend(bars: OHLCVBar[], period = 20): "rising" | "falling" | "flat" | null {
  if (bars.length < period + 10) return null;
  let obv1 = 0, obv2 = 0;
  const mid = bars.length - period;
  for (let i = 1; i < bars.length; i++) {
    const delta = bars[i]!.close > bars[i - 1]!.close ? bars[i]!.volume
                : bars[i]!.close < bars[i - 1]!.close ? -bars[i]!.volume : 0;
    if (i < mid) obv1 += delta;
    else obv2 += delta;
  }
  const ratio = obv1 !== 0 ? (obv2 - obv1) / Math.abs(obv1) : 0;
  if (ratio > 0.1) return "rising";
  if (ratio < -0.1) return "falling";
  return "flat";
}

// ── Support & Resistance ───────────────────────────────────────────────────

export interface SwingPoint {
  index: number;
  price: number;
  type: "high" | "low";
}

export function findSwingHighs(bars: OHLCVBar[], lookback = 5, count = 5): SwingPoint[] {
  const points: SwingPoint[] = [];
  if (bars.length < lookback * 2 + 1) return points;
  for (let i = lookback; i < bars.length - lookback; i++) {
    let isHigh = true;
    for (let j = 1; j <= lookback; j++) {
      if (bars[i]!.high <= bars[i - j]!.high || bars[i]!.high <= bars[i + j]!.high) {
        isHigh = false;
        break;
      }
    }
    if (isHigh) points.push({ index: i, price: bars[i]!.high, type: "high" });
  }
  return points.slice(-count);
}

export function findSwingLows(bars: OHLCVBar[], lookback = 5, count = 5): SwingPoint[] {
  const points: SwingPoint[] = [];
  if (bars.length < lookback * 2 + 1) return points;
  for (let i = lookback; i < bars.length - lookback; i++) {
    let isLow = true;
    for (let j = 1; j <= lookback; j++) {
      if (bars[i]!.low >= bars[i - j]!.low || bars[i]!.low >= bars[i + j]!.low) {
        isLow = false;
        break;
      }
    }
    if (isLow) points.push({ index: i, price: bars[i]!.low, type: "low" });
  }
  return points.slice(-count);
}

export interface SupportResistance {
  nearestSupport: number | null;
  nearestResistance: number | null;
  high20: number;
  low20: number;
  high50: number;
  low50: number;
  high100: number;
  low100: number;
  isBreakout: boolean;
  isBreakdown: boolean;
  distanceToSupport: number | null;
  distanceToResistance: number | null;
}

export function supportResistance(bars: OHLCVBar[]): SupportResistance | null {
  if (bars.length < 20) return null;
  const current = bars[bars.length - 1]!.close;

  const high20 = Math.max(...bars.slice(-20).map(b => b.high));
  const low20 = Math.min(...bars.slice(-20).map(b => b.low));
  const high50 = Math.max(...bars.slice(-Math.min(50, bars.length)).map(b => b.high));
  const low50 = Math.min(...bars.slice(-Math.min(50, bars.length)).map(b => b.low));
  const high100 = Math.max(...bars.slice(-Math.min(100, bars.length)).map(b => b.high));
  const low100 = Math.min(...bars.slice(-Math.min(100, bars.length)).map(b => b.low));

  const swingHighs = findSwingHighs(bars, 3, 10);
  const swingLows = findSwingLows(bars, 3, 10);

  let nearestResistance: number | null = null;
  for (const sh of swingHighs.reverse()) {
    if (sh.price > current * 1.005) {
      nearestResistance = sh.price;
      break;
    }
  }

  let nearestSupport: number | null = null;
  for (const sl of swingLows.reverse()) {
    if (sl.price < current * 0.995) {
      nearestSupport = sl.price;
      break;
    }
  }

  const isBreakout = current > high20 * 0.995 && bars.length >= 21 &&
    bars[bars.length - 2]!.close <= high20 * 0.995;
  const isBreakdown = current < low20 * 1.005 && bars.length >= 21 &&
    bars[bars.length - 2]!.close >= low20 * 1.005;

  const distanceToSupport = nearestSupport != null && current > 0
    ? safeNum(((current - nearestSupport) / current) * 100) : null;
  const distanceToResistance = nearestResistance != null && current > 0
    ? safeNum(((nearestResistance - current) / current) * 100) : null;

  return {
    nearestSupport,
    nearestResistance,
    high20, low20, high50, low50, high100, low100,
    isBreakout, isBreakdown,
    distanceToSupport, distanceToResistance,
  };
}

// ── Full Indicator Computation ─────────────────────────────────────────────

export interface AllIndicators {
  sma20: number | null;
  sma30: number | null;
  sma50: number | null;
  sma100: number | null;
  sma200: number | null;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  sma50Slope: number | null;
  sma200Slope: number | null;
  goldenCross: boolean;
  deathCross: boolean;
  rsi14: number | null;
  macd: MACDResult | null;
  roc20: number | null;
  momentum1m: number | null;
  momentum3m: number | null;
  momentum6m: number | null;
  momentum12m: number | null;
  adx: ADXResult | null;
  atr14: number | null;
  atrPercent: number | null;
  bollingerBands: BollingerBands | null;
  realizedVol20: number | null;
  realizedVol60: number | null;
  volState: "expansion" | "contraction" | "normal" | null;
  volumeRatio: number | null;
  volumeTrend: number | null;
  breakoutVolume: boolean;
  obv: number | null;
  obvTrend: "rising" | "falling" | "flat" | null;
  supportResistance: SupportResistance | null;
  price: number;
}

export function computeAllIndicators(bars: OHLCVBar[]): AllIndicators | null {
  if (bars.length < 20) return null;

  const closes = bars.map(b => b.close);
  const price = closes[closes.length - 1]!;

  return {
    sma20: sma(closes, 20),
    sma30: sma(closes, 30),
    sma50: sma(closes, 50),
    sma100: sma(closes, 100),
    sma200: sma(closes, 200),
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    ema200: ema(closes, 200),
    sma50Slope: maSlope(closes, 50),
    sma200Slope: maSlope(closes, 200),
    goldenCross: goldenCross(closes),
    deathCross: deathCross(closes),
    rsi14: rsi(closes),
    macd: macd(closes),
    roc20: roc(closes, 20),
    momentum1m: momentum(closes, 22),
    momentum3m: momentum(closes, 66),
    momentum6m: momentum(closes, 132),
    momentum12m: closes.length >= 253 ? momentum(closes, 252) : null,
    adx: adx(bars),
    atr14: atr(bars),
    atrPercent: atrPercent(bars),
    bollingerBands: bollingerBands(closes),
    realizedVol20: realizedVolatility(closes, 20),
    realizedVol60: realizedVolatility(closes, 60),
    volState: volatilityState(
      realizedVolatility(closes, 20),
      realizedVolatility(closes, 60)
    ),
    volumeRatio: volumeRatio(bars),
    volumeTrend: volumeTrend(bars),
    breakoutVolume: breakoutVolumeConfirmation(bars),
    obv: obv(bars),
    obvTrend: obvTrend(bars),
    supportResistance: supportResistance(bars),
    price,
  };
}
