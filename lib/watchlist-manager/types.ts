export type WatchlistPriority = "high" | "medium" | "low" | "none";
export type WatchlistCategory = "momentum" | "value" | "growth" | "dividend" | "turnaround" | "speculative" | "defensive" | "other";
export type MonitorReason = "approaching_buy" | "earnings_upcoming" | "breakout_watch" | "support_test" | "sector_rotation" | "confidence_change" | "recommendation_change";

export interface WatchlistFolder {
  id: number;
  name: string;
  description: string;
  color: string | null;
  created_at: string;
}

export interface WatchlistMetadata {
  symbol: string;
  folder_id: number | null;
  tags: string[];
  notes: string;
  priority: number;
  added_reason: string;
  target_price: number | null;
  alert_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface WatchlistStockAnalysis {
  symbol: string;
  name: string;
  price: number;
  change_pct: number;
  recommendation: string;
  recommendation_score: number;
  category: WatchlistCategory;
  priority: WatchlistPriority;
  opportunities: string[];
  risks: string[];
  reasons_to_buy: string[];
  reasons_to_sell: string[];
  reasons_to_monitor: string[];
  confidence_change: number;
  sector: string;
  tags: string[];
  folder_id: number | null;
  notes: string;
}

export interface WatchlistHealthScore {
  score: number;
  rating: "excellent" | "good" | "fair" | "poor";
  diversification: number;
  quality_avg: number;
  opportunity_count: number;
  risk_count: number;
  sector_exposure: Record<string, number>;
  insights: string[];
}

export interface WatchlistSummary {
  total: number;
  buy_rated: number;
  sell_rated: number;
  hold_rated: number;
  avg_score: number;
  top_opportunities: string[];
  top_risks: string[];
  health: WatchlistHealthScore;
  sector_breakdown: { sector: string; count: number; pct: number }[];
  category_breakdown: { category: WatchlistCategory; count: number }[];
}

export interface WatchlistManagerResponse {
  stocks: WatchlistStockAnalysis[];
  summary: WatchlistSummary;
  folders: WatchlistFolder[];
}
