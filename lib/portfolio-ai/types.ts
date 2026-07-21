// Portfolio AI Engine — type definitions.

export type HealthRating = "EXCELLENT" | "GOOD" | "FAIR" | "POOR" | "CRITICAL";

export interface HoldingInsight {
  ticker: string;
  recommendation: string;
  recommendation_score: number;
  entry_score: number | null;
  risk_reward: number | null;
  pnl_pct: number | null;
  current_value: number | null;
  weight_pct: number;
  rs_classification: string;
  exit_classification?: string;
  categories: string[];
  concerns: string[];
}

export interface ConcentrationWarning {
  type: "position" | "sector";
  name: string;
  pct: number;
  threshold: number;
  severity: "high" | "medium" | "low";
  message: string;
}

export interface AllocationInsight {
  type: "sector_heavy" | "sector_missing" | "position_oversized" | "underdiversified" | "well_diversified";
  message: string;
  severity: "info" | "warning" | "critical";
}

export interface PortfolioRecommendationSummary {
  buy_count: number;
  hold_count: number;
  sell_count: number;
  buy_tickers: string[];
  hold_tickers: string[];
  sell_tickers: string[];
  avg_score: number;
  strongest_conviction: { ticker: string; score: number; call: string } | null;
}

export interface PerformanceSummary {
  best_performers: { ticker: string; pnl_pct: number }[];
  worst_performers: { ticker: string; pnl_pct: number }[];
  total_winners: number;
  total_losers: number;
  win_rate: number;
  total_unrealized_gain: number;
  total_unrealized_loss: number;
}

export interface PortfolioHealthResult {
  health_rating: HealthRating;
  health_score: number;
  diversification_score: number;
  risk_score: number;
  strongest_holdings: HoldingInsight[];
  weakest_holdings: HoldingInsight[];
  attention_needed: HoldingInsight[];
  concentration_warnings: ConcentrationWarning[];
  allocation_insights: AllocationInsight[];
  recommendation_summary: PortfolioRecommendationSummary;
  performance_summary: PerformanceSummary;
  opportunities: { ticker: string; score: number; categories: string[] }[];
  explanation: string;
  generated_at: string;
}

export interface PortfolioRiskAnalysis {
  risk_score: number;
  risk_rating: "LOW" | "MODERATE" | "HIGH" | "VERY_HIGH";
  max_drawdown_pct: number;
  volatility_pct: number | null;
  beta: number | null;
  sharpe: number | null;
  largest_position: { ticker: string; pct: number } | null;
  top3_concentration_pct: number;
  high_risk_holdings: { ticker: string; reason: string; weight_pct: number }[];
  weak_rr_holdings: { ticker: string; risk_reward: number | null; weight_pct: number }[];
  explanation: string;
}

export interface PortfolioAllocationAnalysis {
  diversification_score: number;
  diversification_rating: "EXCELLENT" | "GOOD" | "FAIR" | "POOR";
  sector_count: number;
  position_count: number;
  hhi_index: number;
  sector_allocation: { sector: string; pct: number }[];
  position_allocation: { ticker: string; pct: number; value: number }[];
  concentration_warnings: ConcentrationWarning[];
  allocation_insights: AllocationInsight[];
  explanation: string;
}
