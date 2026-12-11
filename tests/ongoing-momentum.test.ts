import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  analyzeOngoingMomentumCandles,
  computeIntradayMetrics,
  getIntradaySessionState,
  type IntradaySessionInfo,
} from "../lib/ongoing-momentum";
import type { Candle } from "../lib/data-providers/types";
import type { MarketRegime } from "../lib/regime";

function makeDailyBaseBars(count = 65, basePrice = 100): Candle[] {
  const start = Math.floor(new Date("2026-09-01T03:45:00Z").getTime() / 1000);
  return Array.from({ length: count }, (_, i) => {
    const wave = Math.sin(i * 0.35) * 1.8;
    const c = basePrice + wave;
    return {
      time: start + i * 86400,
      open: c - 0.5,
      high: c + 1.5,
      low: c - 1.5,
      close: c,
      volume: 200_000,
    };
  });
}

function makeIntradayBars(dateStr: string, closes: number[], vols: number[]): Candle[] {
  const start = Math.floor(new Date(`${dateStr}T09:15:00+05:30`).getTime() / 1000);
  return closes.map((c, i) => ({
    time: start + i * 900,
    open: i === 0 ? c - 0.4 : closes[i - 1]!,
    high: c + 0.35,
    low: c - 0.3,
    close: c,
    volume: vols[i] ?? 25_000,
  }));
}

const liveSession: IntradaySessionInfo = {
  is_live_market: true,
  is_trading_day: true,
  elapsed_fraction: 0.5,
  today_ist: "2026-12-11",
  session_label: "Live NSE Market · 50% session elapsed",
};

const bullRegime: MarketRegime = {
  regime: "BULL",
  confidence: 80,
  trend_direction: "up",
  trend_strength: "strong",
  volatility_state: "normal",
  evidence: [],
};

describe("Ongoing Market Momentum Engine", () => {
  it("computes IST intraday session elapsed fraction accurately", () => {
    const live = getIntradaySessionState(new Date("2026-12-11T12:22:30+05:30"));
    expect(live.is_live_market).toBe(true);
    expect(live.today_ist).toBe("2026-12-11");
    expect(live.elapsed_fraction).toBeCloseTo(0.5, 1);

    const post = getIntradaySessionState(new Date("2026-12-11T16:00:00+05:30"));
    expect(post.is_live_market).toBe(false);
    expect(post.elapsed_fraction).toBe(1);
  });

  it("computes true VWAP, 30m ORB levels, and rising intraday lows", () => {
    const bars = makeIntradayBars(
      "2026-12-11",
      [100.5, 101.2, 101.8, 102.4, 103.0],
      [40_000, 35_000, 45_000, 50_000, 60_000]
    );
    const m = computeIntradayMetrics(bars, "2026-12-11", {
      open: 100,
      high: 103.3,
      low: 100,
      close: 103.0,
      volume: 230_000,
    });
    expect(m.orbHigh).toBeCloseTo(101.55, 2);
    expect(m.orbLow).toBeCloseTo(100.2, 2);
    expect(m.vwap).toBeGreaterThan(101.5);
    expect(m.vwap).toBeLessThan(102.5);
    expect(m.risingLows).toBe(true);
  });

  it("identifies 'about_to_breakout' coiled setup before the big breakout", () => {
    const daily = makeDailyBaseBars(65, 100); // 20D high ~ 103.3
    const intra = makeIntradayBars(
      "2026-12-11",
      [100.4, 100.8, 101.1, 101.5, 101.9],
      [45_000, 45_000, 50_000, 55_000, 65_000] // 260k at 50% session -> 2.6x pace RVOL
    );
    const sig = analyzeOngoingMomentumCandles({
      live: {
        symbol: "PCJEWELLER",
        price: 101.9,
        prevClose: 100.2,
        open: 100.1,
        high: 102.1,
        low: 100.0,
        volume: 260_000,
        changePct: 1.7,
        turnoverRs: 26_494_000,
      },
      dailyBars: daily,
      intradayBars: intra,
      session: liveSession,
      minPrice: 2,
      regime: bullRegime,
    });

    expect(sig).not.toBeNull();
    expect(sig!.bucket).toBe("about_to_breakout");
    expect(sig!.exhaustion).toBe("fresh");
    expect(sig!.pace_rvol).toBeGreaterThanOrEqual(2);
    expect(sig!.trigger_price).toBeGreaterThan(sig!.current_price);
    expect(sig!.stop_loss).toBeLessThan(sig!.current_price);
    expect(sig!.target).toBeGreaterThan(sig!.trigger_price!);
    expect(sig!.risk_reward).toBeGreaterThanOrEqual(1.8);
  });

  it("identifies active 'running_now' vs FOMO 'extended' moves accurately", () => {
    const daily = makeDailyBaseBars(65, 100);
    const freshIntra = makeIntradayBars(
      "2026-12-11",
      [101.0, 102.2, 103.5, 104.2, 104.8],
      [60_000, 65_000, 70_000, 75_000, 90_000]
    );
    const fresh = analyzeOngoingMomentumCandles({
      live: {
        symbol: "BEL",
        price: 104.8,
        prevClose: 100.0,
        open: 100.5,
        high: 105.0,
        low: 100.4,
        volume: 360_000,
        changePct: 4.8,
      },
      dailyBars: daily,
      intradayBars: freshIntra,
      session: liveSession,
      regime: bullRegime,
    });
    expect(fresh).not.toBeNull();
    expect(fresh!.bucket).toBe("running_now");
    expect(fresh!.exhaustion).toBe("fresh");

    const extendedIntra = makeIntradayBars(
      "2026-12-11",
      [104.0, 106.0, 108.5, 110.2, 112.0],
      [90_000, 95_000, 110_000, 120_000, 140_000]
    );
    const extended = analyzeOngoingMomentumCandles({
      live: {
        symbol: "SWIGGY",
        price: 112.0,
        prevClose: 100.0,
        open: 103.0,
        high: 112.3,
        low: 103.0,
        volume: 555_000,
        changePct: 12.0,
      },
      dailyBars: daily,
      intradayBars: extendedIntra,
      session: liveSession,
      regime: bullRegime,
    });
    expect(extended).not.toBeNull();
    expect(extended!.bucket).toBe("running_now");
    expect(extended!.exhaustion).toBe("extended");
    expect(extended!.warnings.some(w => w.includes("avoid FOMO"))).toBe(true);
  });

  it("identifies live bearish breakdowns and stays isolated from Tomorrow's Picks", () => {
    const daily = makeDailyBaseBars(65, 100);
    const bearIntra = makeIntradayBars(
      "2026-12-11",
      [99.2, 98.4, 97.5, 96.8, 96.2],
      [60_000, 65_000, 70_000, 80_000, 95_000]
    );
    const bear = analyzeOngoingMomentumCandles({
      live: {
        symbol: "SBIN",
        price: 96.2,
        prevClose: 100.0,
        open: 99.6,
        high: 99.7,
        low: 96.0,
        volume: 370_000,
        changePct: -3.8,
      },
      dailyBars: daily,
      intradayBars: bearIntra,
      session: liveSession,
    });
    expect(bear).not.toBeNull();
    expect(bear!.bucket).toBe("bearish_momentum");
    expect(bear!.is_fno).toBe(true);
    expect(bear!.stop_loss).toBeGreaterThan(bear!.current_price);
    expect(bear!.target).toBeLessThan(bear!.current_price);

    const src = fs.readFileSync(path.resolve(__dirname, "../lib/ongoing-momentum/index.ts"), "utf8");
    expect(src).not.toContain("next-day-picks/scanner");
    expect(src).not.toContain("ai-picks");
  });

  it("excludes ETFs and Mutual Fund index tickers while keeping pure equities", () => {
    const daily = makeDailyBaseBars(65, 100);
    const intra = makeIntradayBars(
      "2026-12-11",
      [100.4, 100.8, 101.1, 101.5, 101.9],
      [45_000, 45_000, 50_000, 55_000, 65_000]
    );
    for (const etf of ["EQUAL50", "ESG", "BIRLATOTAL", "NIFTYBEES", "GOLDBEES", "NIFTYBEES.BO"]) {
      const res = analyzeOngoingMomentumCandles({
        live: {
          symbol: etf,
          price: 101.9,
          prevClose: 100.2,
          open: 100.1,
          high: 102.1,
          low: 100.0,
          volume: 260_000,
          changePct: 1.7,
        },
        dailyBars: daily,
        intradayBars: intra,
        session: liveSession,
        minPrice: 2,
      });
      expect(res).toBeNull();
    }

    const bseStock = analyzeOngoingMomentumCandles({
      live: {
        symbol: "PCJEWELLER.BO",
        price: 101.9,
        prevClose: 100.2,
        open: 100.1,
        high: 102.1,
        low: 100.0,
        volume: 260_000,
        changePct: 1.7,
      },
      dailyBars: daily,
      intradayBars: intra,
      session: liveSession,
      minPrice: 2,
    });
    expect(bseStock).not.toBeNull();
    expect(bseStock!.symbol).toBe("PCJEWELLER.BO");
    expect(bseStock!.bucket).toBe("about_to_breakout");
  });
});
