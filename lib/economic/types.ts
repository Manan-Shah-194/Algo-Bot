// Economic Intelligence Dashboard — type definitions.

export interface EconomicIndicatorData {
  name: string;
  value: number;
  previous_value: number | null;
  change: number | null;
  change_pct: number | null;
  unit: string;
  trend: "rising" | "falling" | "stable";
  last_updated: string;
  source: string;
}

export interface MacroTrend {
  indicator: string;
  direction: "bullish" | "bearish" | "neutral";
  impact: string;
  affected_sectors: string[];
}

export interface SectorImpact {
  sector: string;
  impact: "positive" | "negative" | "neutral";
  reasoning: string;
  macro_drivers: string[];
}

export interface EconomicCalendarEvent {
  date: string;
  event: string;
  country: string;
  impact: "high" | "medium" | "low";
  previous: string | null;
  forecast: string | null;
  actual: string | null;
}

export interface MacroSummary {
  overall_outlook: "bullish" | "bearish" | "mixed" | "neutral";
  confidence: number;
  key_themes: string[];
  risks: string[];
  opportunities: string[];
}

export interface EconomicDashboard {
  indicators: EconomicIndicatorData[];
  trends: MacroTrend[];
  sector_impacts: SectorImpact[];
  calendar: EconomicCalendarEvent[];
  summary: MacroSummary;
  portfolio_exposure: PortfolioMacroExposure | null;
  generated_at: string;
}

export interface PortfolioMacroExposure {
  rate_sensitive_pct: number;
  commodity_sensitive_pct: number;
  export_sensitive_pct: number;
  defensive_pct: number;
  cyclical_pct: number;
  risk_factors: string[];
}
