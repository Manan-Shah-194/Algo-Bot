import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import type { OHLCVBar } from "../lib/indicators";
import type { Fundamentals, Financials } from "../lib/data-providers";
import type { TickerInstitutionalSignal } from "../lib/insider-activity";
import { analyzeLongTermCandidate } from "../lib/long-term/radar";

const ROOT = path.resolve(__dirname, "..");

function makeBreakoutBars(count = 260, basePrice = 100): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  for (let i = 0; i < count; i++) {
    // 220 bars of tight base, last 40 bars steady Stage-2 breakout with realistic pullbacks & volume
    const step = i - (count - 40);
    const wave = step >= 0 ? Math.sin(step * 1.35) * 1.9 : 0;
    const drift = i < count - 40 ? Math.sin(i * 0.2) * 2 : 2 + step * 0.55 + wave;
    const close = basePrice + drift;
    const isLate = i >= count - 40;
    const isIgnition = i >= count - 10;
    const isUpDay = i === 0 || close >= bars[i - 1]!.close;
    const vol = isIgnition && isUpDay ? 2_800_000 : isLate && isUpDay ? 1_800_000 : 850_000;
    bars.push({
      open: close - (isLate && isUpDay ? 0.4 : 0),
      high: close + 1.2,
      low: close - 1.2,
      close,
      volume: vol,
    });
  }
  return bars;
}

function makeDowntrendBars(count = 260, startPrice = 200): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  for (let i = 0; i < count; i++) {
    const close = Math.max(40, startPrice - i * 0.45);
    bars.push({
      open: close + 0.6,
      high: close + 1,
      low: close - 1,
      close,
      volume: 1_000_000,
    });
  }
  return bars;
}

const strongFund: Fundamentals = {
  symbol: "TESTCO",
  name: "Test Growth Ltd",
  currency: "INR",
  market_cap: 8500_0000000, // 8500 Cr
  pe_trailing: 24,
  pe_forward: 17,
  eps_trailing: 6,
  eps_forward: 8.5,
  book_value: 50,
  price_to_book: 2.8,
  dividend_rate: 1,
  dividend_yield: 0.008,
  payout_ratio: 0.15,
  beta: 1.1,
  week52_high: 145,
  week52_low: 85,
  avg_volume: 1_200_000,
  roe: 0.22,
  roa: 0.12,
  profit_margin: 0.14,
  operating_margin: 0.19,
  revenue: 3000_0000000,
  revenue_growth: 0.28,
  net_income: 420_0000000,
  total_debt: 300_0000000,
  debt_to_equity: 25,
  total_cash: 600_0000000,
  sector: "Industrials",
  industry: "Electrical Equipment",
  summary: null,
  website: null,
  employees: null,
};

const turnaroundFinancials: Financials = {
  symbol: "TESTCO",
  income: {
    periods: ["2026", "2025"],
    rows: [
      { label: "Total Revenue", values: [3000, 2100] },
      { label: "Net Income", values: [420, -40] },
    ],
  },
  balance: { periods: ["2026", "2025"], rows: [] },
  cashflow: {
    periods: ["2026", "2025"],
    rows: [{ label: "Operating Cash Flow", values: [500, 120] }],
  },
};

const strongInst: TickerInstitutionalSignal = {
  symbol: "TESTCO",
  latest_quarter: "Sept 2026",
  prev_quarter: "Jun 2026",
  fii_curr_pct: 14.5,
  fii_prev_pct: 11.8,
  fii_change_qoq: 2.7,
  fii_rel_change_qoq: 22.9,
  dii_curr_pct: 12.2,
  dii_prev_pct: 10.6,
  dii_change_qoq: 1.6,
  dii_rel_change_qoq: 15.1,
  promoter_curr_pct: 58.0,
  promoter_change_qoq: 0.35,
  institutional_score: 88,
  stance: "accumulating",
  summary: "Sept 2026 vs Jun 2026: FII +2.70% stake (+22.9% QoQ), DII +1.60% stake (+15.1% QoQ).",
};

const sellingInst: TickerInstitutionalSignal = {
  symbol: "WEAKCO",
  latest_quarter: "Sept 2026",
  prev_quarter: "Jun 2026",
  fii_curr_pct: 6.0,
  fii_prev_pct: 9.5,
  fii_change_qoq: -3.5,
  fii_rel_change_qoq: -36.8,
  dii_curr_pct: 5.0,
  dii_prev_pct: 7.5,
  dii_change_qoq: -2.5,
  dii_rel_change_qoq: -33.3,
  promoter_curr_pct: 40.0,
  promoter_change_qoq: -4.2,
  institutional_score: 12,
  stance: "distributing",
  summary: "Sept 2026 vs Jun 2026: FII -3.50% stake, DII -2.50% stake.",
};

describe("Long-Term Multibagger Radar", () => {
  it("detects Stage-2 Breakout Ignition with joint FII/DII accumulation & turnaround", () => {
    const res = analyzeLongTermCandidate({
      ticker: "TESTCO",
      bars: makeBreakoutBars(),
      fundamentals: strongFund,
      financials: turnaroundFinancials,
      institutional: strongInst,
      rs3m: 18,
      rs6m: 26,
      newsSentiment: { label: "positive", avgScore: 74, count: 4, topHeadline: "Order book doubles" },
    });

    expect(res.stage).toBe("BREAKOUT_IGNITION");
    expect(res.conviction).toBe("HIGH_CONVICTION");
    expect(res.multibagger_score).toBeGreaterThanOrEqual(75);
    expect(res.pillars.institutional).toBeGreaterThanOrEqual(20);
    expect(res.institutional.stance).toBe("accumulating");
    expect(res.plan.structural_stop).toBeLessThan(res.plan.entry_low);
    expect(res.plan.target_3_6m).toBeGreaterThan(res.plan.entry_high);
    expect(res.plan.target_6_12m).toBeGreaterThan(res.plan.target_3_6m);
    expect(res.catalysts.some((c) => c.includes("Institutional buying"))).toBe(true);
    expect(res.catalysts.some((c) => c.includes("turnaround"))).toBe(true);
  });

  it("flags declining downtrend + institutional selling as WAIT / AVOID", () => {
    const res = analyzeLongTermCandidate({
      ticker: "WEAKCO",
      bars: makeDowntrendBars(),
      fundamentals: { ...strongFund, symbol: "WEAKCO", roe: 0.02, revenue_growth: -0.1, debt_to_equity: 240, pe_trailing: 110, pe_forward: 120 },
      financials: null,
      institutional: sellingInst,
      rs3m: -15,
      rs6m: -24,
    });

    expect(res.stage).toBe("WAIT");
    expect(res.conviction).toBe("AVOID");
    expect(res.multibagger_score).toBeLessThan(42);
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("handles missing NSE XBRL & missing financials gracefully without crashing", () => {
    const res = analyzeLongTermCandidate({
      ticker: "NOBO",
      bars: makeBreakoutBars(140, 50),
      fundamentals: null,
      financials: null,
      institutional: null,
    });
    expect(res.ticker).toBe("NOBO");
    expect(res.institutional.available).toBe(false);
    expect(res.pillars.institutional).toBe(12);
    expect(res.multibagger_score).toBeGreaterThan(0);
    expect(res.multibagger_score).toBeLessThanOrEqual(100);
  });

  it("wires Long-Term Multibagger Radar into Screener, ScanProvider, Navbar, and /api/long-term", () => {
    const screener = fs.readFileSync(path.join(ROOT, "app/screener/page.tsx"), "utf8");
    expect(screener).toContain('"long-term"');
    expect(screener).toContain("LongTermRadarView");

    const nav = fs.readFileSync(path.join(ROOT, "components/Navbar.tsx"), "utf8");
    expect(nav).toContain("/screener?tab=long-term");

    const provider = fs.readFileSync(path.join(ROOT, "components/ScanProvider.tsx"), "utf8");
    expect(provider).toContain("/api/long-term");
    expect(provider).toContain("startLongTermScan");

    expect(fs.existsSync(path.join(ROOT, "app/api/long-term/route.ts"))).toBe(true);
  });
});
