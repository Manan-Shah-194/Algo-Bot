import { describe, it, expect } from "vitest";
import { analyzeSwingBars } from "../lib/patterns/swing-scanner";
import { scoreShortSetup } from "../lib/short-selling";
import { isFnoEligible } from "../lib/short-selling/fno";
import { getUniverse } from "../lib/universe";
import { resolveYahoo } from "../lib/markets";
import type { Candle } from "../lib/data-providers/types";
import type { DetectedPattern } from "../lib/patterns/pattern-detector";
import type { MarketRegime } from "../lib/regime";
import type { SentimentResult } from "../lib/sentiment";

function makeUptrendBreakoutBars(count = 220): Candle[] {
  const baseTime = Math.floor(new Date("2025-06-01T09:30:00Z").getTime() / 1000);
  const bars: Candle[] = [];
  for (let i = 0; i < count; i++) {
    // Gentle rising trend with periodic dips to create higher highs & higher lows, finishing with a volume breakout
    const wave = Math.sin(i * 0.35) * 4;
    const base = 100 + i * 0.45 + wave;
    const isLast = i === count - 1;
    const close = isLast ? base + 8 : base;
    const open = isLast ? base + 1 : base - 0.6;
    bars.push({
      time: baseTime + i * 86400,
      open,
      high: Math.max(open, close) + 1.5,
      low: Math.min(open, close) - 1.5,
      close,
      volume: isLast ? 350_000 : 120_000,
    });
  }
  return bars;
}

function makeDowntrendBars(count = 220, crashLastDay = false): Candle[] {
  const baseTime = Math.floor(new Date("2025-06-01T09:30:00Z").getTime() / 1000);
  const bars: Candle[] = [];
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.35) * 3;
    const base = 260 - i * 0.55 + wave;
    const isLast = i === count - 1;
    const close = isLast ? (crashLastDay ? base * 0.92 : base * 0.982) : base;
    const open = isLast ? base * 1.005 : base + 0.6;
    bars.push({
      time: baseTime + i * 86400,
      open,
      high: Math.max(open, close) + 2.0,
      low: Math.min(open, close) - 1.0,
      close,
      volume: isLast ? 260_000 : 120_000,
    });
  }
  return bars;
}

const bullRegime: MarketRegime = {
  regime: "BULL",
  confidence: 80,
  trend_direction: "up",
  trend_strength: "strong",
  volatility_state: "normal",
  evidence: ["NIFTY above SMA 50 & SMA 200"],
};

const bearRegime: MarketRegime = {
  regime: "STRONG_BEAR",
  confidence: 85,
  trend_direction: "down",
  trend_strength: "strong",
  volatility_state: "normal",
  evidence: ["NIFTY below SMA 50 & SMA 200"],
};

const negNews: SentimentResult = {
  headlines: [
    { title: "SEBI probe and Q3 loss slump hit stock", sentiment: "negative", score: 85 },
  ],
  aggregate: { label: "negative", avgScore: 15, positive: 0, negative: 1, neutral: 0 },
};

const posNews: SentimentResult = {
  headlines: [
    { title: "Company wins record ₹5000 Cr defence order", sentiment: "positive", score: 85 },
  ],
  aggregate: { label: "positive", avgScore: 85, positive: 1, negative: 0, neutral: 0 },
};

describe("Swing Scanner (Phase 3)", () => {
  it("factors market regime and news sentiment into swing score", () => {
    const bars = makeUptrendBreakoutBars();
    const withBull = analyzeSwingBars("TCS", bars, { regime: bullRegime, sentiment: posNews });
    const withBear = analyzeSwingBars("TCS", bars, { regime: bearRegime, sentiment: negNews });

    expect(withBull).not.toBeNull();
    expect(withBear).not.toBeNull();
    expect(withBull!.setup_score).toBeGreaterThan(withBear!.setup_score);
    expect(withBull!.news_sentiment?.label).toBe("positive");
    expect(withBear!.status).not.toBe("confirmed");
    expect(withBear!.warnings.some(w => w.includes("Negative news"))).toBe(true);
  });

  it("flags downtrend stocks as watch / avoid-long rather than short recommendations", () => {
    const bars = makeDowntrendBars();
    const res = analyzeSwingBars("TEST", bars, { regime: bearRegime });
    expect(res).not.toBeNull();
    expect(res!.trend).toBe("downtrend");
    expect(res!.direction).toBe("watch");
    expect(res!.warnings.some(w => w.includes("not a long swing"))).toBe(true);
  });

  it("confirms volume-backed breakouts emerging out of sideways consolidation bases", () => {
    const baseTime = Math.floor(new Date("2025-06-01T09:30:00Z").getTime() / 1000);
    const bars: Candle[] = [];
    for (let i = 0; i < 220; i++) {
      // Sideways 200-bar range around 100 with flat swing highs/lows, then volume breakout
      const wave = Math.sin(i * 0.4) * 3;
      const base = 100 + wave;
      const isLast = i === 219;
      const close = isLast ? 108.5 : base;
      const open = isLast ? 102.5 : base - 0.3;
      bars.push({
        time: baseTime + i * 86400,
        open,
        high: isLast ? 109.2 : Math.max(open, close) + 1.0,
        low: isLast ? 102.0 : Math.min(open, close) - 1.0,
        close,
        volume: isLast ? 900_000 : 120_000,
      });
    }
    const res = analyzeSwingBars("TRIDENT", bars, { regime: bullRegime });
    expect(res).not.toBeNull();
    expect(res!.category).toBe("breakout");
    expect(res!.direction).toBe("long");
    expect(res!.status).toBe("confirmed");
    expect(res!.risk_reward).toBeGreaterThanOrEqual(1.8);
  });
});

describe("Short Selling Engine (Phase 3)", () => {
  it("correctly identifies F&O-eligible stocks vs intraday-only cash stocks", () => {
    expect(isFnoEligible("RELIANCE")).toBe(true);
    expect(isFnoEligible("RELIANCE.BO")).toBe(true);
    expect(isFnoEligible("tcs")).toBe(true);
    expect(isFnoEligible("SMALLCASHXYZ")).toBe(false);

    const bars = makeDowntrendBars();
    const cashShort = scoreShortSetup("SMALLCASHXYZ", bars, { regime: bearRegime });
    expect(cashShort).not.toBeNull();
    expect(cashShort!.is_fno).toBe(false);
    expect(cashShort!.warnings.some(w => w.includes("Non-F&O"))).toBe(true);
  });

  it("penalizes overextended -8% crash + oversold RSI instead of rewarding it", () => {
    const controlledBars = makeDowntrendBars(220, false);
    const crashedBars = makeDowntrendBars(220, true);
    const bearishPattern: DetectedPattern[] = [
      {
        ticker: "INFY",
        patternType: "Double Top",
        confidence: 80,
        targetPrice: 120,
        stopLoss: 170,
        breakoutPrice: 145,
        formedDate: "2026-12-08",
        daysToFormation: 20,
        status: "formed",
        direction: "bearish",
      },
    ];

    const controlled = scoreShortSetup("INFY", controlledBars, {
      patterns: bearishPattern,
      regime: bearRegime,
      sentiment: negNews,
    });
    const crashed = scoreShortSetup("INFY", crashedBars, {
      patterns: bearishPattern,
      regime: bearRegime,
      sentiment: negNews,
    });

    expect(controlled).not.toBeNull();
    expect(crashed).not.toBeNull();
    expect(crashed!.warnings.some(w => w.includes("Already down"))).toBe(true);
    expect(controlled!.short_score).toBeGreaterThan(crashed!.short_score);
    expect(controlled!.key_levels.stop_loss!).toBeGreaterThan(controlled!.ltp);
    expect(controlled!.key_levels.target!).toBeLessThan(controlled!.ltp);
  });

  it("penalizes short candidates when strong positive news creates squeeze risk", () => {
    const bars = makeDowntrendBars(220, false);
    const withNeg = scoreShortSetup("SBIN", bars, { regime: bearRegime, sentiment: negNews });
    const withPos = scoreShortSetup("SBIN", bars, { regime: bearRegime, sentiment: posNews });

    expect(withNeg).not.toBeNull();
    expect(withPos).not.toBeNull();
    expect(withNeg!.short_score).toBeGreaterThan(withPos!.short_score);
    expect(withPos!.warnings.some(w => w.includes("squeeze risk"))).toBe(true);
  });
});

describe("BSE & F&O Universe Options", () => {
  it("provides BSE Sensex, BSE 100, All BSE (.BO), and F&O universes", async () => {
    const [sensex, bse100, allBse, fno] = await Promise.all([
      getUniverse("bse_sensex"),
      getUniverse("bse100"),
      getUniverse("all_bse"),
      getUniverse("fno"),
    ]);

    expect(sensex.length).toBe(30);
    expect(sensex[0]).toMatch(/\.BO$/);
    expect(resolveYahoo(sensex[0]!)).toBe(sensex[0]);

    expect(bse100.length).toBeGreaterThanOrEqual(90);
    expect(bse100.every(s => s.endsWith(".BO"))).toBe(true);

    expect(allBse.length).toBeGreaterThan(200);
    expect(allBse.every(s => s.endsWith(".BO"))).toBe(true);

    expect(fno.length).toBeGreaterThan(150);
  });
});
