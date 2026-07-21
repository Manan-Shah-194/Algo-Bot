import { describe, it, expect } from "vitest";
import {
  computeCallAccuracy,
  computeCallAccuracyByType,
  classifyOutcome,
  computeCorrelation,
} from "../lib/performance/metrics";
import { round, avg, stdDev } from "../lib/performance/utils";
import type { EvaluatedRecommendation } from "../lib/performance/types";

function makeRec(overrides: Partial<EvaluatedRecommendation> = {}): EvaluatedRecommendation {
  return {
    id: 1,
    ticker: "RELIANCE",
    horizon: "medium",
    call: "Buy",
    combined_score: 70,
    confidence: 65,
    data_quality: 80,
    factor_scores: { technical: 70, fundamental: 65, valuation: 60, sentiment: 55, risk: 50 },
    recorded_at: "2025-01-01T00:00:00Z",
    price_at_rec: 100,
    price_after: 110,
    return_pct: 10,
    benchmark_return_pct: 5,
    relative_return_pct: 5,
    holding_days: 90,
    outcome: "success",
    ...overrides,
  };
}

describe("classifyOutcome", () => {
  it("Buy success when return > 2%", () => {
    expect(classifyOutcome("Buy", 5)).toBe("success");
  });
  it("Buy failure when return < -2%", () => {
    expect(classifyOutcome("Buy", -5)).toBe("failure");
  });
  it("Buy neutral within threshold", () => {
    expect(classifyOutcome("Buy", 1)).toBe("neutral");
  });
  it("Sell success when price dropped", () => {
    expect(classifyOutcome("Sell", -5)).toBe("success");
  });
  it("Sell failure when price rose", () => {
    expect(classifyOutcome("Sell", 5)).toBe("failure");
  });
  it("Hold success when price stable", () => {
    expect(classifyOutcome("Hold", 1)).toBe("success");
  });
  it("Hold failure when big drop", () => {
    expect(classifyOutcome("Hold", -10)).toBe("failure");
  });
  it("pending when return null", () => {
    expect(classifyOutcome("Buy", null)).toBe("pending");
  });
});

describe("computeCallAccuracy", () => {
  it("computes rates correctly", () => {
    const recs = [
      makeRec({ outcome: "success", return_pct: 10 }),
      makeRec({ outcome: "success", return_pct: 5 }),
      makeRec({ outcome: "failure", return_pct: -8 }),
      makeRec({ outcome: "neutral", return_pct: 1 }),
    ];
    const result = computeCallAccuracy(recs);
    expect(result.total).toBe(4);
    expect(result.success).toBe(2);
    expect(result.failure).toBe(1);
    expect(result.neutral).toBe(1);
    expect(result.success_rate).toBe(50);
    expect(result.failure_rate).toBe(25);
    expect(result.max_gain).toBe(10);
    expect(result.max_loss).toBe(-8);
  });

  it("handles empty array", () => {
    const result = computeCallAccuracy([]);
    expect(result.total).toBe(0);
    expect(result.success_rate).toBe(0);
  });

  it("excludes pending from rates", () => {
    const recs = [
      makeRec({ outcome: "success", return_pct: 10 }),
      makeRec({ outcome: "pending", return_pct: null }),
    ];
    const result = computeCallAccuracy(recs);
    expect(result.total).toBe(1);
    expect(result.pending).toBe(1);
    expect(result.success_rate).toBe(100);
  });
});

describe("computeCallAccuracyByType", () => {
  it("filters by call type", () => {
    const recs = [
      makeRec({ call: "Buy", outcome: "success" }),
      makeRec({ call: "Sell", outcome: "failure" }),
      makeRec({ call: "Buy", outcome: "failure" }),
    ];
    const buyResult = computeCallAccuracyByType(recs, "Buy");
    expect(buyResult.total).toBe(2);
    expect(buyResult.success).toBe(1);
  });
});

describe("computeCorrelation", () => {
  it("returns 1 for perfectly correlated data", () => {
    const xs = [1, 2, 3, 4, 5];
    const ys = [2, 4, 6, 8, 10];
    expect(computeCorrelation(xs, ys)).toBeCloseTo(1, 2);
  });
  it("returns -1 for inversely correlated data", () => {
    const xs = [1, 2, 3, 4, 5];
    const ys = [10, 8, 6, 4, 2];
    expect(computeCorrelation(xs, ys)).toBeCloseTo(-1, 2);
  });
  it("returns 0 for insufficient data", () => {
    expect(computeCorrelation([1, 2], [3, 4])).toBe(0);
  });
});

describe("utils", () => {
  it("round works", () => {
    expect(round(3.1415, 2)).toBe(3.14);
    expect(round(3.1415, 0)).toBe(3);
  });
  it("avg works", () => {
    expect(avg([10, 20, 30])).toBe(20);
    expect(avg([])).toBe(0);
  });
  it("stdDev works", () => {
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 2);
    expect(stdDev([])).toBe(0);
    expect(stdDev([5])).toBe(0);
  });
});
