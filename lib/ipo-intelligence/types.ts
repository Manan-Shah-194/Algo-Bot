export type IPOStatus = "upcoming" | "open" | "closed" | "listed" | "withdrawn";

export interface IPOEntry {
  id: number;
  company_name: string;
  symbol: string | null;
  issue_size: number | null;
  price_band_low: number | null;
  price_band_high: number | null;
  open_date: string | null;
  close_date: string | null;
  listing_date: string | null;
  status: IPOStatus;
  gmp: number | null;
  subscription_retail: number | null;
  subscription_hni: number | null;
  subscription_qib: number | null;
  listing_price: number | null;
  current_price: number | null;
  notes: string;
  ai_summary: string;
  created_at: string;
  updated_at: string;
}

export interface IPOAnalysis {
  entry: IPOEntry;
  listing_gain_pct: number | null;
  current_gain_pct: number | null;
  total_subscription: number | null;
  allotment_probability: number | null;
  risk_factors: string[];
  strengths: string[];
  valuation_assessment: string;
  peer_comparison: { name: string; pe: number; market_cap: number }[];
  ai_verdict: "subscribe" | "avoid" | "neutral";
  ai_reasoning: string;
}

export interface IPODashboard {
  upcoming: IPOEntry[];
  open: IPOEntry[];
  recently_listed: IPOEntry[];
  performance_stats: {
    total_listed_ytd: number;
    avg_listing_gain: number;
    positive_listings_pct: number;
    best_listing: { name: string; gain_pct: number } | null;
    worst_listing: { name: string; gain_pct: number } | null;
  };
}

export interface IPOWatchlistEntry {
  ipo_id: number;
  company_name: string;
  status: IPOStatus;
  notes: string;
  alert: boolean;
}
