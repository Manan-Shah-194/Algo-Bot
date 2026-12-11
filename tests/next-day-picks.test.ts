import { describe, it, expect } from "vitest";
import {
  scoreStockVolumeSurge,
  scoreTechnicalConfluence,
  scoreNewsSentimentFactor,
  scoreMomentum,
  gradeBarOutcome,
  computeAccuracySummary,
  candleDateIST,
  getLastTradingDate,
  getTargetDate,
  isFinalizedAfter7PM,
  parseSecBhavdataCsv,
  computeSectorOutlooks,
  type PredictionRecord,
  type StockSignal,
} from "../lib/next-day-picks";
import type { Candle } from "../lib/data-providers/types";
import type { DetectedPattern } from "../lib/patterns/pattern-detector";
import type { SentimentResult } from "../lib/sentiment";

function makeCandles(count: number, start = 100, step = 0.8): Candle[] {
  const baseTime = Math.floor(new Date("2026-01-01T09:30:00Z").getTime() / 1000);
  return Array.from({ length: count }, (_, i) => {
    const close = start + i * step + Math.sin(i * 0.4) * 1.5;
    return {
      time: baseTime + i * 86400,
      open: close - 0.5,
      high: close + 1.5,
      low: close - 1.5,
      close,
      volume: 100_000 + i * 1000,
    };
  });
}

describe("scoreStockVolumeSurge", () => {
  it("rewards strong 20D volume surge aligned with bullish move", () => {
    const res = scoreStockVolumeSurge(2.8, 3.2, "bullish");
    expect(res.score).toBe(18);
    expect(res.signal).toContain("2.8x 20D");
  });

  it("rewards strong 20D volume surge aligned with bearish move", () => {
    const res = scoreStockVolumeSurge(2.6, -2.5, "bearish");
    expect(res.score).toBe(-18);
  });

  it("penalizes weak participation below 0.6x 20D average", () => {
    const bull = scoreStockVolumeSurge(0.45, 1.5, "bullish");
    const bear = scoreStockVolumeSurge(0.45, -1.5, "bearish");
    expect(bull.score).toBe(-6);
    expect(bear.score).toBe(6);
  });
});

describe("scoreTechnicalConfluence", () => {
  it("scores bullish uptrend candles + formed bullish chart pattern positively", () => {
    const candles = makeCandles(80, 100, 0.6);
    const patterns: DetectedPattern[] = [
      {
        ticker: "TCS",
        patternType: "Cup & Handle",
        confidence: 82,
        targetPrice: 170,
        stopLoss: 140,
        breakoutPrice: 152,
        formedDate: "2026-03-20",
        daysToFormation: 30,
        status: "formed",
        direction: "bullish",
      },
    ];
    const res = scoreTechnicalConfluence(candles, patterns, "bullish");
    expect(res.score).toBeGreaterThan(0);
    expect(res.snapshot.patterns).toContain("Cup & Handle (82%)");
    expect(res.snapshot.suggestedSlPrice).toBeLessThan(candles[candles.length - 1]!.close);
    expect(res.snapshot.suggestedTargetPrice).toBeGreaterThan(candles[candles.length - 1]!.close);
    expect(res.snapshot.suggestedTargetPct / res.snapshot.suggestedSlPct).toBeGreaterThanOrEqual(1.5);
  });

  it("scores bearish downtrend + formed bearish pattern negatively", () => {
    const candles = makeCandles(80, 200, -0.8);
    const patterns: DetectedPattern[] = [
      {
        ticker: "TEST",
        patternType: "Double Top",
        confidence: 78,
        targetPrice: 120,
        stopLoss: 150,
        breakoutPrice: 135,
        formedDate: "2026-03-20",
        daysToFormation: 25,
        status: "formed",
        direction: "bearish",
      },
    ];
    const res = scoreTechnicalConfluence(candles, patterns, "bearish");
    expect(res.score).toBeLessThan(0);
    expect(res.snapshot.patterns).toContain("Double Top (78%)");
  });
});

describe("scoreNewsSentimentFactor", () => {
  const posSentiment: SentimentResult = {
    headlines: [
      { title: "Company wins mega ₹2000 Cr order", sentiment: "positive", score: 85 },
      { title: "Brokerage upgrades target", sentiment: "positive", score: 75 },
    ],
    aggregate: { label: "positive", avgScore: 80, positive: 2, negative: 0, neutral: 0 },
  };

  it("boosts bullish setup when news is positive", () => {
    const res = scoreNewsSentimentFactor(posSentiment, "bullish");
    expect(res.score).toBe(16);
    expect(res.signal).toContain("Positive news catalyst");
    expect(res.summary.count).toBe(2);
  });

  it("flags conflicting positive news on a bearish candidate", () => {
    const res = scoreNewsSentimentFactor(posSentiment, "bearish");
    expect(res.score).toBe(16);
    expect(res.signal).toContain("Conflicting positive news");
  });

  it("handles null/empty news cleanly", () => {
    const res = scoreNewsSentimentFactor(null, "bullish");
    expect(res.score).toBe(0);
    expect(res.summary.count).toBe(0);
  });
});

describe("gradeBarOutcome & tracker helpers", () => {
  it("converts candle unix timestamp to IST YYYY-MM-DD", () => {
    // 2026-03-10 20:00:00 UTC is 2026-03-11 01:30:00 IST
    const ts = Math.floor(new Date("2026-03-10T20:00:00Z").getTime() / 1000);
    expect(candleDateIST(ts)).toBe("2026-03-11");
  });

  it("grades bullish target_hit and sl_hit accurately", () => {
    const pred = { direction: "bullish" as const, entry_price: 100, stop_loss_pct: 2, target_pct: 4 };
    expect(gradeBarOutcome(pred, { open: 100.5, high: 104.5, low: 99, close: 103 })).toEqual({
      status: "target_hit",
      actual_return_pct: 4,
    });
    expect(gradeBarOutcome(pred, { open: 99.5, high: 101, low: 97.5, close: 98.5 })).toEqual({
      status: "sl_hit",
      actual_return_pct: -2,
    });
    // Conservative same-bar tie-breaker: both SL and target hit without open gap above target -> sl_hit
    expect(gradeBarOutcome(pred, { open: 100, high: 105, low: 97, close: 104 })).toEqual({
      status: "sl_hit",
      actual_return_pct: -2,
    });
  });

  it("grades bearish target_hit, sl_hit, and close-to-close win", () => {
    const pred = { direction: "bearish" as const, entry_price: 100, stop_loss_pct: 2, target_pct: 4 };
    expect(gradeBarOutcome(pred, { open: 99.5, high: 100.5, low: 95.5, close: 96.5 })).toEqual({
      status: "target_hit",
      actual_return_pct: 4,
    });
    expect(gradeBarOutcome(pred, { open: 100.5, high: 102.5, low: 99, close: 101 })).toEqual({
      status: "sl_hit",
      actual_return_pct: -2,
    });
    // Modest close-to-close bearish win (<50% of 4% target)
    expect(gradeBarOutcome(pred, { open: 100, high: 101, low: 98.4, close: 98.5 })).toEqual({
      status: "win",
      actual_return_pct: 1.5,
    });
  });

  it("grades partial_hit (>=50% of target reached without SL) and live active state", () => {
    const bull = { direction: "bullish" as const, entry_price: 100, stop_loss_pct: 2, target_pct: 4 };
    // High reached 102.5 (+2.5%, which is >=50% of 4% target) and closed at 101.8 -> partial_hit
    expect(gradeBarOutcome(bull, { open: 100.2, high: 102.5, low: 99.5, close: 101.8 }, true)).toEqual({
      status: "partial_hit",
      actual_return_pct: 1.8,
    });
    // Live session trading between SL and 50% target -> active
    expect(gradeBarOutcome(bull, { open: 100.2, high: 101.0, low: 99.5, close: 100.7 }, true)).toEqual({
      status: "active",
      actual_return_pct: 0.7,
    });

    const bear = { direction: "bearish" as const, entry_price: 100, stop_loss_pct: 2, target_pct: 4 };
    // Bearish low reached 97.5 (-2.5%, >=50% of 4% drop target) -> partial_hit
    expect(gradeBarOutcome(bear, { open: 99.8, high: 100.5, low: 97.5, close: 98.2 }, true)).toEqual({
      status: "partial_hit",
      actual_return_pct: 1.8,
    });
  });

  it("computes accuracy summary statistics", () => {
    const base: Omit<PredictionRecord, "id" | "status" | "actual_return_pct"> = {
      target_date: "2026-03-11",
      data_from_date: "2026-03-10",
      symbol: "TCS",
      direction: "bullish",
      conviction: "high",
      entry_price: 100,
      stop_loss_pct: 2,
      target_pct: 4,
      expected_mid_pct: 2.5,
      confidence: 80,
      model_source: "gemini",
      factors_json: "{}",
      actual_open: null,
      actual_high: null,
      actual_low: null,
      actual_close: null,
      graded_at: null,
      created_at: "2026-03-10",
    };
    const stats = computeAccuracySummary([
      { ...base, id: 1, status: "target_hit", actual_return_pct: 4 },
      { ...base, id: 2, status: "win", actual_return_pct: 1.5 },
      { ...base, id: 3, status: "sl_hit", actual_return_pct: -2 },
      { ...base, id: 4, status: "pending", actual_return_pct: null },
    ]);
    expect(stats.total_predictions).toBe(4);
    expect(stats.graded_count).toBe(3);
    expect(stats.pending_count).toBe(1);
    expect(stats.wins).toBe(2);
    expect(stats.losses).toBe(1);
    expect(stats.target_hits).toBe(1);
    expect(stats.sl_hits).toBe(1);
    expect(stats.win_rate_pct).toBe(66.7);
    expect(stats.avg_return_pct).toBe(1.17);
  });
});

describe("IST trading date & NSE CSV parser", () => {
  it("returns tomorrow as target date after 15:35 IST market close", () => {
    const afterClose = new Date("2026-12-08T16:49:00+05:30");
    expect(getLastTradingDate(afterClose)).toBe("2026-12-08");
    expect(getTargetDate(afterClose)).toBe("2026-12-09");
  });

  it("returns today during market hours and previous trading day before 9:15 IST", () => {
    const midday = new Date("2026-12-08T11:30:00+05:30");
    expect(getLastTradingDate(midday)).toBe("2026-12-08");
    expect(getTargetDate(midday)).toBe("2026-12-08");

    const preMarket = new Date("2026-12-08T08:30:00+05:30");
    expect(getLastTradingDate(preMarket)).toBe("2026-12-07");
    expect(getTargetDate(preMarket)).toBe("2026-12-08");
  });

  it("parses NSE sec_bhavdata_full CSV into bhavcopy and delivery entries", () => {
    const csv = [
      "SYMBOL, SERIES, DATE1, PREV_CLOSE, OPEN_PRICE, HIGH_PRICE, LOW_PRICE, LAST_PRICE, CLOSE_PRICE, AVG_PRICE, TTL_TRD_QNTY, TURNOVER_LACS, NO_OF_TRADES, DELIV_QTY, DELIV_PER",
      "RELIANCE, EQ, 08-Dec-2026, 1280, 1285, 1310, 1282, 1305, 1304, 1298, 5000000, 64900, 120000, 2900000, 58.00",
      "TCS, EQ, 08-Dec-2026, 4000, 4010, 4050, 3990, 4040, 4040, 4020, 1000000, 40200, 50000, 650000, 65.00",
    ].join("\n");
    const parsed = parseSecBhavdataCsv(csv);
    expect(parsed.bhav).toHaveLength(2);
    expect(parsed.bhav[0]!.symbol).toBe("RELIANCE");
    expect(parsed.bhav[0]!.close).toBe(1304);
    expect(parsed.bhav[0]!.changePct).toBeCloseTo(1.875, 2);
    expect(parsed.delivery).toHaveLength(2);
    expect(parsed.delivery[0]!.deliveryPct).toBe(58);
  });
});

describe("computeSectorOutlooks", () => {
  const makeSig = (symbol: string, changePct: number, closeStrength: number, totalScore: number, volumeSurge = 1.6): StockSignal => ({
    symbol,
    close: 1000,
    prevClose: 980,
    changePct,
    open: 985,
    high: 1005,
    low: 980,
    volume: 1_000_000,
    closeStrength,
    bodyPct: 75,
    upperWickPct: 10,
    lowerWickPct: 15,
    deliveryPct: 60,
    volumeSurge,
    factors: {
      closing_pattern: { score: 20, signal: "" },
      delivery: { score: 10, signal: "" },
      volume: { score: 10, signal: "" },
      momentum: { score: 12, signal: "" },
      candle: { score: 10, signal: "" },
      institutional: { score: 0, signal: "" },
      historical: { score: 10, signal: "" },
      technicals_patterns: { score: 10, signal: "" },
      news: { score: 0, signal: "" },
    },
    totalScore,
    direction: totalScore >= 0 ? "bullish" : "bearish",
    confidence: 75,
    historyConfirmed: true,
    reasons: [],
    bulkDeals: [],
    blockDeals: [],
  });

  it("ranks bullish rising sectors above weak sectors", () => {
    const sectors = computeSectorOutlooks([
      makeSig("TCS", 2.8, 90, 62, 2.1),
      makeSig("INFY", 2.1, 85, 54, 1.8),
      makeSig("WIPRO", 1.5, 80, 40, 1.5),
      makeSig("TATASTEEL", -2.4, 15, -55, 1.9),
      makeSig("JSWSTEEL", -1.9, 20, -45, 1.7),
    ]);

    expect(sectors.length).toBe(2);
    expect(sectors[0]!.sector).toBe("IT");
    expect(sectors[0]!.direction).toBe("bullish");
    expect(sectors[0]!.advancing).toBe(3);
    expect(sectors[0]!.top_movers[0]!.symbol).toBe("TCS");

    expect(sectors[1]!.sector).toBe("Metals & Mining");
    expect(sectors[1]!.direction).toBe("bearish");
  });
});

describe("anti-exhaustion momentum & 1-day BTST risk bounds", () => {
  it("rewards sweet-spot momentum and penalizes >6.2% spike/crash exhaustion", () => {
    const sweetBull = scoreMomentum(2.6);
    const exhaustedBull = scoreMomentum(8.4);
    expect(sweetBull.score).toBeGreaterThan(10);
    expect(exhaustedBull.score).toBeLessThan(0);

    const sweetBear = scoreMomentum(-2.6);
    const exhaustedBear = scoreMomentum(-8.4);
    expect(sweetBear.score).toBeLessThan(-10);
    expect(exhaustedBear.score).toBeGreaterThan(0);
  });

  it("caps 1-day suggested targets and stop losses to realistic BTST ranges", () => {
    const candles = makeCandles(90, 100, 0.9);
    const res = scoreTechnicalConfluence(candles, [], "bullish");
    expect(res.snapshot.suggestedSlPct).toBeGreaterThanOrEqual(1.0);
    expect(res.snapshot.suggestedSlPct).toBeLessThanOrEqual(2.5);
    expect(res.snapshot.suggestedTargetPct).toBeGreaterThanOrEqual(1.8);
    expect(res.snapshot.suggestedTargetPct).toBeLessThanOrEqual(4.9);
  });

  it("identifies pre-7PM IST locked previews vs finalized post-7PM IST locks", () => {
    // 15:46 IST on 2026-12-09 = 10:16 UTC -> NOT finalized after 7 PM IST yet
    expect(isFinalizedAfter7PM("2026-12-09 10:16:00", "2026-12-09")).toBe(false);
    // 19:01 IST on 2026-12-09 = 13:31 UTC -> finalized after 7 PM IST
    expect(isFinalizedAfter7PM("2026-12-09 13:31:00", "2026-12-09")).toBe(true);
  });
});
