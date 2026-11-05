export interface CopilotMessage {
  role: "user" | "assistant";
  content: string;
  data?: any;
  intent?: CopilotIntent;
  suggestions?: string[];
  timestamp: string;
}

export type CopilotIntent =
  | "portfolio_analysis"
  | "stock_analysis"
  | "buy_analysis"
  | "stock_comparison"
  | "explain_recommendation"
  | "risk_analysis"
  | "sector_analysis"
  | "macro_analysis"
  | "opportunities"
  | "alerts_summary"
  | "research_summary"
  | "diversification"
  | "earnings_analysis"
  | "watchlist_analysis"
  | "journal_query"
  | "dividend_analysis"
  | "insider_analysis"
  | "ipo_query"
  | "multi_agent_analysis"
  | "general";

export interface CopilotConversation {
  id: number;
  title: string;
  messages: CopilotMessage[];
  created_at: string;
  updated_at: string;
}

export interface IntentMatch {
  intent: CopilotIntent;
  confidence: number;
  entities: Record<string, string>;
}
