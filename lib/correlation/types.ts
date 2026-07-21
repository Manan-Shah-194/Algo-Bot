export interface CorrelationPair {
  ticker_a: string;
  ticker_b: string;
  correlation: number;
  strength: "strong_positive" | "moderate_positive" | "weak" | "moderate_negative" | "strong_negative";
  period_days: number;
}

export interface CorrelationMatrix {
  tickers: string[];
  matrix: number[][];
  period_days: number;
}

export interface SectorCorrelation {
  sector_a: string;
  sector_b: string;
  correlation: number;
  strength: CorrelationPair["strength"];
}

export interface DiversificationInsight {
  score: number;
  rating: "EXCELLENT" | "GOOD" | "FAIR" | "POOR";
  avg_correlation: number;
  highly_correlated_pairs: CorrelationPair[];
  low_correlation_opportunities: CorrelationPair[];
  explanation: string;
}

export interface RollingCorrelation {
  ticker_a: string;
  ticker_b: string;
  windows: { period: string; correlation: number }[];
  trend: "increasing" | "decreasing" | "stable";
}

export interface CorrelationReport {
  matrix: CorrelationMatrix;
  top_correlated: CorrelationPair[];
  least_correlated: CorrelationPair[];
  sector_correlations: SectorCorrelation[];
  diversification: DiversificationInsight;
  rolling: RollingCorrelation[];
  risk_clusters: string[][];
  generated_at: string;
}
