export interface ResearchNote {
  id: number;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string[];
  linked_tickers: string[];
  favorite: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export type NoteCategory =
  | "general"
  | "stock_analysis"
  | "sector_analysis"
  | "portfolio"
  | "macro"
  | "earnings"
  | "thesis"
  | "watchlist"
  | "trade_idea";

export const NOTE_CATEGORIES: { value: NoteCategory; label: string }[] = [
  { value: "general", label: "General" },
  { value: "stock_analysis", label: "Stock Analysis" },
  { value: "sector_analysis", label: "Sector Analysis" },
  { value: "portfolio", label: "Portfolio" },
  { value: "macro", label: "Macro / Economy" },
  { value: "earnings", label: "Earnings" },
  { value: "thesis", label: "Investment Thesis" },
  { value: "watchlist", label: "Watchlist" },
  { value: "trade_idea", label: "Trade Idea" },
];

export interface NoteSummary {
  key_points: string[];
  action_items: string[];
  sentiment: "bullish" | "bearish" | "neutral" | "mixed";
  linked_themes: string[];
}

export interface NoteSearchParams {
  query?: string;
  category?: NoteCategory;
  tags?: string[];
  ticker?: string;
  favorite?: boolean;
  archived?: boolean;
  limit?: number;
  offset?: number;
}
