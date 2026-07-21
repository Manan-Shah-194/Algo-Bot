export interface QuarterlyResult {
  quarter: string; // "Q1 FY25"
  period_end: string; // ISO date
  revenue: number | null;
  revenue_prev_quarter: number | null;
  revenue_prev_year: number | null;
  net_income: number | null;
  net_income_prev_quarter: number | null;
  net_income_prev_year: number | null;
  eps: number | null;
  eps_prev_quarter: number | null;
  eps_prev_year: number | null;
  operating_margin: number | null;
  profit_margin: number | null;
  revenue_growth_yoy: number | null;
  revenue_growth_qoq: number | null;
  profit_growth_yoy: number | null;
  profit_growth_qoq: number | null;
  eps_growth_yoy: number | null;
}

export interface EarningsSurprise {
  metric: string;
  expected: number | null;
  actual: number;
  surprise_pct: number | null;
  direction: "beat" | "miss" | "inline";
}

export interface EarningsTrend {
  metric: string;
  values: { quarter: string; value: number }[];
  direction: "improving" | "declining" | "stable" | "volatile";
  slope: number;
}

export interface EarningsSignal {
  type: "positive" | "negative";
  category: string;
  message: string;
  severity: "high" | "medium" | "low";
}

export interface EarningsQuality {
  score: number; // 0-100
  rating: "EXCELLENT" | "GOOD" | "FAIR" | "POOR";
  revenue_quality: number;
  profit_quality: number;
  consistency: number;
  margin_trend: number;
  factors: string[];
}

export interface EarningsImpact {
  recommendation_alignment: "supports" | "contradicts" | "neutral";
  impact_summary: string;
  key_takeaways: string[];
}

export interface EarningsReport {
  ticker: string;
  company_name: string;
  latest_quarter: QuarterlyResult | null;
  quarterly_history: QuarterlyResult[];
  surprises: EarningsSurprise[];
  trends: EarningsTrend[];
  quality: EarningsQuality;
  positive_signals: EarningsSignal[];
  negative_signals: EarningsSignal[];
  impact: EarningsImpact;
  summary: string;
  generated_at: string;
}
