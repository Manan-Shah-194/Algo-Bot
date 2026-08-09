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
  allotment_date: string | null;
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

export interface IPOFinancials {
  revenue: { period: string; value: number }[];
  profit: { period: string; value: number }[];
  assets: { period: string; value: number }[];
  expenses: { period: string; value: number }[];
  eps: number | null;
  nav: number | null;
  roe: number | null;
  roce: number | null;
  pat_margin: number | null;
  ebitda_margin: number | null;
  debt_to_equity: number | null;
}

export interface IPOPeerComparison {
  name: string;
  eps: number | null;
  pe: number | null;
  ronw: number | null;
  nav: number | null;
}

export interface IPODetailData {
  company_name: string;
  detail_url: string | null;
  open_date: string | null;
  close_date: string | null;
  allotment_date: string | null;
  listing_date: string | null;
  lot_size: number | null;
  min_amount: number | null;
  issue_size: number | null;
  fresh_issue: string | null;
  offer_for_sale: string | null;
  listing_at: string | null;
  registrar: string | null;
  lead_managers: string | null;
  promoter_holding_pre: number | null;
  promoter_holding_post: number | null;
  qib_allocation: number | null;
  nii_allocation: number | null;
  retail_allocation: number | null;
  use_of_proceeds: string[];
  company_description: string | null;
  financials: IPOFinancials | null;
  peers: IPOPeerComparison[];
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
  peer_comparison: IPOPeerComparison[];
  ai_verdict: "subscribe" | "avoid" | "neutral";
  ai_reasoning: string;
}

export interface IPODashboard {
  upcoming: IPOEntry[];
  open: IPOEntry[];
  closed: IPOEntry[];
  recently_listed: IPOEntry[];
  performance_stats: {
    total_listed_ytd: number;
    avg_listing_gain: number;
    positive_listings_pct: number;
    best_listing: { name: string; gain_pct: number } | null;
    worst_listing: { name: string; gain_pct: number } | null;
  };
}

export interface IPOAIAnalysis {
  company_name: string;
  verdict: "strong_subscribe" | "subscribe" | "neutral" | "avoid" | "strong_avoid";
  confidence: number; // 0-100
  score: number; // 0-100 overall score
  listing_gain_estimate: { low: number; mid: number; high: number } | null;
  scores: {
    financials: number; // 0-100
    valuation: number;
    gmp_sentiment: number;
    promoter_quality: number;
    business_quality: number;
    risk: number; // 0-100 (higher = safer)
  };
  strengths: string[];
  risks: string[];
  detailed_reasoning: string;
  should_apply: boolean;
  category_size: string; // "retail" | "hni" | "both" | "avoid"
  allotment_probability_estimate: string;
}

export interface IPOWatchlistEntry {
  ipo_id: number;
  company_name: string;
  status: IPOStatus;
  notes: string;
  alert: boolean;
}
