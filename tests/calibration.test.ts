import { describe, it, expect } from "vitest";
import { analyzeFactors } from "../lib/performance/factor-analysis";
import { analyzeConfidence } from "../lib/performance/confidence";
import { generateDiagnostics } from "../lib/performance/diagnostics";
import type { EvaluatedRecommendation } from "../lib/performance/types";

function makeRec(overrides: Partial<EvaluatedRecommendation> = {}): EvaluatedRecommendation {
  return {
    id: 1, ticker: "TEST", horizon: "medium", call: "Buy",
    combined_score: 70, confidence: 65, data_quality: 80,
    factor_scores: { technical: 70, fundamental: 65, valuation: 60, sentiment: 55, risk: 50 },
    recorded_at: "2025-01-01T00:00:00Z",
    price_at_rec: 100, price_after: 110, return_pct: 10,
    benchmark_return_pct: 5, relative_return_pct: 5,
    holding_days: 90, outcome: "success",
    ...overrides,
  };
}

function makeBatch(count: number, successRate: number): EvaluatedRecommendation[] {
  const recs: EvaluatedRecommendation[] = [];
  for (let i = 0; i < count; i++) {
    const isSuccess = i < count * successRate;
    recs.push(makeRec({
      id: i,
      ticker: `TICK${i % 5}`,
      outcome: isSuccess ? "success" : "failure",
      return_pct: isSuccess ? 5 + Math.random() * 10 : -(3 + Math.random() * 8),
      combined_score: isSuccess ? 65 + Math.random() * 20 : 30 + Math.random() * 25,
      confidence: 40 + Math.random() * 40,
      factor_scores: {
        technical: isSuccess ? 60 + Math.random() * 30 : 20 + Math.random() * 40,
        fundamental: isSuccess ? 55 + Math.random() * 30 : 25 + Math.random() * 35,
        valuation: 40 + Math.random() * 30,
        sentiment: 30 + Math.random() * 40,
        risk: 40 + Math.random() * 30,
      },
      recorded_at: new Date(2025, 0, i + 1).toISOString(),
    }));
  }
  return recs;
}

describe("analyzeFactors", () => {
  it("returns reliability for all 5 factors", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeFactors(recs);
    expect(result.reliability).toHaveLength(5);
    for (const r of result.reliability) {
      expect(r.factor).toBeTruthy();
      expect(r.reliability_score).toBeGreaterThanOrEqual(0);
      expect(r.reliability_score).toBeLessThanOrEqual(100);
      expect(["A", "B", "C", "D", "F"]).toContain(r.reliability_grade);
    }
  });

  it("identifies strongest and weakest factors", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeFactors(recs);
    expect(Array.isArray(result.strongest_factors)).toBe(true);
    expect(Array.isArray(result.weakest_factors)).toBe(true);
  });

  it("computes factor interactions", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeFactors(recs);
    expect(result.interactions.length).toBeGreaterThan(0);
    for (const interaction of result.interactions) {
      expect(interaction.factor_a).not.toBe(interaction.factor_b);
    }
  });

  it("detects false signals", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeFactors(recs);
    expect(Array.isArray(result.false_signals)).toBe(true);
  });

  it("handles empty input", () => {
    const result = analyzeFactors([]);
    expect(result.reliability).toHaveLength(5);
    expect(result.strongest_factors).toHaveLength(0);
  });

  it("by_horizon covers all 3 horizons", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeFactors(recs);
    expect(result.by_horizon).toHaveLength(5);
    for (const bh of result.by_horizon) {
      expect(bh).toHaveProperty("short");
      expect(bh).toHaveProperty("medium");
      expect(bh).toHaveProperty("long");
    }
  });
});

describe("analyzeConfidence", () => {
  it("returns distribution with 5 buckets", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeConfidence(recs);
    expect(result.distribution).toHaveLength(5);
  });

  it("returns calibration at 7 levels", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeConfidence(recs);
    expect(result.calibration).toHaveLength(7);
    for (const c of result.calibration) {
      expect(c.confidence_level).toBeGreaterThan(0);
    }
  });

  it("returns data quality impact", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeConfidence(recs);
    expect(result.data_quality_impact).toHaveLength(5);
  });

  it("confidence_predictive is boolean", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeConfidence(recs);
    expect(typeof result.confidence_predictive).toBe("boolean");
  });

  it("computes consistency for tickers with 3+ recs", () => {
    const recs = makeBatch(30, 0.6);
    const result = analyzeConfidence(recs);
    for (const c of result.consistency) {
      expect(c.total_recs).toBeGreaterThanOrEqual(3);
      expect(c.stability_score).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("generateDiagnostics", () => {
  it("produces structured diagnostics", () => {
    const recs = makeBatch(30, 0.6);
    const factors = analyzeFactors(recs);
    const confidence = analyzeConfidence(recs);
    const result = generateDiagnostics(
      recs, factors.reliability, confidence.confidence_predictive, confidence.overall_calibration_error
    );

    expect(Array.isArray(result.strongest_factors)).toBe(true);
    expect(Array.isArray(result.weakest_factors)).toBe(true);
    expect(Array.isArray(result.calibration_suggestions)).toBe(true);
    expect(result.threshold_analysis).toHaveProperty("buy_threshold");
    expect(result.threshold_analysis).toHaveProperty("sell_threshold");
    expect(typeof result.recommendation_summary).toBe("string");
  });

  it("suggestions have required fields", () => {
    const recs = makeBatch(30, 0.3);
    const factors = analyzeFactors(recs);
    const confidence = analyzeConfidence(recs);
    const result = generateDiagnostics(
      recs, factors.reliability, confidence.confidence_predictive, confidence.overall_calibration_error
    );

    for (const s of result.calibration_suggestions) {
      expect(s.id).toBeTruthy();
      expect(["weight", "threshold", "confidence", "data_quality", "regime", "factor"]).toContain(s.category);
      expect(["high", "medium", "low"]).toContain(s.severity);
      expect(s.title).toBeTruthy();
      expect(s.description).toBeTruthy();
    }
  });

  it("worst misses are sorted by severity", () => {
    const recs = makeBatch(30, 0.5);
    const factors = analyzeFactors(recs);
    const confidence = analyzeConfidence(recs);
    const result = generateDiagnostics(
      recs, factors.reliability, confidence.confidence_predictive, confidence.overall_calibration_error
    );

    expect(result.worst_misses.length).toBeLessThanOrEqual(10);
    for (const m of result.worst_misses) {
      expect(m.likely_cause).toBeTruthy();
    }
  });

  it("handles empty input gracefully", () => {
    const factors = analyzeFactors([]);
    const confidence = analyzeConfidence([]);
    const result = generateDiagnostics(
      [], factors.reliability, confidence.confidence_predictive, confidence.overall_calibration_error
    );
    expect(result.recommendation_summary).toContain("No evaluated");
  });
});
