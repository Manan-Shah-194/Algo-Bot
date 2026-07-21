// Opportunity Scanner 2.0 — type definitions.

import type { FundamentalIntelligence } from "./fundamentals";
import type { EntryReadinessResult } from "./entry-readiness";
import type { TradePlan } from "./trade-types";

// ── Eligibility ──────────────────────────────────────────────────────────────

export interface EligibilityFilter {
  min_data_quality: number;       // 0–100
  require_fundamentals: boolean;  // must have fundamental data
  require_financials: boolean;    // must have financial statements
  min_market_cap: number | null;  // in native currency, null = no filter
  min_avg_volume: number | null;  // minimum average daily volume, null = no filter
}

export const DEFAULT_ELIGIBILITY: EligibilityFilter = {
  min_data_quality: 40,
  require_fundamentals: false,
  require_financials: false,
  min_market_cap: null,
  min_avg_volume: null,
};

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];  // why it was excluded (if not eligible)
}

// ── Classifications ──────────────────────────────────────────────────────────

export type OpportunityClassification =
  | "STRONG_BUY_CANDIDATE"
  | "BUY_CANDIDATE"
  | "WATCH_FOR_ENTRY"
  | "NEUTRAL"
  | "AVOID";

export type SetupTag =
  | "TREND_CONTINUATION"
  | "BREAKOUT_CONFIRMED"
  | "BREAKOUT_UNCONFIRMED"
  | "PULLBACK_IN_UPTREND"
  | "MOMENTUM_IMPROVING"
  | "RS_LEADER"
  | "RS_IMPROVING"
  | "VOLATILITY_COMPRESSION"
  | "NEAR_SUPPORT"
  | "NEAR_RESISTANCE"
  | "TECHNICAL_BREAKDOWN"
  | "FUNDAMENTAL_QUALITY"
  | "ATTRACTIVE_VALUATION"
  | "EARNINGS_QUALITY"
  | "BUSINESS_QUALITY"
  | "HIGH_RISK"
  | "MIXED_SIGNAL";

export type EntryReadiness =
  | "READY"
  | "WAIT_FOR_CONFIRMATION"
  | "WAIT_FOR_PULLBACK"
  | "NOT_READY";

export interface EntryContext {
  readiness: EntryReadiness;
  reasons: string[];
  blockers: string[];
  guidance: string;
}

// ── Opportunity Result ───────────────────────────────────────────────────────

export interface OpportunityResult {
  ticker: string;

  // Recommendation engine output (existing)
  recommendation: "Buy" | "Hold" | "Sell";
  recommendation_score: number;
  recommendation_confidence: number;

  // Opportunity scanner output (independent from recommendation)
  opportunity_score: number;
  confidence: number;
  classification: OpportunityClassification;
  setup_tags: SetupTag[];
  entry: EntryContext;

  // Explainability
  reasons: string[];
  strengths: string[];
  concerns: string[];
  risks: string[]; // backward-compat alias for concerns

  // Context
  short_score: number;
  medium_score: number;
  long_score: number;
  rs_classification: string;
  data_quality: number;
  sector?: string;

  // Opportunity categories (classification engine)
  categories: OpportunityCategoryResult[];

  // Entry readiness (timing analysis, independent from recommendation)
  entry_readiness?: EntryReadinessResult;

  // Trade plan (actionable execution plan)
  trade_plan?: TradePlan;

  // Fundamental intelligence summary (for future chatbot)
  fundamental_summary?: {
    overall: number;
    business_quality: number;
    earnings_quality: number;
    profitability: number;
    growth: number;
  };
}

// ── Opportunity Categories ───────────────────────────────────────────────────

export type OpportunityCategoryType =
  | "QUALITY_COMPOUNDER"
  | "VALUE_OPPORTUNITY"
  | "TURNAROUND_CANDIDATE"
  | "MOMENTUM_LEADER"
  | "BREAKOUT_CANDIDATE"
  | "BREAK_AND_RETEST"
  | "HIGH_RELATIVE_STRENGTH"
  | "LOW_RISK_COMPOUNDER"
  | "RECOVERY_CANDIDATE"
  | "WATCHLIST_CANDIDATE";

export const CATEGORY_LABELS: Record<OpportunityCategoryType, string> = {
  QUALITY_COMPOUNDER: "Quality Compounder",
  VALUE_OPPORTUNITY: "Value Opportunity",
  TURNAROUND_CANDIDATE: "Turnaround Candidate",
  MOMENTUM_LEADER: "Momentum Leader",
  BREAKOUT_CANDIDATE: "Breakout Candidate",
  BREAK_AND_RETEST: "Break & Retest",
  HIGH_RELATIVE_STRENGTH: "High Relative Strength",
  LOW_RISK_COMPOUNDER: "Low Risk Compounder",
  RECOVERY_CANDIDATE: "Recovery Candidate",
  WATCHLIST_CANDIDATE: "Watchlist Candidate",
};

export interface OpportunityCategoryResult {
  type: OpportunityCategoryType;
  confidence: number; // 0–100
  reasons: string[];
  strengths: string[];
  concerns: string[];
}

// ── Scanner Output ───────────────────────────────────────────────────────────

export interface ScannerMeta {
  scanned: number;
  successful: number;
  eligible: number;
  filtered_out: number;
  failed_tickers: string[];
  eligibility_filter: EligibilityFilter;
  market_regime: {
    regime: string;
    confidence: number;
    evidence: string[];
  };
  generated_at: string;
}

export interface ScannerOutput {
  opportunities: OpportunityResult[];
  meta: ScannerMeta;
}
