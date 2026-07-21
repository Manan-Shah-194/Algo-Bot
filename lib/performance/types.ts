import type { Horizon } from "../scoring";

export type CallType = "Buy" | "Hold" | "Sell";

export interface RecHistoryRow {
  id: number;
  ticker: string;
  horizon: string;
  call: string;
  combined_score: number;
  technical_score: number | null;
  fundamental_score: number | null;
  valuation_score: number | null;
  sentiment_score: number | null;
  risk_score: number | null;
  confidence: number | null;
  data_quality: number | null;
  created_at: string;
}

export interface PricePoint {
  date: string;
  close: number;
}

export interface EvaluatedRecommendation {
  id: number;
  ticker: string;
  horizon: Horizon;
  call: CallType;
  combined_score: number;
  confidence: number | null;
  data_quality: number | null;
  factor_scores: {
    technical: number | null;
    fundamental: number | null;
    valuation: number | null;
    sentiment: number | null;
    risk: number | null;
  };
  recorded_at: string;
  price_at_rec: number | null;
  price_after: number | null;
  return_pct: number | null;
  benchmark_return_pct: number | null;
  relative_return_pct: number | null;
  holding_days: number | null;
  outcome: RecommendationOutcome;
}

export type RecommendationOutcome = "success" | "failure" | "neutral" | "pending";

export interface CallAccuracy {
  total: number;
  success: number;
  failure: number;
  neutral: number;
  pending: number;
  success_rate: number;
  failure_rate: number;
  avg_return: number;
  max_gain: number;
  max_loss: number;
}

export interface HorizonPerformance {
  horizon: Horizon;
  total: number;
  accuracy: CallAccuracy;
  buy_accuracy: CallAccuracy;
  hold_accuracy: CallAccuracy;
  sell_accuracy: CallAccuracy;
  avg_return: number;
  avg_holding_days: number;
}

export interface FactorContribution {
  factor: string;
  avg_score_success: number;
  avg_score_failure: number;
  correlation_with_return: number;
  predictive_value: number;
}

export interface ScoreBucketPerformance {
  bucket: string;
  range: [number, number];
  count: number;
  avg_return: number;
  success_rate: number;
  avg_score: number;
}

export interface BenchmarkComparison {
  portfolio_avg_return: number;
  benchmark_avg_return: number;
  alpha: number;
  outperformance_rate: number;
}

export interface RecommendationStatistics {
  total_recommendations: number;
  unique_tickers: number;
  date_range: { from: string; to: string } | null;
  call_distribution: { buy: number; hold: number; sell: number };
  avg_confidence: number;
  avg_data_quality: number;
  avg_combined_score: number;
}

export interface PerformanceSummary {
  headline: string;
  strengths: string[];
  weaknesses: string[];
  insights: string[];
}

export interface PerformanceAnalysis {
  overall_accuracy: CallAccuracy;
  horizon_performance: HorizonPerformance[];
  recommendation_statistics: RecommendationStatistics;
  factor_contributions: FactorContribution[];
  score_bucket_performance: ScoreBucketPerformance[];
  benchmark_comparison: BenchmarkComparison | null;
  evaluated_recommendations: EvaluatedRecommendation[];
  summary: PerformanceSummary;
  generated_at: string;
}

export interface PerformanceOptions {
  tickers?: string[];
  horizon?: Horizon;
  from?: string;
  to?: string;
  minDataQuality?: number;
}
