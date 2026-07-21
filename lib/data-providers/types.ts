// Standardized market-data types consumed by the rest of the application.
// Provider implementations map their vendor-specific responses into these shapes.

export interface Quote {
  symbol: string;
  ticker: string;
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
}

export type { OHLCVBar } from "../indicators";

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Fundamentals {
  symbol: string;
  name: string;
  currency: string;
  market_cap: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  eps_trailing: number | null;
  eps_forward: number | null;
  book_value: number | null;
  price_to_book: number | null;
  dividend_rate: number | null;
  dividend_yield: number | null;
  payout_ratio: number | null;
  beta: number | null;
  week52_high: number | null;
  week52_low: number | null;
  avg_volume: number | null;
  roe: number | null;
  roa: number | null;
  profit_margin: number | null;
  operating_margin: number | null;
  revenue: number | null;
  revenue_growth: number | null;
  net_income: number | null;
  total_debt: number | null;
  debt_to_equity: number | null;
  total_cash: number | null;
  sector: string | null;
  industry: string | null;
  summary: string | null;
  website: string | null;
  employees: number | null;
}

export interface StatementRow {
  label: string;
  values: (number | null)[];
}

export interface Statement {
  periods: string[];
  rows: StatementRow[];
}

export interface Financials {
  symbol: string;
  income: Statement;
  balance: Statement;
  cashflow: Statement;
}

export interface CalendarEvents {
  symbol: string;
  earnings_date: string | null;
  ex_dividend_date: string | null;
  dividend_date: string | null;
}

export interface SearchResult {
  symbol: string;
  yahoo: string;
  name: string;
  exchange: string;
  type: string;
}

export interface CryptoQuote {
  symbol: string;
  name: string;
  ltp: number;
  change_24h: number;
  change_pct_24h: number;
  market_cap: number;
  volume_24h: number;
  high_24h: number;
  low_24h: number;
}

export interface Scenario {
  p_up: number;
  p_nu: number;
  p_dn: number;
  most_likely: "bullish" | "neutral" | "bearish";
  move: number;
  band_up: number;
  band_dn: number;
  score: number;
}

export const OHLC_RANGES: Record<string, string> = {
  "1d": "5m",
  "5d": "15m",
  "1mo": "1d",
  "6mo": "1d",
  "1y": "1d",
  "5y": "1wk",
  max: "1mo",
};
