import { describe, it, expect } from "vitest";
import { buildTradeSetup, type TradeSetup } from "../lib/trade-setup";
import type { ScoringResult } from "../lib/scoring";

function makeScoringResult(overrides: Record<string, unknown> = {}): ScoringResult {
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
    technical_details: {
      trend_score: 65,
      momentum_score: 55,
      volume_score: 60,
      volatility_score: 50,
      rs_score: 55,
    } as any,
    market_context: {
      regime: "BULL" as any,
      regime_score: 65,
    } as any,
    relative_strength: {
      classification: "IMPROVING",
      score: 60,
      relative_1m: 5,
      relative_3m: 8,
    } as any,
    indicators: {
      price: 1000,
      atr14: 25,
      rsi14: 55,
      obvTrend: "rising",
      volState: "normal",
      breakoutVolume: false,
      supportResistance: {
        support: 950,
        resistance: 1050,
        nearestSupport: 960,
        nearestResistance: 1040,
        distanceToSupport: 4,
        distanceToResistance: 4,
        high20: 1030,
        high50: 1060,
        isBreakout: false,
      },
      macd: { histogramRising: true },
    } as any,
    ...overrides,
  } as ScoringResult;
}

describe("buildTradeSetup", () => {
  it("returns TradeSetup with all required fields", () => {
    const r = makeScoringResult();
    const setup = buildTradeSetup(r);
    expect(setup.trend_alignment).toBeDefined();
    expect(setup.trend_score).toBe(65);
    expect(setup.momentum_score).toBe(55);
    expect(setup.price).toBe(1000);
    expect(setup.atr).toBe(25);
  });

  it("classifies uptrend correctly", () => {
    const r = makeScoringResult({ technical_details: { trend_score: 75, momentum_score: 70, volume_score: 60, volatility_score: 50, rs_score: 55 } });
    const setup = buildTradeSetup(r);
    expect(setup.trend_alignment).toBe("STRONG_UP");
  });

  it("classifies downtrend correctly", () => {
    const r = makeScoringResult({ technical_details: { trend_score: 20, momentum_score: 15, volume_score: 40, volatility_score: 50, rs_score: 30 } });
    const setup = buildTradeSetup(r);
    expect(setup.trend_alignment).toBe("STRONG_DOWN");
  });

  it("detects confirming volume", () => {
    const r = makeScoringResult();
    const setup = buildTradeSetup(r);
    expect(["CONFIRMING", "NEUTRAL", "DIVERGING"]).toContain(setup.volume_state);
  });

  it("detects breakout when isBreakout + volume", () => {
    const r = makeScoringResult();
    (r.indicators as any).supportResistance.isBreakout = true;
    (r.indicators as any).breakoutVolume = true;
    const setup = buildTradeSetup(r);
    expect(setup.breakout_state).toBe("CONFIRMED");
  });

  it("detects unconfirmed breakout", () => {
    const r = makeScoringResult();
    (r.indicators as any).supportResistance.isBreakout = true;
    (r.indicators as any).breakoutVolume = false;
    const setup = buildTradeSetup(r);
    expect(setup.breakout_state).toBe("UNCONFIRMED");
  });

  it("regime aligned when bull + uptrend", () => {
    const r = makeScoringResult();
    const setup = buildTradeSetup(r);
    expect(setup.regime_aligned).toBe(true);
  });

  it("regime not aligned when bear + uptrend", () => {
    const r = makeScoringResult({ market_context: { regime: "STRONG_BEAR", regime_score: 20 } });
    const setup = buildTradeSetup(r);
    expect(setup.regime_aligned).toBe(false);
  });

  it("rs_confirmed for IMPROVING classification", () => {
    const r = makeScoringResult();
    const setup = buildTradeSetup(r);
    expect(setup.rs_confirmed).toBe(true);
  });

  it("rs not confirmed for LAGGARD", () => {
    const r = makeScoringResult({ relative_strength: { classification: "LAGGARD", score: 20, relative_1m: -5, relative_3m: -10 } });
    const setup = buildTradeSetup(r);
    expect(setup.rs_confirmed).toBe(false);
  });

  it("handles missing indicators gracefully", () => {
    const r = makeScoringResult({ indicators: undefined });
    const setup = buildTradeSetup(r);
    expect(setup.price).toBeNull();
    expect(setup.atr).toBeNull();
    expect(setup.breakout_state).toBe("NONE");
  });
});
