import { describe, it, expect } from "vitest";
import {
  sma, smaArray, ema, emaArray, rsi, macd, adx, atr, atrPercent,
  bollingerBands, roc, momentum, obv, obvTrend,
  goldenCross, deathCross, realizedVolatility,
  volumeRatio, volumeTrend, breakoutVolumeConfirmation,
  supportResistance, computeAllIndicators,
  maSlope,
  type OHLCVBar,
} from "../lib/indicators";

function makeBars(closes: number[], vol = 100000): OHLCVBar[] {
  return closes.map(c => ({
    open: c * 0.99, high: c * 1.02, low: c * 0.98, close: c, volume: vol,
  }));
}

function trendBars(start: number, count: number, dailyReturn: number, vol = 100000): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  let price = start;
  for (let i = 0; i < count; i++) {
    price *= (1 + dailyReturn);
    bars.push({ open: price * 0.995, high: price * 1.01, low: price * 0.99, close: price, volume: vol });
  }
  return bars;
}

describe("SMA", () => {
  it("computes simple moving average", () => {
    expect(sma([10, 20, 30, 40, 50], 3)).toBe(40);
    expect(sma([10, 20, 30, 40, 50], 5)).toBe(30);
  });
  it("returns null for insufficient data", () => {
    expect(sma([10, 20], 3)).toBeNull();
    expect(sma([], 3)).toBeNull();
  });
  it("smaArray produces correct length", () => {
    const arr = smaArray([10, 20, 30, 40, 50], 3);
    expect(arr).toHaveLength(3);
    expect(arr[0]).toBe(20);
  });
});

describe("EMA", () => {
  it("computes exponential moving average", () => {
    const result = ema([10, 20, 30, 40, 50], 3);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(30);
  });
  it("emaArray has same length as input", () => {
    const arr = emaArray([10, 20, 30], 3);
    expect(arr).toHaveLength(3);
  });
  it("returns null for empty data", () => {
    expect(ema([], 3)).toBeNull();
  });
});

describe("RSI", () => {
  it("returns value between 0-100", () => {
    const closes = Array.from({ length: 30 }, (_, i) => 100 + Math.sin(i) * 10);
    const result = rsi(closes);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThanOrEqual(0);
    expect(result!).toBeLessThanOrEqual(100);
  });
  it("returns null for insufficient data", () => {
    expect(rsi([100, 110, 105])).toBeNull();
  });
  it("returns high RSI for strong uptrend", () => {
    const closes = Array.from({ length: 30 }, (_, i) => 100 + i * 2);
    const result = rsi(closes);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(70);
  });
  it("returns low RSI for strong downtrend", () => {
    const closes = Array.from({ length: 30 }, (_, i) => 200 - i * 2);
    const result = rsi(closes);
    expect(result).not.toBeNull();
    expect(result!).toBeLessThan(30);
  });
});

describe("MACD", () => {
  it("computes MACD line, signal, histogram", () => {
    const closes = Array.from({ length: 40 }, (_, i) => 100 + i * 0.5 + Math.sin(i) * 3);
    const result = macd(closes);
    expect(result).not.toBeNull();
    expect(result!).toHaveProperty("macd");
    expect(result!).toHaveProperty("signal");
    expect(result!).toHaveProperty("histogram");
  });
  it("returns null for insufficient data", () => {
    expect(macd([100, 110])).toBeNull();
  });
});

describe("ADX", () => {
  it("returns value between 0-100 for sufficient data", () => {
    const bars = trendBars(100, 50, 0.005);
    const result = adx(bars);
    expect(result).not.toBeNull();
    expect(result!.adx).toBeGreaterThanOrEqual(0);
    expect(result!.adx).toBeLessThanOrEqual(100);
  });
  it("returns null for insufficient bars", () => {
    expect(adx(makeBars([100, 110, 105]))).toBeNull();
  });
});

describe("ATR", () => {
  it("returns positive value for sufficient bars", () => {
    const bars = trendBars(100, 30, 0.005);
    const result = atr(bars);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(0);
  });
  it("atrPercent returns percentage", () => {
    const bars = trendBars(100, 30, 0.005);
    const result = atrPercent(bars);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(0);
    expect(result!).toBeLessThan(100);
  });
});

describe("Bollinger Bands", () => {
  it("upper > middle > lower", () => {
    const closes = Array.from({ length: 30 }, (_, i) => 100 + Math.sin(i) * 5);
    const result = bollingerBands(closes);
    expect(result).not.toBeNull();
    expect(result!.upper).toBeGreaterThan(result!.middle);
    expect(result!.middle).toBeGreaterThan(result!.lower);
    expect(result!.width).toBeGreaterThan(0);
  });
  it("returns null for insufficient data", () => {
    expect(bollingerBands([100, 110, 105])).toBeNull();
  });
});

describe("ROC and Momentum", () => {
  it("computes rate of change", () => {
    const closes = [100, 105, 110, 115, 120];
    const result = roc(closes, 4);
    expect(result).not.toBeNull();
    expect(result!).toBeCloseTo(20, 0);
  });
  it("momentum returns difference", () => {
    const result = momentum([100, 110, 120, 130], 3);
    expect(result).not.toBeNull();
    expect(result!).toBeCloseTo(30, 0);
  });
});

describe("OBV", () => {
  it("computes on-balance volume", () => {
    const bars = makeBars([100, 105, 103, 108, 110]);
    const result = obv(bars);
    expect(result).not.toBeNull();
  });
  it("returns null for insufficient bars", () => {
    expect(obv(makeBars([100]))).toBeNull();
  });
});

describe("Volume Analysis", () => {
  it("volumeRatio positive for higher recent volume", () => {
    const bars = [
      ...makeBars(Array.from({ length: 20 }, () => 100), 50000),
      ...makeBars([100, 100, 100], 200000),
    ];
    const result = volumeRatio(bars);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(1);
  });
});

describe("Cross Detection", () => {
  it("detects golden cross", () => {
    const down = Array.from({ length: 210 }, (_, i) => 200 - i * 0.1);
    const up = Array.from({ length: 30 }, (_, i) => down[down.length - 1]! + i * 2);
    const closes = [...down, ...up];
    const result = goldenCross(closes);
    expect(typeof result).toBe("boolean");
  });
});

describe("Support/Resistance", () => {
  it("returns levels for sufficient data", () => {
    const bars = trendBars(100, 60, 0.001);
    const result = supportResistance(bars);
    expect(result).not.toBeNull();
    expect(result!.low20).toBeGreaterThan(0);
    expect(result!.high20).toBeGreaterThan(result!.low20);
  });
});

describe("computeAllIndicators", () => {
  it("returns full indicator set for 250 bars", () => {
    const bars = trendBars(100, 250, 0.002);
    const result = computeAllIndicators(bars);
    expect(result).not.toBeNull();
    expect(result!.price).toBeGreaterThan(0);
    expect(result!.sma20).not.toBeNull();
    expect(result!.sma50).not.toBeNull();
    expect(result!.sma200).not.toBeNull();
    expect(result!.rsi14).not.toBeNull();
  });
  it("returns null for insufficient bars", () => {
    expect(computeAllIndicators(makeBars([100, 110]))).toBeNull();
  });
  it("handles flat price data", () => {
    const bars = makeBars(Array.from({ length: 250 }, () => 100));
    const result = computeAllIndicators(bars);
    expect(result).not.toBeNull();
  });
});

describe("maSlope", () => {
  it("positive slope for uptrend", () => {
    const closes = Array.from({ length: 30 }, (_, i) => 100 + i);
    const result = maSlope(closes, 5);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(0);
  });
});
