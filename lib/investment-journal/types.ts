export type JournalEntryType = "buy" | "sell" | "hold" | "research" | "review" | "lesson" | "general";
export type JournalMood = "confident" | "anxious" | "neutral" | "excited" | "fearful" | "uncertain";
export type JournalCategory = "general" | "trade" | "portfolio" | "research" | "review" | "lesson" | "mistake" | "strategy";

export interface JournalEntry {
  id: number;
  title: string;
  content: string;
  entry_type: JournalEntryType;
  mood: JournalMood | null;
  confidence_before: number | null;
  confidence_after: number | null;
  expected_return: number | null;
  actual_return: number | null;
  linked_tickers: string[];
  linked_portfolios: string[];
  tags: string[];
  category: JournalCategory;
  lessons: string[];
  mistakes: string[];
  favorite: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface JournalSummary {
  total_entries: number;
  entries_this_month: number;
  avg_confidence: number;
  common_mistakes: { mistake: string; count: number }[];
  common_lessons: { lesson: string; count: number }[];
  mood_distribution: Record<JournalMood, number>;
  most_journaled_tickers: { ticker: string; count: number }[];
  behavior_insights: string[];
  performance_correlation: string;
}

export interface JournalSearchParams {
  q?: string;
  category?: JournalCategory;
  entry_type?: JournalEntryType;
  ticker?: string;
  tag?: string;
  favorite?: boolean;
  archived?: boolean;
  from?: string;
  to?: string;
  limit?: number;
}

export interface MonthlyReview {
  month: string;
  total_entries: number;
  trades_logged: number;
  avg_confidence: number;
  top_lessons: string[];
  top_mistakes: string[];
  mood_trend: string;
  tickers_mentioned: string[];
  performance_notes: string;
}
