export interface Holding {
  id: number;
  ticker: string;
  exchange: string;
  quantity: number;
  avg_buy_price: number;
  date_added: string;
}

export interface Quote {
  ltp: number;
  name: string;
  change_pct: number;
  week52_high?: number;
  week52_low?: number;
}

/** "high" when LTP is within 5% of the 52-week high, "low" when within 5% of the low. */
export function week52Proximity(q: Quote | undefined | null): "high" | "low" | null {
  if (!q?.ltp) return null;
  if (q.week52_high && q.ltp >= q.week52_high * 0.95) return "high";
  if (q.week52_low && q.ltp <= q.week52_low * 1.05) return "low";
  return null;
}

export interface FactorScore {
  score: number;
  available: boolean;
  strengths: string[];
  weaknesses: string[];
}

export interface FactorBreakdown {
  technical: FactorScore;
  fundamental: FactorScore;
  valuation: FactorScore;
  sentiment: FactorScore;
  risk: FactorScore;
}

export type Horizon = "short" | "medium" | "long";

export interface HorizonResult {
  horizon: Horizon;
  call: "Buy" | "Hold" | "Sell";
  combined_score: number;
  confidence: number;
  weights: Record<string, number>;
}

export interface RecommendationDetails {
  p_up: number;
  p_nu: number;
  p_dn: number;
  scenario_score: number;
  sentiment_label: string;
  news_count: number;
  positive: number;
  negative: number;
  neutral: number;
}

export interface TechnicalDetails {
  trend_score: number;
  momentum_score: number;
  trend_strength_score: number;
  volatility_score: number;
  volume_score: number;
  support_resistance_score: number;
}

export interface MarketContext {
  regime: string;
  regime_confidence: number;
  evidence: string[];
}

export interface RelativeStrengthOutput {
  score: number;
  classification: string;
  relative_1m: number | null;
  relative_3m: number | null;
  relative_6m: number | null;
  relative_12m: number | null;
}

export interface Recommendation {
  ticker: string;
  call: "Buy" | "Hold" | "Sell";
  confidence: number;
  combined_score: number;
  technical_score: number;
  sentiment_score: number;
  reasoning: string;
  details: RecommendationDetails;
  factors?: FactorBreakdown;
  horizons?: Record<Horizon, HorizonResult>;
  data_quality?: number;
  technical_details?: TechnicalDetails;
  market_context?: MarketContext;
  relative_strength?: RelativeStrengthOutput;
  error?: string;
}

// ── Transactions ────────────────────────────────────────────────────────────

export type TransactionType = "BUY" | "SELL" | "DIVIDEND";

export interface Transaction {
  id: number;
  ticker: string;
  exchange: string;
  type: TransactionType;
  quantity: number;
  price: number;
  fees: number;
  date: string;
  notes: string | null;
  created_at: string;
}

// ── Investment Thesis ───────────────────────────────────────────────────────

export interface Thesis {
  id: number;
  ticker: string;
  thesis: string;
  target_price: number | null;
  invalidation_price: number | null;
  holding_period: string | null;
  expected_cagr: number | null;
  risk_level: string | null;
  review_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// ── Alert Rules ─────────────────────────────────────────────────────────────

export type AlertRuleType = "price_above" | "price_below" | "rsi_above" | "rsi_below" | "score_above" | "score_below" | "call_change" | "daily_pct_above" | "daily_pct_below";

export interface AlertRule {
  id: number;
  ticker: string;
  rule_type: AlertRuleType;
  threshold: number;
  enabled: number;
  last_triggered_at: string | null;
  cooldown_minutes: number;
  created_at: string;
}
