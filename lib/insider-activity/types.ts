export type InsiderCategory = "promoter" | "fii" | "dii" | "mutual_fund" | "institutional" | "retail";
export type ActivityType = "buy" | "sell" | "pledge" | "release";

export interface ShareholdingEntry {
  category: InsiderCategory;
  pct: number;
  change: number;
  quarter: string;
}

export interface InsiderTransaction {
  category: InsiderCategory;
  type: ActivityType;
  shares: number;
  value: number;
  date: string;
  person_name?: string;
}

export interface OwnershipTrend {
  category: InsiderCategory;
  current_pct: number;
  change_1q: number;
  change_1y: number;
  trend: "increasing" | "decreasing" | "stable";
}

export interface PledgeData {
  promoter_pledge_pct: number;
  change_1q: number;
  risk_level: "high" | "medium" | "low" | "none";
  note: string;
}

export interface InsiderAnalysis {
  ticker: string;
  name: string;
  shareholding: ShareholdingEntry[];
  ownership_trends: OwnershipTrend[];
  recent_transactions: InsiderTransaction[];
  pledge_data: PledgeData;
  signals: InsiderSignal[];
  confidence_impact: string;
  ai_summary: string;
}

export interface InsiderSignal {
  type: "bullish" | "bearish" | "neutral";
  message: string;
  category: InsiderCategory;
  significance: "high" | "medium" | "low";
}

export interface SectorOwnershipTrend {
  sector: string;
  avg_promoter_pct: number;
  avg_fii_pct: number;
  avg_dii_pct: number;
  fii_trend: "increasing" | "decreasing" | "stable";
  dii_trend: "increasing" | "decreasing" | "stable";
}
