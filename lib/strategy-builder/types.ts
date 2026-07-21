export type RuleField =
  | "pe_ratio" | "pb_ratio" | "roe" | "roce" | "eps"
  | "revenue_growth" | "profit_growth" | "debt_to_equity"
  | "dividend_yield" | "market_cap" | "change_pct"
  | "recommendation_score" | "recommendation_call";

export type RuleOperator = "gt" | "lt" | "gte" | "lte" | "eq" | "between";

export interface StrategyRule {
  id: string;
  field: RuleField;
  operator: RuleOperator;
  value: number | string;
  value2?: number;
  label: string;
}

export interface ConditionGroup {
  logic: "AND" | "OR";
  rules: StrategyRule[];
}

export interface SavedStrategy {
  id: number;
  name: string;
  description: string;
  rules: ConditionGroup[];
  last_run_at: string | null;
  last_result_count: number | null;
  created_at: string;
  updated_at: string;
}

export interface StrategyResult {
  ticker: string;
  name: string;
  ltp: number;
  change_pct: number;
  recommendation?: string;
  score?: number;
  matched_rules: string[];
  metrics: Record<string, number | string | null>;
}

export interface StrategyRunResult {
  strategy: SavedStrategy;
  results: StrategyResult[];
  total_scanned: number;
  generated_at: string;
}

export const RULE_FIELDS: { value: RuleField; label: string; unit: string }[] = [
  { value: "pe_ratio", label: "PE Ratio", unit: "x" },
  { value: "pb_ratio", label: "Price/Book", unit: "x" },
  { value: "roe", label: "Return on Equity", unit: "%" },
  { value: "roce", label: "ROCE", unit: "%" },
  { value: "eps", label: "EPS", unit: "₹" },
  { value: "revenue_growth", label: "Revenue Growth", unit: "%" },
  { value: "profit_growth", label: "Profit Growth", unit: "%" },
  { value: "debt_to_equity", label: "Debt/Equity", unit: "x" },
  { value: "dividend_yield", label: "Dividend Yield", unit: "%" },
  { value: "market_cap", label: "Market Cap", unit: "Cr" },
  { value: "change_pct", label: "Daily Change", unit: "%" },
  { value: "recommendation_score", label: "AI Score", unit: "/100" },
  { value: "recommendation_call", label: "AI Call", unit: "" },
];
