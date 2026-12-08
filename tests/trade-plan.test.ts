import { describe, it, expect } from "vitest";
import { generateTradePlan } from "../lib/trade-plan";
import type { ScoringResult } from "../lib/scoring";

function makeScoringResult(setupOverrides: Record<string, unknown> = {}, rOverrides: Record<string, unknown> = {}): ScoringResult {
  const setup = {
    trend_alignment: "UP",
    trend_score: 65,
    momentum_score: 55,
    support_distance_pct: 4,
    resistance_distance_pct: 5,
    atr_position: "MID_RANGE",
    breakout_state: "NONE",
    pullback_quality: "NONE",
    volume_state: "CONFIRMING",
    volatility_state: "NORMAL",
    regime_aligned: true,
    rs_confirmed: true,
    price: 1000,
    atr: 25,
    nearest_support: 960,
    nearest_resistance: 1050,
    ...setupOverrides,
  };

  return {
    ticker: "TEST",
    factors: {
      technical: { score: 65, available: true, strengths: [], weaknesses: [] },
      fundamental: { score: 55, available: true, strengths: [], weaknesses: [] },
      valuation: { score: 50, available: true, strengths: [], weaknesses: [] },
      sentiment: { score: 60, available: true, strengths: [], weaknesses: [] },
      risk: { score: 55, available: true, strengths: [], weaknesses: [] },
    },
    horizons: {
      short: { horizon: "short", combined_score: 65, call: "Buy", confidence: 60, weights: {} },
      medium: { horizon: "medium", combined_score: 60, call: "Hold", confidence: 55, weights: {} },
      long: { horizon: "long", combined_score: 55, call: "Hold", confidence: 50, weights: {} },
    },
    data_quality: 80,
    reasoning: "",
    details: { p_up: 0.5, p_nu: 0.3, p_dn: 0.2, scenario_score: 60, sentiment_label: "neutral", news_count: 5, positive: 2, negative: 1, neutral: 2 },
    sentiment_headlines: [],
    technical_details: { trend_score: 65, momentum_score: 55, volume_score: 60, volatility_score: 50, rs_score: 55 } as any,
    market_context: { regime: "BULL", regime_score: 65 } as any,
    relative_strength: { classification: "IMPROVING", score: 60 } as any,
    indicators: {
      price: 1000, atr14: 25, rsi14: 55,
      supportResistance: {
        support: 950, resistance: 1050, nearestSupport: 960, nearestResistance: 1050,
        distanceToSupport: 4, distanceToResistance: 5, high20: 1030, high50: 1060, isBreakout: false,
      },
    } as any,
    entry_readiness: { entry_score: 65, confidence: 60, entry_bias: "FAVORABLE", trade_setup: setup } as any,
    ...rOverrides,
  } as ScoringResult;
}

describe("generateTradePlan", () => {
  it("returns a plan with all required fields", () => {
    const plan = generateTradePlan(makeScoringResult());
    expect(plan).not.toBeNull();
    expect(plan!.entry_zone.low).toBeGreaterThan(0);
    expect(plan!.entry_zone.high).toBeGreaterThan(plan!.entry_zone.low);
    expect(plan!.stop_loss.price).toBeGreaterThan(0);
    expect(plan!.stop_loss.price).toBeLessThan(plan!.entry_zone.low);
    expect(plan!.targets.length).toBeGreaterThanOrEqual(1);
    expect(plan!.risk_reward_ratio).toBeGreaterThan(0);
    expect(plan!.confidence).toBeGreaterThanOrEqual(0);
    expect(plan!.confidence).toBeLessThanOrEqual(100);
  });

  it("returns null when no trade_setup", () => {
    const r = makeScoringResult();
    (r as any).entry_readiness = undefined;
    expect(generateTradePlan(r)).toBeNull();
  });

  it("returns null when price is null", () => {
    const plan = generateTradePlan(makeScoringResult({ price: null }));
    expect(plan).toBeNull();
  });

  it("returns null when atr is null", () => {
    const plan = generateTradePlan(makeScoringResult({ atr: null }));
    expect(plan).toBeNull();
  });

  it("uses breakout entry zone for confirmed breakout", () => {
    const plan = generateTradePlan(makeScoringResult({ breakout_state: "CONFIRMED" }));
    expect(plan).not.toBeNull();
    expect(plan!.entry_zone.reason).toContain("breakout");
  });

  it("suggests SWING for breakout setups", () => {
    const plan = generateTradePlan(makeScoringResult({ breakout_state: "CONFIRMED" }));
    expect(plan).not.toBeNull();
    expect(plan!.holding_horizon).toBe("SWING");
  });

  it("adds T3 stretch target for strong up + rs confirmed", () => {
    const plan = generateTradePlan(makeScoringResult({
      trend_alignment: "STRONG_UP",
      rs_confirmed: true,
    }));
    expect(plan).not.toBeNull();
    const t3 = plan!.targets.find(t => t.label.includes("Stretch"));
    expect(t3).toBeDefined();
  });

  it("targets are sorted ascending by price", () => {
    const plan = generateTradePlan(makeScoringResult({
      trend_alignment: "STRONG_UP", rs_confirmed: true,
    }));
    expect(plan).not.toBeNull();
    for (let i = 1; i < plan!.targets.length; i++) {
      expect(plan!.targets[i]!.price).toBeGreaterThan(plan!.targets[i - 1]!.price);
    }
  });

  it("explanation includes entry zone and stop", () => {
    const plan = generateTradePlan(makeScoringResult());
    expect(plan).not.toBeNull();
    expect(plan!.explanation).toContain("Entry zone");
    expect(plan!.explanation).toContain("Stop");
  });

  it("strengths and concerns are populated", () => {
    const plan = generateTradePlan(makeScoringResult());
    expect(plan).not.toBeNull();
    expect(plan!.strengths.length).toBeGreaterThan(0);
    expect(plan!.concerns.length).toBeGreaterThan(0);
  });
});
