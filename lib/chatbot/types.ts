// Chatbot tool layer — type definitions for structured tool responses.

export interface ToolResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// ── analyzeStock ────────────────────────────────────────────────────────────

export interface StockAnalysis {
  ticker: string;
  recommendation: "Buy" | "Hold" | "Sell";
  recommendation_score: number;
  confidence: number;
  horizon: string;
  factors: {
    technical: { score: number; available: boolean };
    fundamental: { score: number; available: boolean };
    valuation: { score: number; available: boolean };
    sentiment: { score: number; available: boolean };
    risk: { score: number; available: boolean };
  };
  horizons: {
    short: { call: string; score: number; confidence: number };
    medium: { call: string; score: number; confidence: number };
    long: { call: string; score: number; confidence: number };
  };
  technical_summary: {
    trend_score: number;
    momentum_score: number;
    trend_strength_score: number;
    volume_score: number;
    volatility_score: number;
  };
  relative_strength: {
    score: number;
    classification: string;
  };
  market_regime: {
    regime: string;
    confidence: number;
  };
  fundamental_intelligence?: {
    overall: number;
    business_quality: { score: number; available: boolean };
    earnings_quality: { score: number; available: boolean };
    profitability: { score: number; available: boolean };
    balance_sheet: { score: number; available: boolean };
    consistency: { score: number; available: boolean };
    business_growth: { score: number; available: boolean };
  };
  entry_readiness?: {
    entry_score: number;
    entry_bias: string;
    confidence: number;
    explanation: string;
  };
  trade_plan?: {
    entry_zone: { low: number; high: number; reason: string };
    stop_loss: { price: number; reason: string; distance_pct: number };
    targets: { price: number; label: string; reward_pct: number }[];
    risk_reward_ratio: number;
    holding_horizon: string;
    confidence: number;
    explanation: string;
  };
  news_sentiment?: {
    summary: string;
    news_count: number;
    positive: number;
    negative: number;
    neutral: number;
    headlines: { title: string; sentiment: string; score: number }[];
  };
  data_quality: number;
  reasoning: string;
}

// ── compareStocks ───────────────────────────────────────────────────────────

export interface StockComparison {
  stocks: StockComparisonEntry[];
  summary: string;
}

export interface StockComparisonEntry {
  ticker: string;
  recommendation: string;
  recommendation_score: number;
  opportunity_score: number;
  entry_score: number | null;
  risk_reward: number | null;
  relative_strength: number;
  rs_classification: string;
  data_quality: number;
  categories: string[];
}

// ── explainRecommendation ───────────────────────────────────────────────────

export interface RecommendationExplanation {
  ticker: string;
  call: string;
  score: number;
  confidence: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  factor_breakdown: {
    name: string;
    score: number;
    available: boolean;
    strengths: string[];
    weaknesses: string[];
  }[];
  horizon_breakdown: {
    horizon: string;
    call: string;
    score: number;
    confidence: number;
  }[];
}

// ── getOpportunityScan ──────────────────────────────────────────────────────

export interface OpportunityScanResult {
  opportunities: OpportunityScanEntry[];
  meta: {
    scanned: number;
    eligible: number;
    market_regime: string;
    generated_at: string;
  };
}

export interface OpportunityScanEntry {
  ticker: string;
  opportunity_score: number;
  classification: string;
  recommendation: string;
  entry_bias: string | null;
  risk_reward: number | null;
  categories: string[];
  strengths: string[];
  concerns: string[];
}

// ── getTradePlan ────────────────────────────────────────────────────────────

export interface TradePlanResult {
  ticker: string;
  recommendation: string;
  recommendation_score: number;
  entry_readiness: {
    entry_score: number;
    entry_bias: string;
    confidence: number;
  } | null;
  trade_plan: {
    entry_zone: { low: number; high: number; reason: string };
    stop_loss: { price: number; reason: string; distance_pct: number };
    targets: { price: number; label: string; reward_pct: number }[];
    risk_per_share: number;
    reward_per_share: number;
    risk_reward_ratio: number;
    holding_horizon: string;
    confidence: number;
    strengths: string[];
    concerns: string[];
    explanation: string;
  } | null;
}

// ── getExitReview ───────────────────────────────────────────────────────────

export interface ExitReviewResult {
  ticker: string;
  classification: string;
  trend: string;
  medium_score: number;
  long_score: number;
  rs_classification: string;
  reasons: string[];
  risks: string[];
  what_changed: string[];
  what_would_improve: string[];
  thesis_invalidated: boolean;
  data_quality: number;
}

// ── getRecommendationHistory ────────────────────────────────────────────────

export interface RecHistoryResult {
  ticker: string;
  entries: {
    call: string;
    combined_score: number;
    confidence: number;
    technical_score: number;
    fundamental_score: number;
    recorded_at: string;
    changes: string[];
  }[];
}

// ── getPortfolioSummary ─────────────────────────────────────────────────────

export interface PortfolioSummaryResult {
  total_invested: number;
  total_current: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  realized_pnl: number;
  dividend_income: number;
  total_return: number;
  total_return_pct: number;
  xirr: number | null;
  positions_count: number;
  positions: {
    ticker: string;
    quantity: number;
    avg_cost: number;
    invested: number;
    current_value: number | null;
    pnl: number | null;
    pnl_pct: number | null;
  }[];
}

// ── getPortfolioRisk ────────────────────────────────────────────────────────

export interface PortfolioRiskResult {
  max_drawdown: number;
  annualized_volatility: number | null;
  sharpe_ratio: number | null;
  portfolio_beta: number | null;
  nifty_return_pct: number | null;
  portfolio_return_pct: number;
  largest_position: { ticker: string; pct: number } | null;
  top3_concentration_pct: number;
}

// ── getPortfolioAllocation ──────────────────────────────────────────────────

export interface PortfolioAllocationResult {
  sector_allocation: { sector: string; pct: number }[];
  position_allocation: { ticker: string; pct: number; value: number }[];
  total_value: number;
}

// ── getMarketContext ────────────────────────────────────────────────────────

export interface MarketContextResult {
  regime: string;
  confidence: number;
  trend_direction: string;
  trend_strength: string;
  volatility_state: string;
  evidence: string[];
}
