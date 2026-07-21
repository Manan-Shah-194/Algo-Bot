import { avFetch, isAlphaVantageConfigured } from "./alpha-client";
import type { Fundamentals, OHLCVBar, Quote } from "./types";

// Cache TTLs
const OVERVIEW_TTL = 60 * 60 * 1000; // 1 hour
const EARNINGS_TTL = 12 * 60 * 60 * 1000; // 12 hours
const QUOTE_TTL = 5 * 60 * 1000; // 5 min
const DAILY_TTL = 15 * 60 * 1000; // 15 min
const ECONOMIC_TTL = 24 * 60 * 60 * 1000; // 24 hours

// ── Supplementary types (data Yahoo doesn't provide) ────────────────────────

export interface EarningsResult {
  symbol: string;
  annual: AnnualEarning[];
  quarterly: QuarterlyEarning[];
}

export interface AnnualEarning {
  fiscal_year: string;
  reported_eps: number | null;
}

export interface QuarterlyEarning {
  fiscal_quarter: string;
  reported_date: string;
  reported_eps: number | null;
  estimated_eps: number | null;
  surprise: number | null;
  surprise_pct: number | null;
}

export interface CompanyOverview {
  symbol: string;
  name: string;
  description: string;
  exchange: string;
  currency: string;
  country: string;
  sector: string;
  industry: string;
  market_cap: number | null;
  pe_ratio: number | null;
  peg_ratio: number | null;
  book_value: number | null;
  dividend_per_share: number | null;
  dividend_yield: number | null;
  eps: number | null;
  revenue_per_share: number | null;
  profit_margin: number | null;
  operating_margin: number | null;
  roe: number | null;
  roa: number | null;
  revenue: number | null;
  gross_profit: number | null;
  ebitda: number | null;
  beta: number | null;
  week52_high: number | null;
  week52_low: number | null;
  day50_ma: number | null;
  day200_ma: number | null;
  shares_outstanding: number | null;
  dividend_date: string | null;
  ex_dividend_date: string | null;
  analyst_target_price: number | null;
  analyst_rating_strong_buy: number | null;
  analyst_rating_buy: number | null;
  analyst_rating_hold: number | null;
  analyst_rating_sell: number | null;
  analyst_rating_strong_sell: number | null;
}

export interface EconomicIndicator {
  name: string;
  interval: string;
  unit: string;
  data: { date: string; value: number }[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const num = (v: any): number | null => {
  if (v === undefined || v === null || v === "None" || v === "-") return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
};

function resolveAVSymbol(symbol: string): string {
  const up = symbol.toUpperCase();
  if (up.endsWith(".NS") || up.endsWith(".BO")) return up;
  if (up.includes(".") || up.startsWith("^")) return up;
  return `${up}.BSE`;
}

// ── Supplementary data methods ──────────────────────────────────────────────

export async function getCompanyOverview(symbol: string): Promise<CompanyOverview> {
  const ticker = resolveAVSymbol(symbol);
  const raw = await avFetch<any>(
    "OVERVIEW",
    { symbol: ticker },
    `av:overview:${ticker}`,
    OVERVIEW_TTL
  );

  return {
    symbol: symbol.toUpperCase(),
    name: raw.Name || symbol,
    description: raw.Description || "",
    exchange: raw.Exchange || "",
    currency: raw.Currency || "INR",
    country: raw.Country || "",
    sector: raw.Sector || "",
    industry: raw.Industry || "",
    market_cap: num(raw.MarketCapitalization),
    pe_ratio: num(raw.PERatio),
    peg_ratio: num(raw.PEGRatio),
    book_value: num(raw.BookValue),
    dividend_per_share: num(raw.DividendPerShare),
    dividend_yield: num(raw.DividendYield),
    eps: num(raw.EPS),
    revenue_per_share: num(raw.RevenuePerShareTTM),
    profit_margin: num(raw.ProfitMargin),
    operating_margin: num(raw.OperatingMarginTTM),
    roe: num(raw.ReturnOnEquityTTM),
    roa: num(raw.ReturnOnAssetsTTM),
    revenue: num(raw.RevenueTTM),
    gross_profit: num(raw.GrossProfitTTM),
    ebitda: num(raw.EBITDA),
    beta: num(raw.Beta),
    week52_high: num(raw["52WeekHigh"]),
    week52_low: num(raw["52WeekLow"]),
    day50_ma: num(raw["50DayMovingAverage"]),
    day200_ma: num(raw["200DayMovingAverage"]),
    shares_outstanding: num(raw.SharesOutstanding),
    dividend_date: raw.DividendDate || null,
    ex_dividend_date: raw.ExDividendDate || null,
    analyst_target_price: num(raw.AnalystTargetPrice),
    analyst_rating_strong_buy: num(raw.AnalystRatingStrongBuy),
    analyst_rating_buy: num(raw.AnalystRatingBuy),
    analyst_rating_hold: num(raw.AnalystRatingHold),
    analyst_rating_sell: num(raw.AnalystRatingSell),
    analyst_rating_strong_sell: num(raw.AnalystRatingStrongSell),
  };
}

export async function getEarnings(symbol: string): Promise<EarningsResult> {
  const ticker = resolveAVSymbol(symbol);
  const raw = await avFetch<any>(
    "EARNINGS",
    { symbol: ticker },
    `av:earnings:${ticker}`,
    EARNINGS_TTL
  );

  const annual: AnnualEarning[] = (raw.annualEarnings || []).map((e: any) => ({
    fiscal_year: e.fiscalDateEnding || "",
    reported_eps: num(e.reportedEPS),
  }));

  const quarterly: QuarterlyEarning[] = (raw.quarterlyEarnings || []).map((e: any) => ({
    fiscal_quarter: e.fiscalDateEnding || "",
    reported_date: e.reportedDate || "",
    reported_eps: num(e.reportedEPS),
    estimated_eps: num(e.estimatedEPS),
    surprise: num(e.surprise),
    surprise_pct: num(e.surprisePercentage),
  }));

  return { symbol: symbol.toUpperCase(), annual, quarterly };
}

export async function getEconomicIndicator(
  indicator: "REAL_GDP" | "REAL_GDP_PER_CAPITA" | "TREASURY_YIELD" | "FEDERAL_FUNDS_RATE" | "CPI" | "INFLATION" | "RETAIL_SALES" | "DURABLES" | "UNEMPLOYMENT" | "NONFARM_PAYROLL",
  interval: "monthly" | "quarterly" | "annual" = "quarterly"
): Promise<EconomicIndicator> {
  const raw = await avFetch<any>(
    indicator,
    { interval },
    `av:econ:${indicator}:${interval}`,
    ECONOMIC_TTL
  );

  const data: { date: string; value: number }[] = [];
  for (const d of raw.data || []) {
    const v = num(d.value);
    if (v !== null) data.push({ date: d.date, value: v });
  }

  return {
    name: raw.name || indicator,
    interval: raw.interval || interval,
    unit: raw.unit || "",
    data,
  };
}

export async function getGlobalQuote(symbol: string): Promise<Quote> {
  const ticker = resolveAVSymbol(symbol);
  const raw = await avFetch<any>(
    "GLOBAL_QUOTE",
    { symbol: ticker },
    `av:quote:${ticker}`,
    QUOTE_TTL
  );

  const q = raw["Global Quote"] || {};
  const ltp = num(q["05. price"]) ?? 0;
  const prev = num(q["08. previous close"]) ?? ltp;

  return {
    symbol: symbol.toUpperCase(),
    ticker,
    name: symbol.toUpperCase(),
    exchange: "",
    ltp,
    prev_close: prev,
    open: num(q["02. open"]) ?? ltp,
    day_high: num(q["03. high"]) ?? ltp,
    day_low: num(q["04. low"]) ?? ltp,
    volume: num(q["06. volume"]) ?? 0,
    week52_high: num(q["52WeekHigh"]) ?? ltp,
    week52_low: num(q["52WeekLow"]) ?? ltp,
    change: num(q["09. change"]) ?? ltp - prev,
    change_pct: num(q["10. change percent"]?.replace("%", "")) ?? (prev ? ((ltp - prev) / prev) * 100 : 0),
    updated: new Date().toISOString(),
  };
}

export async function getDailyOHLCV(symbol: string): Promise<OHLCVBar[]> {
  const ticker = resolveAVSymbol(symbol);
  const raw = await avFetch<any>(
    "TIME_SERIES_DAILY",
    { symbol: ticker, outputsize: "full" },
    `av:daily:${ticker}`,
    DAILY_TTL
  );

  const series = raw["Time Series (Daily)"] || {};
  const bars: OHLCVBar[] = [];

  const dates = Object.keys(series).sort();
  for (const date of dates) {
    const d = series[date];
    const o = num(d["1. open"]);
    const h = num(d["2. high"]);
    const l = num(d["3. low"]);
    const c = num(d["4. close"]);
    if (o == null || h == null || l == null || c == null) continue;
    bars.push({ open: o, high: h, low: l, close: c, volume: num(d["5. volume"]) ?? 0 });
  }

  return bars;
}

export async function overviewToFundamentals(symbol: string): Promise<Fundamentals> {
  const ov = await getCompanyOverview(symbol);
  return {
    symbol: ov.symbol,
    name: ov.name,
    currency: ov.currency,
    market_cap: ov.market_cap,
    pe_trailing: ov.pe_ratio,
    pe_forward: null,
    eps_trailing: ov.eps,
    eps_forward: null,
    book_value: ov.book_value,
    price_to_book: ov.book_value && ov.market_cap && ov.shares_outstanding
      ? (ov.market_cap / ov.shares_outstanding) / ov.book_value
      : null,
    dividend_rate: ov.dividend_per_share,
    dividend_yield: ov.dividend_yield,
    payout_ratio: null,
    beta: ov.beta,
    week52_high: ov.week52_high,
    week52_low: ov.week52_low,
    avg_volume: null,
    roe: ov.roe,
    roa: ov.roa,
    profit_margin: ov.profit_margin,
    operating_margin: ov.operating_margin,
    revenue: ov.revenue,
    revenue_growth: null,
    net_income: null,
    total_debt: null,
    debt_to_equity: null,
    total_cash: null,
    sector: ov.sector || null,
    industry: ov.industry || null,
    summary: ov.description || null,
    website: null,
    employees: null,
  };
}

export { isAlphaVantageConfigured } from "./alpha-client";
