import { getProvider } from "@/lib/data-providers";
import type { Candle } from "@/lib/data-providers/types";

// ── Types ───────────────────────────────────────────────────────────────────

export interface IchimokuData {
  tenkan: number[];
  kijun: number[];
  senkouA: number[];
  senkouB: number[];
  chikou: number[];
}

export interface CloudInterpretation {
  cloudColor: "green" | "red";
  pricePosition: "above" | "below" | "inside";
  cloudStrength: "strong" | "moderate" | "weak";
  summary: string;
}

export interface IchimokuSignal {
  type: string;
  direction: "bullish" | "bearish";
  strength: "strong" | "moderate" | "weak";
  description: string;
}

export interface IchimokuSR {
  support: number;
  resistance: number;
  dynamicSupport: number;
  dynamicResistance: number;
  strength: "strong" | "moderate" | "weak";
}

export interface IchimokuStatus {
  data: IchimokuData;
  cloud: CloudInterpretation;
  signals: IchimokuSignal[];
  sr: IchimokuSR;
  latestValues: {
    tenkan: number;
    kijun: number;
    senkouA: number;
    senkouB: number;
    chikou: number;
    close: number;
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function periodHighLow(highs: number[], lows: number[], end: number, period: number): { high: number; low: number } {
  const start = Math.max(0, end - period + 1);
  let high = -Infinity;
  let low = Infinity;
  for (let i = start; i <= end; i++) {
    if (highs[i] > high) high = highs[i];
    if (lows[i] < low) low = lows[i];
  }
  return { high, low };
}

// ── Core Calculation ────────────────────────────────────────────────────────

export function calculateIchimoku(
  closes: number[],
  highs: number[],
  lows: number[]
): IchimokuData {
  const len = closes.length;
  const tenkan: number[] = [];
  const kijun: number[] = [];
  const senkouA: number[] = [];
  const senkouB: number[] = [];
  const chikou: number[] = [];

  for (let i = 0; i < len; i++) {
    // Tenkan-sen (9-period)
    if (i >= 8) {
      const hl = periodHighLow(highs, lows, i, 9);
      tenkan.push(round2((hl.high + hl.low) / 2));
    } else {
      tenkan.push(closes[i]);
    }

    // Kijun-sen (26-period)
    if (i >= 25) {
      const hl = periodHighLow(highs, lows, i, 26);
      kijun.push(round2((hl.high + hl.low) / 2));
    } else {
      kijun.push(closes[i]);
    }

    // Senkou Span A: (Tenkan + Kijun) / 2, plotted 26 periods ahead
    const sa = round2((tenkan[tenkan.length - 1] + kijun[kijun.length - 1]) / 2);
    senkouA.push(sa);

    // Senkou Span B: 52-period high+low / 2, plotted 26 periods ahead
    if (i >= 51) {
      const hl = periodHighLow(highs, lows, i, 52);
      senkouB.push(round2((hl.high + hl.low) / 2));
    } else {
      senkouB.push(closes[i]);
    }

    // Chikou Span: close plotted 26 periods back
    chikou.push(closes[i]);
  }

  return { tenkan, kijun, senkouA, senkouB, chikou };
}

// ── Cloud Interpretation ────────────────────────────────────────────────────

export function interpretCloud(
  data: IchimokuData,
  closes: number[]
): CloudInterpretation {
  const len = closes.length;
  const lastA = data.senkouA[len - 1];
  const lastB = data.senkouB[len - 1];
  const lastClose = closes[len - 1];

  const cloudColor: "green" | "red" = lastA > lastB ? "green" : "red";

  const cloudTop = Math.max(lastA, lastB);
  const cloudBottom = Math.min(lastA, lastB);

  let pricePosition: "above" | "below" | "inside";
  if (lastClose > cloudTop) pricePosition = "above";
  else if (lastClose < cloudBottom) pricePosition = "below";
  else pricePosition = "inside";

  const thickness = ((cloudTop - cloudBottom) / lastClose) * 100;
  let cloudStrength: "strong" | "moderate" | "weak";
  if (thickness > 3) cloudStrength = "strong";
  else if (thickness > 1) cloudStrength = "moderate";
  else cloudStrength = "weak";

  const summaries: Record<string, string> = {
    "above-green": "Strong bullish trend. Price above green cloud — cloud acts as support.",
    "above-red": "Bullish but weakening. Price above red cloud — trend may reverse.",
    "below-red": "Strong bearish trend. Price below red cloud — cloud acts as resistance.",
    "below-green": "Bearish but may reverse. Price below green cloud.",
    "inside-green": "Neutral/consolidating within bullish cloud.",
    "inside-red": "Neutral/consolidating within bearish cloud.",
  };

  return {
    cloudColor,
    pricePosition,
    cloudStrength,
    summary: summaries[`${pricePosition}-${cloudColor}`] || "Neutral trend.",
  };
}

// ── Signal Generation ───────────────────────────────────────────────────────

export function generateSignals(
  data: IchimokuData,
  closes: number[]
): IchimokuSignal[] {
  const signals: IchimokuSignal[] = [];
  const len = closes.length;
  if (len < 3) return signals;

  const t = data.tenkan;
  const k = data.kijun;

  // TK Cross
  const prevT = t[len - 2];
  const prevK = k[len - 2];
  const currT = t[len - 1];
  const currK = k[len - 1];

  if (prevT <= prevK && currT > currK) {
    const cloudTop = Math.max(data.senkouA[len - 1], data.senkouB[len - 1]);
    signals.push({
      type: "Golden Cross",
      direction: "bullish",
      strength: closes[len - 1] > cloudTop ? "strong" : "moderate",
      description: "Tenkan crossed above Kijun — bullish momentum signal.",
    });
  }

  if (prevT >= prevK && currT < currK) {
    const cloudBottom = Math.min(data.senkouA[len - 1], data.senkouB[len - 1]);
    signals.push({
      type: "Death Cross",
      direction: "bearish",
      strength: closes[len - 1] < cloudBottom ? "strong" : "moderate",
      description: "Tenkan crossed below Kijun — bearish momentum signal.",
    });
  }

  // Cloud breakout
  const cloudTop = Math.max(data.senkouA[len - 1], data.senkouB[len - 1]);
  const cloudBottom = Math.min(data.senkouA[len - 1], data.senkouB[len - 1]);
  const prevClose = closes[len - 2];
  const currClose = closes[len - 1];

  if (prevClose <= cloudTop && currClose > cloudTop) {
    signals.push({
      type: "Cloud Breakout Up",
      direction: "bullish",
      strength: "strong",
      description: "Price broke above the Ichimoku cloud — new uptrend likely.",
    });
  }

  if (prevClose >= cloudBottom && currClose < cloudBottom) {
    signals.push({
      type: "Cloud Breakout Down",
      direction: "bearish",
      strength: "strong",
      description: "Price broke below the Ichimoku cloud — new downtrend likely.",
    });
  }

  // Chikou confirmation
  if (len > 26) {
    const chikouValue = closes[len - 1];
    const priceAtChikou = closes[len - 27];
    if (chikouValue > priceAtChikou) {
      signals.push({
        type: "Chikou Bullish",
        direction: "bullish",
        strength: "moderate",
        description: "Lagging span above price from 26 periods ago — bullish confirmation.",
      });
    } else {
      signals.push({
        type: "Chikou Bearish",
        direction: "bearish",
        strength: "moderate",
        description: "Lagging span below price from 26 periods ago — bearish confirmation.",
      });
    }
  }

  return signals;
}

// ── Support/Resistance ──────────────────────────────────────────────────────

export function getSupportResistance(
  data: IchimokuData,
  closes: number[]
): IchimokuSR {
  const len = closes.length;
  const lastA = data.senkouA[len - 1];
  const lastB = data.senkouB[len - 1];
  const cloudTop = Math.max(lastA, lastB);
  const cloudBottom = Math.min(lastA, lastB);
  const thickness = ((cloudTop - cloudBottom) / closes[len - 1]) * 100;

  return {
    support: round2(lastB),
    resistance: round2(lastA),
    dynamicSupport: round2(cloudBottom),
    dynamicResistance: round2(cloudTop),
    strength: thickness > 3 ? "strong" : thickness > 1 ? "moderate" : "weak",
  };
}

// ── Ticker Convenience ──────────────────────────────────────────────────────

export async function getIchimokuStatus(ticker: string): Promise<IchimokuStatus> {
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "6mo");
  if (candles.length < 52) throw new Error("Need at least 52 candles for Ichimoku");

  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);

  const data = calculateIchimoku(closes, highs, lows);
  const cloud = interpretCloud(data, closes);
  const signals = generateSignals(data, closes);
  const sr = getSupportResistance(data, closes);

  const len = closes.length;
  return {
    data,
    cloud,
    signals,
    sr,
    latestValues: {
      tenkan: data.tenkan[len - 1],
      kijun: data.kijun[len - 1],
      senkouA: data.senkouA[len - 1],
      senkouB: data.senkouB[len - 1],
      chikou: data.chikou[len - 1],
      close: closes[len - 1],
    },
  };
}
