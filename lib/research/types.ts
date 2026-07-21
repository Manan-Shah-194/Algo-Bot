// Investment Research Workspace — type definitions.

export interface ResearchSection {
  id: string;
  title: string;
  available: boolean;
  data: unknown;
}

export interface BusinessOverview {
  name: string;
  sector: string | null;
  industry: string | null;
  summary: string | null;
  country: string | null;
  employees: number | null;
  market_cap: number | null;
  website: string | null;
}

export interface CompetitivePosition {
  strengths: string[];
  weaknesses: string[];
  rs_classification: string;
  rs_score: number;
  business_quality_score: number;
  business_quality_available: boolean;
}

export interface FundamentalAnalysis {
  overall_score: number;
  available: boolean;
  sub_scores: {
    business_growth: { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
    profitability: { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
    balance_sheet: { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
    earnings_quality: { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
    consistency: { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
    business_quality: { score: number; available: boolean; strengths: string[]; weaknesses: string[] };
  };
}

export interface TechnicalAnalysis {
  trend_score: number;
  momentum_score: number;
  trend_strength_score: number;
  volume_score: number;
  volatility_score: number;
  support_resistance_score: number;
  overall_score: number;
  rs_score: number;
  rs_classification: string;
  regime: string;
  regime_confidence: number;
  entry_readiness: {
    entry_score: number;
    entry_bias: string;
    confidence: number;
    explanation: string;
    strengths: string[];
    concerns: string[];
  } | null;
  strengths: string[];
  weaknesses: string[];
}

export interface ValuationAnalysis {
  score: number;
  available: boolean;
  pe_trailing: number | null;
  pe_forward: number | null;
  price_to_book: number | null;
  peg_ratio: number | null;
  earnings_yield: number | null;
  dividend_yield: number | null;
  strengths: string[];
  weaknesses: string[];
}

export interface RiskAnalysis {
  score: number;
  available: boolean;
  beta: number | null;
  volatility_score: number;
  max_drawdown_pct: number | null;
  strengths: string[];
  weaknesses: string[];
}

export interface OpportunityAnalysis {
  opportunity_score: number;
  classification: string;
  categories: { type: string; confidence: number }[];
  strengths: string[];
  concerns: string[];
}

export interface TradePlanSection {
  available: boolean;
  entry_zone: { low: number; high: number; reason: string } | null;
  stop_loss: { price: number; reason: string; distance_pct: number } | null;
  targets: { price: number; label: string; reward_pct: number }[];
  risk_reward_ratio: number | null;
  holding_horizon: string | null;
  confidence: number | null;
  strengths: string[];
  concerns: string[];
}

export interface ExitStrategy {
  available: boolean;
  classification: string | null;
  trend: string | null;
  reasons: string[];
  risks: string[];
  what_changed: string[];
  what_would_improve: string[];
  thesis_invalidated: boolean;
}

export interface PeerComparison {
  peers: PeerEntry[];
  summary: string;
}

export interface PeerEntry {
  ticker: string;
  recommendation: string;
  score: number;
  rs_score: number;
  rs_classification: string;
  opportunity_score: number;
}

export interface NewsSummary {
  headline_count: number;
  sentiment_label: string;
  positive_pct: number;
  negative_pct: number;
  neutral_pct: number;
  news_count: number;
}

export interface InvestmentSummary {
  ticker: string;
  short_term: { call: string; score: number; confidence: number };
  medium_term: { call: string; score: number; confidence: number };
  long_term: { call: string; score: number; confidence: number };
  overall_conviction: "HIGH" | "MODERATE" | "LOW";
  key_strengths: string[];
  key_risks: string[];
  data_quality: number;
}

export interface ResearchWorkspace {
  ticker: string;
  generated_at: string;
  business_overview: BusinessOverview;
  competitive_position: CompetitivePosition;
  fundamental_analysis: FundamentalAnalysis;
  technical_analysis: TechnicalAnalysis;
  valuation_analysis: ValuationAnalysis;
  risk_analysis: RiskAnalysis;
  opportunity_analysis: OpportunityAnalysis;
  trade_plan: TradePlanSection;
  exit_strategy: ExitStrategy;
  peer_comparison: PeerComparison;
  news_summary: NewsSummary;
  investment_summary: InvestmentSummary;
}
