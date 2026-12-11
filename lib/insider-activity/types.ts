export type InsiderCategory = "promoter" | "fii" | "dii" | "mutual_fund" | "institutional" | "retail";
export type ActivityType = "buy" | "sell" | "pledge" | "release";

export interface ShareholdingEntry {
  category: InsiderCategory;
  pct: number;
  change: number;
  quarter: string;
}

export interface QuarterlyShareholding {
  quarter_end: string;
  quarter_label: string;
  filing_date: string | null;
  submission_date: string | null;
  source_url: string | null;
  promoter_pct: number | null;
  fii_pct: number | null;
  dii_pct: number | null;
  public_pct: number | null;
  pledge_pct: number | null;
}

export interface QuarterlyCompanyActivity {
  symbol: string;
  quarters: QuarterlyShareholding[];
  latest_quarter: string;
  fii_change_qoq: number | null;
  fii_rel_change_qoq?: number | null;
  dii_change_qoq: number | null;
  dii_rel_change_qoq?: number | null;
  promoter_change_qoq?: number | null;
  fii_change_period: number | null;
  dii_change_period: number | null;
  combined_change_qoq: number | null;
  combined_change_period: number | null;
  data_quality: "verified" | "partial" | "unavailable";
}

export interface TickerInstitutionalSignal {
  symbol: string;
  latest_quarter: string;
  prev_quarter: string | null;
  fii_curr_pct: number | null;
  fii_prev_pct: number | null;
  fii_change_qoq: number | null;
  fii_rel_change_qoq: number | null;
  dii_curr_pct: number | null;
  dii_prev_pct: number | null;
  dii_change_qoq: number | null;
  dii_rel_change_qoq: number | null;
  promoter_curr_pct: number | null;
  promoter_change_qoq: number | null;
  institutional_score: number;
  stance: "accumulating" | "distributing" | "mixed" | "neutral";
  summary: string;
}

export interface QuarterlyInstitutionalActivityResponse {
  as_of_date: string;
  quarter_ends: string[];
  companies: QuarterlyCompanyActivity[];
  top_fii_increase: QuarterlyCompanyActivity[];
  top_fii_decrease: QuarterlyCompanyActivity[];
  top_dii_increase: QuarterlyCompanyActivity[];
  top_dii_decrease: QuarterlyCompanyActivity[];
  top_combined_increase: QuarterlyCompanyActivity[];
  top_combined_decrease: QuarterlyCompanyActivity[];
  top_combined_movement: QuarterlyCompanyActivity[];
  coverage_note: string;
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
  prev_pct?: number | null;
  change_1q: number;
  rel_change_1q?: number | null;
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
  as_of_date: string;
  data_source: string;
  coverage_note: string;
  quarterly_shareholding: QuarterlyShareholding[];
}

export interface InstitutionalMarketActivity {
  as_of_date: string;
  fii_buy: number;
  fii_sell: number;
  fii_net: number;
  fii_net_pct: number;
  dii_buy: number;
  dii_sell: number;
  dii_net: number;
  dii_net_pct: number;
  combined_net: number;
}

export interface InstitutionalCompanyActivity {
  symbol: string;
  reported_buy: number;
  reported_sell: number;
  reported_net: number;
  fii_buy: number;
  fii_sell: number;
  fii_net: number;
  dii_buy: number;
  dii_sell: number;
  dii_net: number;
  total_value: number;
  deal_count: number;
  last_date: string;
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
