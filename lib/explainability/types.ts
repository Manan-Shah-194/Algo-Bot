// Recommendation Explainability Engine — type definitions.
// Explains WHY the recommendation engine produced its output.
// NEVER calculates new recommendations — only consumes existing outputs.

export interface FactorContribution {
  factor: string;
  score: number;
  weight: number;
  weighted_contribution: number;
  available: boolean;
  strengths: string[];
  weaknesses: string[];
  verdict: "strong" | "moderate" | "weak" | "unavailable";
}

export interface ReasoningNode {
  label: string;
  score: number;
  children: ReasoningNode[];
  evidence: string[];
}

export interface ScoreBreakdown {
  horizon: string;
  call: string;
  total_score: number;
  confidence: number;
  factors: FactorContribution[];
}

export interface ChangeItem {
  metric: string;
  previous: number | string | null;
  current: number | string;
  direction: "improved" | "worsened" | "unchanged";
  significance: "high" | "medium" | "low";
}

export interface ExplainabilityReport {
  ticker: string;
  call: string;
  score: number;
  confidence: number;
  data_quality: number;

  top_reasons: string[];
  score_breakdowns: ScoreBreakdown[];
  reasoning_tree: ReasoningNode;
  changes_since_last: ChangeItem[];

  technical_contribution: FactorContribution;
  fundamental_contribution: FactorContribution;
  valuation_contribution: FactorContribution;
  sentiment_contribution: FactorContribution;
  risk_contribution: FactorContribution;

  strengths: string[];
  weaknesses: string[];
  confidence_explanation: string;

  generated_at: string;
}
