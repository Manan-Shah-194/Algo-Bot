// Portfolio Rebalancing Engine — type definitions.

export type RebalanceActionType = "BUY" | "SELL" | "REDUCE" | "HOLD" | "REPLACE";

export interface RebalanceAction {
  ticker: string;
  action: RebalanceActionType;
  current_weight_pct: number;
  target_weight_pct: number;
  current_value: number;
  delta_value: number;
  delta_shares: number;
  conviction: number;
  confidence: number;
  reasons: string[];
  replacement?: string;
}

export interface SectorAdjustment {
  sector: string;
  current_pct: number;
  target_pct: number;
  status: "overweight" | "underweight" | "balanced";
  adjustment_pct: number;
  affected_tickers: string[];
}

export interface RebalanceConstraints {
  max_position_pct: number;
  max_sector_pct: number;
  min_positions: number;
  max_turnover_pct: number;
  min_trade_value: number;
  preserve_tax_lots: boolean;
}

export const DEFAULT_CONSTRAINTS: RebalanceConstraints = {
  max_position_pct: 15,
  max_sector_pct: 30,
  min_positions: 8,
  max_turnover_pct: 30,
  min_trade_value: 5000,
  preserve_tax_lots: true,
};

export interface DiversificationImprovement {
  current_score: number;
  projected_score: number;
  improvement: number;
  current_hhi: number;
  projected_hhi: number;
}

export interface RiskImprovement {
  current_risk_score: number;
  projected_risk_score: number;
  improvement: number;
  current_high_risk_count: number;
  projected_high_risk_count: number;
}

export interface ConfidenceImprovement {
  current_avg_score: number;
  projected_avg_score: number;
  improvement: number;
}

export interface CashAllocation {
  current_cash: number;
  suggested_deployment: number;
  deployment_targets: { ticker: string; amount: number; reason: string }[];
  retain_cash: number;
  retain_reason: string;
}

export interface RebalancePlan {
  portfolio_score: number;
  actions: RebalanceAction[];
  sector_adjustments: SectorAdjustment[];
  diversification: DiversificationImprovement;
  risk: RiskImprovement;
  confidence: ConfidenceImprovement;
  cash_allocation: CashAllocation | null;
  explanation: string[];
  constraints_used: RebalanceConstraints;
  generated_at: string;
}
