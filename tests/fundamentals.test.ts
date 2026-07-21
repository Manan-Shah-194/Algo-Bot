import { describe, it, expect } from "vitest";
import {
  clamp, unavailable, getRowValues, latestValue, nonNull,
  yoyGrowthSeries, stddev, pct,
} from "../lib/fundamentals/common";
import {
  scoreBusinessGrowth, scoreProfitability, scoreBalanceSheet,
  scoreValuationQuality, scoreConsistency, scoreBusinessQuality,
  scoreEarningsQuality, computeFundamentalIntelligence, computeROCE,
  getThresholds, DEFAULT_THRESHOLDS, SECTOR_THRESHOLDS,
} from "../lib/fundamentals";
import type { NormalizedFundamentals, Financials } from "../lib/data-providers";

function makeFund(overrides: Partial<NormalizedFundamentals> = {}): NormalizedFundamentals {
  return {
    symbol: "TEST", name: "Test Co", currency: "INR",
    market_cap: null, pe_trailing: null, pe_forward: null, peg_ratio: null,
    eps_trailing: null, eps_forward: null, book_value: null, price_to_book: null,
    dividend_rate: null, dividend_yield: null, payout_ratio: null,
    beta: null, week52_high: null, week52_low: null, avg_volume: null,
    roe: null, roa: null, profit_margin: null, operating_margin: null,
    ebitda: null, gross_profit: null, revenue_per_share: null,
    revenue: null, revenue_growth: null, net_income: null,
    total_debt: null, debt_to_equity: null, total_cash: null,
    sector: null, industry: null, summary: null, website: null,
    employees: null, country: null,
    day50_ma: null, day200_ma: null, shares_outstanding: null,
    analyst_target_price: null,
    analyst_rating_strong_buy: null, analyst_rating_buy: null,
    analyst_rating_hold: null, analyst_rating_sell: null, analyst_rating_strong_sell: null,
    meta: { source: "yahoo", fetched_at: new Date().toISOString() },
    ...overrides,
  };
}

function makeFin(rows: {
  revenue?: (number | null)[]; netIncome?: (number | null)[];
  operatingIncome?: (number | null)[]; totalAssets?: (number | null)[];
  currentAssets?: (number | null)[]; currentLiabilities?: (number | null)[];
  totalDebt?: (number | null)[]; equity?: (number | null)[];
  cash?: (number | null)[]; fcf?: (number | null)[]; ocf?: (number | null)[];
}): Financials {
  const periods = ["2026", "2025", "2024", "2023"];
  const incomeRows = [];
  if (rows.revenue) incomeRows.push({ label: "Total Revenue", values: rows.revenue });
  if (rows.operatingIncome) incomeRows.push({ label: "Operating Income", values: rows.operatingIncome });
  if (rows.netIncome) incomeRows.push({ label: "Net Income", values: rows.netIncome });
  const balanceRows = [];
  if (rows.totalAssets) balanceRows.push({ label: "Total Assets", values: rows.totalAssets });
  if (rows.currentAssets) balanceRows.push({ label: "Current Assets", values: rows.currentAssets });
  if (rows.cash) balanceRows.push({ label: "Cash & Equivalents", values: rows.cash });
  if (rows.currentLiabilities) balanceRows.push({ label: "Current Liabilities", values: rows.currentLiabilities });
  if (rows.totalDebt) balanceRows.push({ label: "Total Debt", values: rows.totalDebt });
  if (rows.equity) balanceRows.push({ label: "Shareholder Equity", values: rows.equity });
  const cashflowRows = [];
  if (rows.ocf) cashflowRows.push({ label: "Operating Cash Flow", values: rows.ocf });
  if (rows.fcf) cashflowRows.push({ label: "Free Cash Flow", values: rows.fcf });
  return {
    symbol: "TEST",
    income: { periods, rows: incomeRows },
    balance: { periods, rows: balanceRows },
    cashflow: { periods, rows: cashflowRows },
  };
}

const strongFund = makeFund({
  revenue_growth: 0.22, eps_trailing: 10, eps_forward: 12,
  roe: 0.24, roa: 0.12, operating_margin: 0.28, profit_margin: 0.22,
  debt_to_equity: 20, total_cash: 5000, total_debt: 1000,
  pe_trailing: 10, price_to_book: 1.2, sector: "Financial Services",
});

const strongFin = makeFin({
  revenue: [1400, 1200, 1000, 850], netIncome: [300, 250, 210, 180],
  operatingIncome: [380, 320, 270, 230], totalAssets: [2000, 1800, 1600, 1400],
  currentAssets: [900, 800, 700, 600], currentLiabilities: [400, 380, 350, 320],
  totalDebt: [100, 150, 200, 250], equity: [1200, 1000, 850, 700],
  cash: [500, 400, 350, 300], fcf: [250, 200, 180, 150], ocf: [320, 270, 230, 200],
});

const weakFund = makeFund({
  revenue_growth: -0.08, eps_trailing: 10, eps_forward: 6,
  roe: -0.05, roa: -0.02, operating_margin: -0.03, profit_margin: -0.06,
  debt_to_equity: 220, total_cash: 100, total_debt: 4000,
  pe_trailing: 80, price_to_book: 12, sector: "Financial Services",
});

const weakFin = makeFin({
  revenue: [800, 950, 700, 1000], netIncome: [-50, 30, -80, 40],
  operatingIncome: [-20, 40, -60, 60], totalAssets: [2000, 1900, 1950, 1850],
  currentAssets: [300, 350, 320, 400], currentLiabilities: [500, 450, 480, 420],
  totalDebt: [4000, 3000, 2500, 2000], equity: [200, 300, 250, 400],
  cash: [100, 150, 120, 200], fcf: [-40, 20, -60, 30], ocf: [10, 40, -20, 50],
});

describe("fundamentals/common helpers", () => {
  it("clamp constrains to range", () => {
    expect(clamp(150)).toBe(100);
    expect(clamp(-10)).toBe(0);
    expect(clamp(55.6)).toBe(56);
  });

  it("unavailable returns default shape", () => {
    const r = unavailable("no data");
    expect(r.available).toBe(false);
    expect(r.score).toBe(50);
  });

  it("getRowValues finds matching row", () => {
    const stmt = { rows: [{ label: "Revenue", values: [100, 90] }] } as any;
    expect(getRowValues(stmt, "Revenue")).toEqual([100, 90]);
    expect(getRowValues(stmt, "Missing")).toBeNull();
  });

  it("latestValue returns first non-null", () => {
    expect(latestValue([null, null, 42])).toBe(42);
    expect(latestValue([10, 20])).toBe(10);
    expect(latestValue(null)).toBeNull();
  });

  it("nonNull filters nulls", () => {
    expect(nonNull([1, null, 3])).toEqual([1, 3]);
    expect(nonNull(null)).toEqual([]);
  });

  it("yoyGrowthSeries computes growth rates", () => {
    const g = yoyGrowthSeries([120, 100, 80]);
    expect(g[0]).toBeCloseTo(0.2, 5);
    expect(g[1]).toBeCloseTo(0.25, 5);
  });

  it("yoyGrowthSeries handles nulls", () => {
    expect(yoyGrowthSeries([100, null, 80])).toEqual([]);
    expect(yoyGrowthSeries(null)).toEqual([]);
  });

  it("stddev computes correctly", () => {
    expect(stddev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.0, 0);
    expect(stddev([])).toBe(0);
  });

  it("pct formats as percentage", () => {
    expect(pct(0.1234)).toBe("12.3%");
    expect(pct(0.5, 0)).toBe("50%");
  });
});

describe("scoreBusinessGrowth", () => {
  it("strong grower scores high", () => {
    const r = scoreBusinessGrowth(strongFund, strongFin);
    expect(r.available).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.strengths.length).toBeGreaterThan(0);
  });

  it("declining company scores low", () => {
    const r = scoreBusinessGrowth(weakFund, weakFin);
    expect(r.score).toBeLessThanOrEqual(40);
    expect(r.weaknesses.length).toBeGreaterThan(0);
  });

  it("null inputs → unavailable", () => {
    const r = scoreBusinessGrowth(null, null);
    expect(r.available).toBe(false);
    expect(r.score).toBe(50);
  });
});

describe("scoreProfitability", () => {
  it("profitable company scores high", () => {
    const r = scoreProfitability(strongFund, strongFin);
    expect(r.score).toBeGreaterThanOrEqual(75);
  });

  it("loss-maker scores low", () => {
    const r = scoreProfitability(weakFund, weakFin);
    expect(r.score).toBeLessThanOrEqual(25);
  });

  it("ROCE computed correctly", () => {
    const roce = computeROCE(strongFin);
    expect(roce).toBeCloseTo(380 / (2000 - 400), 5);
  });

  it("ROCE null without statements", () => {
    expect(computeROCE(null)).toBeNull();
  });
});

describe("scoreBalanceSheet", () => {
  it("fortress balance sheet scores high", () => {
    const r = scoreBalanceSheet(strongFund, strongFin);
    expect(r.score).toBeGreaterThanOrEqual(75);
  });

  it("leveraged company scores low", () => {
    const r = scoreBalanceSheet(weakFund, weakFin);
    expect(r.score).toBeLessThanOrEqual(35);
  });
});

describe("scoreValuationQuality", () => {
  it("undervalued scores high", () => {
    expect(scoreValuationQuality(strongFund).score).toBeGreaterThanOrEqual(70);
  });

  it("expensive scores low", () => {
    expect(scoreValuationQuality(weakFund).score).toBeLessThanOrEqual(30);
  });

  it("null → unavailable", () => {
    expect(scoreValuationQuality(null).available).toBe(false);
  });

  it("sector thresholds work", () => {
    expect(getThresholds(null)).toBe(DEFAULT_THRESHOLDS);
    expect(getThresholds("Technology")).toBe(SECTOR_THRESHOLDS["Technology"]);
    expect(getThresholds("Unknown Sector")).toBe(DEFAULT_THRESHOLDS);
  });
});

describe("scoreConsistency", () => {
  it("stable performer scores high", () => {
    const r = scoreConsistency(strongFin);
    expect(r.score).toBeGreaterThanOrEqual(75);
  });

  it("erratic performer scores low", () => {
    expect(scoreConsistency(weakFin).score).toBeLessThanOrEqual(40);
  });

  it("null → unavailable", () => {
    expect(scoreConsistency(null).available).toBe(false);
  });
});

describe("scoreBusinessQuality", () => {
  it("high-quality business scores well", () => {
    expect(scoreBusinessQuality(strongFund, strongFin).score).toBeGreaterThanOrEqual(65);
  });

  it("low-quality scores poorly", () => {
    expect(scoreBusinessQuality(weakFund, weakFin).score).toBeLessThanOrEqual(40);
  });

  it("null → unavailable", () => {
    expect(scoreBusinessQuality(null, null).available).toBe(false);
  });
});

describe("scoreEarningsQuality", () => {
  it("cash-rich company scores well", () => {
    expect(scoreEarningsQuality(strongFin).score).toBeGreaterThanOrEqual(65);
  });

  it("null → unavailable", () => {
    expect(scoreEarningsQuality(null).available).toBe(false);
  });
});

describe("computeFundamentalIntelligence", () => {
  it("strong company scores high overall", () => {
    const r = computeFundamentalIntelligence(strongFund, strongFin);
    expect(r.overall.available).toBe(true);
    expect(r.overall.score).toBeGreaterThanOrEqual(70);
  });

  it("weak company scores low overall", () => {
    const r = computeFundamentalIntelligence(weakFund, weakFin);
    expect(r.overall.score).toBeLessThanOrEqual(35);
  });

  it("strong > weak", () => {
    const s = computeFundamentalIntelligence(strongFund, strongFin);
    const w = computeFundamentalIntelligence(weakFund, weakFin);
    expect(s.overall.score).toBeGreaterThan(w.overall.score);
  });

  it("valuation excluded from overall (no double-counting)", () => {
    const cheap = computeFundamentalIntelligence({ ...strongFund, pe_trailing: 5, price_to_book: 0.5 }, strongFin);
    const rich = computeFundamentalIntelligence({ ...strongFund, pe_trailing: 90, price_to_book: 20 }, strongFin);
    expect(cheap.overall.score).toBe(rich.overall.score);
  });

  it("null inputs → unavailable neutral", () => {
    const r = computeFundamentalIntelligence(null, null);
    expect(r.overall.available).toBe(false);
    expect(r.overall.score).toBe(50);
  });

  it("all scores bounded 0–100", () => {
    for (const intel of [
      computeFundamentalIntelligence(strongFund, strongFin),
      computeFundamentalIntelligence(weakFund, weakFin),
      computeFundamentalIntelligence(null, null),
    ]) {
      for (const key of ["overall", "business_growth", "profitability", "balance_sheet", "valuation_quality", "consistency", "business_quality", "earnings_quality"] as const) {
        expect(intel[key].score).toBeGreaterThanOrEqual(0);
        expect(intel[key].score).toBeLessThanOrEqual(100);
      }
    }
  });

  it("deterministic for identical input", () => {
    const a = computeFundamentalIntelligence(strongFund, strongFin);
    const b = computeFundamentalIntelligence(strongFund, strongFin);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
