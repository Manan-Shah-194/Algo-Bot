export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  category: "market" | "macro" | "sector" | "event";
  parameters: ScenarioParameter[];
}

export interface ScenarioParameter {
  name: string;
  label: string;
  type: "percentage" | "absolute" | "boolean";
  default_value: number;
  min?: number;
  max?: number;
}

export interface HoldingImpact {
  ticker: string;
  current_value: number;
  projected_value: number;
  impact_pct: number;
  impact_amount: number;
  beta_exposure: number;
  sector: string;
  sensitivity: "high" | "medium" | "low";
}

export interface SectorImpactResult {
  sector: string;
  weight_pct: number;
  impact_pct: number;
  impact_amount: number;
  holdings_affected: number;
}

export interface StressScore {
  score: number; // 0-100, higher = more stress
  rating: "RESILIENT" | "MODERATE" | "VULNERABLE" | "CRITICAL";
  explanation: string;
}

export interface RecoveryEstimate {
  scenario: string;
  estimated_days: number;
  confidence: number;
  factors: string[];
}

export interface DiversificationEffectiveness {
  pre_stress_score: number;
  post_stress_score: number;
  cushion_pct: number;
  effective: boolean;
  explanation: string;
}

export interface SimulationResult {
  data_quality: "portfolio_based";
  assumptions: string[];
  scenario: ScenarioDefinition;
  parameter_values: Record<string, number>;
  portfolio_impact_pct: number;
  portfolio_impact_amount: number;
  expected_drawdown_pct: number;
  holdings_impacts: HoldingImpact[];
  sector_impacts: SectorImpactResult[];
  stress_score: StressScore;
  recovery: RecoveryEstimate;
  diversification: DiversificationEffectiveness;
  worst_affected: string[];
  least_affected: string[];
  generated_at: string;
}

export const PRESET_SCENARIOS: ScenarioDefinition[] = [
  {
    id: "nifty_crash",
    name: "NIFTY Crash",
    description: "What if NIFTY falls significantly?",
    category: "market",
    parameters: [{ name: "drop_pct", label: "NIFTY Drop %", type: "percentage", default_value: -10, min: -50, max: 0 }],
  },
  {
    id: "inflation_rise",
    name: "Inflation Rises",
    description: "What if inflation increases?",
    category: "macro",
    parameters: [{ name: "inflation_increase", label: "CPI Increase (bps)", type: "absolute", default_value: 200, min: 50, max: 500 }],
  },
  {
    id: "crude_spike",
    name: "Crude Oil Spike",
    description: "What if crude oil prices surge?",
    category: "macro",
    parameters: [{ name: "crude_change_pct", label: "Crude Change %", type: "percentage", default_value: 30, min: 10, max: 100 }],
  },
  {
    id: "rupee_depreciation",
    name: "Rupee Depreciation",
    description: "What if USD/INR rises sharply?",
    category: "macro",
    parameters: [{ name: "rupee_change_pct", label: "INR Depreciation %", type: "percentage", default_value: 5, min: 1, max: 20 }],
  },
  {
    id: "banking_crash",
    name: "Banking Sector Crash",
    description: "What if the banking sector crashes?",
    category: "sector",
    parameters: [{ name: "sector_drop_pct", label: "Banking Drop %", type: "percentage", default_value: -20, min: -50, max: 0 }],
  },
  {
    id: "it_rally",
    name: "IT Sector Rally",
    description: "What if IT sector rallies?",
    category: "sector",
    parameters: [{ name: "sector_rise_pct", label: "IT Rally %", type: "percentage", default_value: 15, min: 5, max: 50 }],
  },
  {
    id: "rate_hike",
    name: "Interest Rate Hike",
    description: "What if RBI raises rates?",
    category: "macro",
    parameters: [{ name: "rate_hike_bps", label: "Rate Hike (bps)", type: "absolute", default_value: 50, min: 25, max: 200 }],
  },
  {
    id: "recession",
    name: "Global Recession",
    description: "What if a global recession hits?",
    category: "event",
    parameters: [{ name: "severity", label: "Severity (1-10)", type: "absolute", default_value: 5, min: 1, max: 10 }],
  },
  {
    id: "2008_crisis",
    name: "2008 Financial Crisis",
    description: "What if a 2008-style financial crisis repeats? NIFTY fell 57%.",
    category: "event",
    parameters: [{ name: "drop_pct", label: "Market Drop %", type: "percentage", default_value: -57, min: -70, max: -30 }],
  },
  {
    id: "covid_crash",
    name: "COVID-19 Crash",
    description: "What if a pandemic crash like March 2020 repeats? NIFTY fell 35% in weeks.",
    category: "event",
    parameters: [{ name: "drop_pct", label: "Market Drop %", type: "percentage", default_value: -35, min: -50, max: -20 }],
  },
  {
    id: "rising_rates",
    name: "Rising Interest Rates",
    description: "What if aggressive rate hikes hit the market? Rate-sensitive sectors hit hardest.",
    category: "macro",
    parameters: [{ name: "rate_hike_bps", label: "Rate Hike (bps)", type: "absolute", default_value: 150, min: 50, max: 300 }],
  },
  {
    id: "geopolitical",
    name: "Geopolitical Crisis",
    description: "What if a major geopolitical event causes sector-specific 20-30% drops?",
    category: "event",
    parameters: [{ name: "severity", label: "Severity (1-10)", type: "absolute", default_value: 7, min: 1, max: 10 }],
  },
  {
    id: "prolonged_recession",
    name: "Prolonged Recession",
    description: "What if a 12-month recession drives markets down 25%?",
    category: "event",
    parameters: [{ name: "drop_pct", label: "Market Drop %", type: "percentage", default_value: -25, min: -40, max: -10 }],
  },
];
