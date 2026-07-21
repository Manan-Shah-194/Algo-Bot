// Portfolio Forecast Engine — type definitions.
// Predicts future portfolio behaviour using historical returns, volatility,
// correlation, allocation, and risk metrics. Does NOT predict stock prices.

export interface ForecastScenario {
  label: string;
  annual_return_pct: number;
  projected_value: number;
  probability_pct: number;
}

export interface MonteCarloResult {
  simulations: number;
  horizon_months: number;
  percentiles: {
    p5: number;
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
    p95: number;
  };
  expected_value: number;
  probability_of_loss: number;
  probability_of_beating_nifty: number;
  distribution: { bucket_min: number; bucket_max: number; count: number }[];
}

export interface ConfidenceInterval {
  horizon_months: number;
  low: number;
  mid: number;
  high: number;
  confidence_level: number;
}

export interface PerformanceProjection {
  month: number;
  best_case: number;
  expected: number;
  worst_case: number;
}

export interface PortfolioForecast {
  current_value: number;
  expected_annual_return_pct: number;
  expected_volatility_pct: number;
  max_drawdown_estimate_pct: number;
  scenarios: ForecastScenario[];
  monte_carlo: MonteCarloResult;
  confidence_intervals: ConfidenceInterval[];
  projections: PerformanceProjection[];
  risk_metrics: {
    sharpe_ratio: number | null;
    beta: number | null;
    var_95: number;
    cvar_95: number;
  };
  explanation: string[];
  generated_at: string;
}
