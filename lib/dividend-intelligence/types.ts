export interface DividendRecord {
  date: string;
  amount: number;
  type: "interim" | "final" | "special";
}

export interface DividendAnalysis {
  ticker: string;
  name: string;
  current_price: number;
  dividend_yield: number;
  annual_dividend: number;
  payout_ratio: number;
  dividend_cagr_3y: number;
  dividend_cagr_5y: number;
  consistency_score: number;
  sustainability_score: number;
  growth_rating: "excellent" | "good" | "moderate" | "poor" | "no_dividend";
  history: DividendRecord[];
  yield_on_cost: number | null;
  sector_avg_yield: number;
  relative_yield: "above_avg" | "average" | "below_avg";
  risk_factors: string[];
  strengths: string[];
  ai_summary: string;
}

export interface DividendCalendar {
  upcoming: { ticker: string; ex_date: string; amount: number; yield: number }[];
  recent: { ticker: string; ex_date: string; amount: number; paid_date: string }[];
}

export interface DividendPortfolioAnalysis {
  total_annual_income: number;
  monthly_income_estimate: number;
  portfolio_yield: number;
  income_by_ticker: { ticker: string; annual_income: number; yield: number; weight_pct: number }[];
  income_by_sector: { sector: string; annual_income: number; pct: number }[];
  income_growth_estimate: number;
  reinvestment_projection: { year: number; value: number; income: number }[];
  top_yielders: string[];
  sustainability_risks: string[];
  diversification_score: number;
  ai_summary: string;
}

export interface DividendScreenerResult {
  ticker: string;
  name: string;
  price: number;
  yield: number;
  payout_ratio: number;
  cagr_5y: number;
  consistency: number;
  sustainability: number;
  recommendation: string;
  score: number;
}

export interface DividendIntelligenceResponse {
  analysis?: DividendAnalysis;
  portfolio?: DividendPortfolioAnalysis;
  calendar?: DividendCalendar;
  screener?: DividendScreenerResult[];
}
