// Unified normalized models consumed by all business logic.
// These are provider-agnostic — downstream code never sees raw API responses.

export type DataSource = "yahoo" | "alphavantage" | "merged";

export interface DataMeta {
  source: DataSource;
  fetched_at: string; // ISO 8601
}

// ── Quote ────────────────────────────────────────────────────────────────────

export interface NormalizedQuote {
  symbol: string;
  provider_ticker: string;
  name: string;
  exchange: string;
  ltp: number;
  prev_close: number;
  open: number;
  day_high: number;
  day_low: number;
  volume: number;
  week52_high: number;
  week52_low: number;
  change: number;
  change_pct: number;
  updated: string;
  meta: DataMeta;
}

// ── OHLCV (unchanged — already provider-agnostic) ───────────────────────────

export interface NormalizedOHLCVBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface NormalizedCandle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ── Fundamentals (enriched with fields from both providers) ─────────────────

export interface NormalizedFundamentals {
  symbol: string;
  name: string;
  currency: string;

  // Valuation
  market_cap: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  peg_ratio: number | null;
  eps_trailing: number | null;
  eps_forward: number | null;
  book_value: number | null;
  price_to_book: number | null;

  // Dividends
  dividend_rate: number | null;
  dividend_yield: number | null;
  payout_ratio: number | null;

  // Risk
  beta: number | null;
  week52_high: number | null;
  week52_low: number | null;
  avg_volume: number | null;

  // Profitability
  roe: number | null;
  roa: number | null;
  profit_margin: number | null;
  operating_margin: number | null;
  ebitda: number | null;
  gross_profit: number | null;
  revenue_per_share: number | null;

  // Growth & financials
  revenue: number | null;
  revenue_growth: number | null;
  net_income: number | null;
  total_debt: number | null;
  debt_to_equity: number | null;
  total_cash: number | null;

  // Company info
  sector: string | null;
  industry: string | null;
  summary: string | null;
  website: string | null;
  employees: number | null;
  country: string | null;

  // Technical (from Alpha Vantage overview)
  day50_ma: number | null;
  day200_ma: number | null;
  shares_outstanding: number | null;

  // Analyst consensus (from Alpha Vantage)
  analyst_target_price: number | null;
  analyst_rating_strong_buy: number | null;
  analyst_rating_buy: number | null;
  analyst_rating_hold: number | null;
  analyst_rating_sell: number | null;
  analyst_rating_strong_sell: number | null;

  meta: DataMeta;
}

// ── Financial Statements ─────────────────────────────────────────────────────

export interface NormalizedStatementRow {
  label: string;
  values: (number | null)[];
}

export interface NormalizedStatement {
  periods: string[];
  rows: NormalizedStatementRow[];
}

export interface NormalizedFinancials {
  symbol: string;
  income: NormalizedStatement;
  balance: NormalizedStatement;
  cashflow: NormalizedStatement;
  meta: DataMeta;
}

// ── Company Overview (merged superset of both providers) ─────────────────────

export interface NormalizedCompanyOverview {
  symbol: string;
  name: string;
  description: string;
  exchange: string;
  currency: string;
  country: string;
  sector: string;
  industry: string;
  website: string | null;
  employees: number | null;

  // Key metrics
  market_cap: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  peg_ratio: number | null;
  eps_trailing: number | null;
  eps_forward: number | null;
  book_value: number | null;
  price_to_book: number | null;
  beta: number | null;

  // Margins & returns
  profit_margin: number | null;
  operating_margin: number | null;
  roe: number | null;
  roa: number | null;
  ebitda: number | null;
  gross_profit: number | null;
  revenue: number | null;
  revenue_growth: number | null;
  revenue_per_share: number | null;

  // Dividends
  dividend_rate: number | null;
  dividend_yield: number | null;
  payout_ratio: number | null;
  ex_dividend_date: string | null;
  dividend_date: string | null;

  // Debt
  total_debt: number | null;
  debt_to_equity: number | null;
  total_cash: number | null;

  // Price context
  week52_high: number | null;
  week52_low: number | null;
  day50_ma: number | null;
  day200_ma: number | null;
  avg_volume: number | null;
  shares_outstanding: number | null;

  // Analyst consensus
  analyst_target_price: number | null;
  analyst_rating_strong_buy: number | null;
  analyst_rating_buy: number | null;
  analyst_rating_hold: number | null;
  analyst_rating_sell: number | null;
  analyst_rating_strong_sell: number | null;

  // Earnings calendar
  earnings_date: string | null;

  meta: DataMeta;
}

// ── Earnings ─────────────────────────────────────────────────────────────────

export interface NormalizedQuarterlyEarning {
  fiscal_quarter: string;
  reported_date: string;
  reported_eps: number | null;
  estimated_eps: number | null;
  surprise: number | null;
  surprise_pct: number | null;
}

export interface NormalizedAnnualEarning {
  fiscal_year: string;
  reported_eps: number | null;
}

export interface NormalizedEarnings {
  symbol: string;
  annual: NormalizedAnnualEarning[];
  quarterly: NormalizedQuarterlyEarning[];
  meta: DataMeta;
}

// ── Search ───────────────────────────────────────────────────────────────────

export interface NormalizedSearchResult {
  symbol: string;
  provider_ticker: string;
  name: string;
  exchange: string;
  type: string;
}

// ── Calendar Events ──────────────────────────────────────────────────────────

export interface NormalizedCalendar {
  symbol: string;
  earnings_date: string | null;
  ex_dividend_date: string | null;
  dividend_date: string | null;
  meta: DataMeta;
}

// ── Crypto ───────────────────────────────────────────────────────────────────

export interface NormalizedCryptoQuote {
  symbol: string;
  name: string;
  ltp: number;
  change_24h: number;
  change_pct_24h: number;
  market_cap: number;
  volume_24h: number;
  high_24h: number;
  low_24h: number;
  meta: DataMeta;
}

// ── Scenario (pure computation, not provider-specific) ───────────────────────

export interface NormalizedScenario {
  p_up: number;
  p_nu: number;
  p_dn: number;
  most_likely: "bullish" | "neutral" | "bearish";
  move: number;
  band_up: number;
  band_dn: number;
  score: number;
}
