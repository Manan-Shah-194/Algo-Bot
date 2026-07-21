export type SmartAlertPriority = "critical" | "high" | "medium" | "low";

export type SmartAlertCategory =
  | "recommendation_change"
  | "confidence_shift"
  | "fundamental_deterioration"
  | "valuation_opportunity"
  | "sector_rotation"
  | "risk_increase"
  | "diversification_warning"
  | "earnings_event"
  | "macro_impact"
  | "unusual_opportunity";

export interface SmartAlert {
  id: string;
  category: SmartAlertCategory;
  priority: SmartAlertPriority;
  title: string;
  message: string;
  reason: string;
  affected_tickers: string[];
  suggested_action: string;
  confidence: number;
  data: Record<string, any>;
  created_at: string;
  read: boolean;
}

export interface SmartAlertSummary {
  total: number;
  by_priority: Record<SmartAlertPriority, number>;
  by_category: Record<string, number>;
  critical_count: number;
  unread_count: number;
}

export interface SmartAlertResponse {
  alerts: SmartAlert[];
  summary: SmartAlertSummary;
  generated_at: string;
}
