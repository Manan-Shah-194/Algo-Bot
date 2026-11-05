export type AgentType = "technical" | "fundamental" | "valuation" | "risk" | "macro" | "portfolio" | "dividend" | "research" | "news" | "sentiment";

export interface AgentOutput {
  agent: AgentType;
  ticker: string;
  confidence: number;
  signal: "bullish" | "bearish" | "neutral";
  score: number;
  findings: string[];
  risks: string[];
  data: Record<string, any>;
  timestamp: string;
  method: "llm" | "deterministic";
  model?: string;
}

export interface AgentConflict {
  agents: [AgentType, AgentType];
  disagreement: string;
  resolution: string;
}

export interface OrchestratorResult {
  ticker: string;
  agents: AgentOutput[];
  consensus_signal: "bullish" | "bearish" | "neutral" | "mixed";
  consensus_confidence: number;
  consensus_score: number;
  conflicts: AgentConflict[];
  final_reasoning: string;
  key_findings: string[];
  key_risks: string[];
  agent_agreement_pct: number;
  strongest_signal: { agent: AgentType; signal: string; confidence: number };
  weakest_signal: { agent: AgentType; signal: string; confidence: number };
  recommended_action: string;
  data_sources: string[];
}

export interface MultiAgentConfig {
  agents?: AgentType[];
  ticker: string;
  include_portfolio_context?: boolean;
}
