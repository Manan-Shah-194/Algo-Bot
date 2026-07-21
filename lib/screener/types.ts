// Natural Language Stock Screener — type definitions.

export interface ScreenerFilter {
  field: string;
  operator: "gt" | "lt" | "eq" | "gte" | "lte" | "between" | "in";
  value: number | string | number[] | string[];
  label: string;
}

export interface ParsedIntent {
  filters: ScreenerFilter[];
  sort_by: string | null;
  sort_order: "asc" | "desc";
  limit: number;
  sectors: string[];
  industries: string[];
  market_caps: MarketCapCategory[];
  explanation: string;
}

export type MarketCapCategory = "large_cap" | "mid_cap" | "small_cap" | "mega_cap";

export interface ScreenerResult {
  ticker: string;
  name: string;
  sector: string;
  industry: string;
  market_cap: number | null;
  ltp: number;
  change_pct: number;
  pe_ratio: number | null;
  pb_ratio: number | null;
  roe: number | null;
  roce: number | null;
  eps: number | null;
  revenue_growth: number | null;
  profit_growth: number | null;
  debt_to_equity: number | null;
  dividend_yield: number | null;
  week52_high: number | null;
  week52_low: number | null;
  recommendation?: { call: string; score: number; confidence: number };
  matched_filters: string[];
}

export interface ScreenerResponse {
  query: string;
  parsed: ParsedIntent;
  results: ScreenerResult[];
  total_scanned: number;
  generated_at: string;
}

export const SCREENER_FIELDS: Record<string, { label: string; type: "number" | "string" }> = {
  pe_ratio: { label: "P/E Ratio", type: "number" },
  pb_ratio: { label: "P/B Ratio", type: "number" },
  roe: { label: "Return on Equity (%)", type: "number" },
  roce: { label: "Return on Capital Employed (%)", type: "number" },
  eps: { label: "Earnings Per Share", type: "number" },
  revenue_growth: { label: "Revenue Growth (%)", type: "number" },
  profit_growth: { label: "Net Profit Growth (%)", type: "number" },
  debt_to_equity: { label: "Debt to Equity", type: "number" },
  dividend_yield: { label: "Dividend Yield (%)", type: "number" },
  market_cap: { label: "Market Cap", type: "number" },
  ltp: { label: "Last Traded Price", type: "number" },
  change_pct: { label: "Day Change (%)", type: "number" },
  sector: { label: "Sector", type: "string" },
  industry: { label: "Industry", type: "string" },
};
