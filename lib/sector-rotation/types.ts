export interface SectorPerformance {
  sector: string;
  tickers: string[];
  avg_return_1w: number;
  avg_return_1m: number;
  avg_return_3m: number;
  avg_return_6m: number;
  avg_score: number;
  momentum_score: number;
  relative_strength: number;
  trend: "bullish" | "bearish" | "neutral";
  rank: number;
}

export interface SectorMomentum {
  sector: string;
  short_term: number;
  medium_term: number;
  long_term: number;
  acceleration: number;
  signal: "strengthening" | "weakening" | "stable";
}

export interface RotationSignal {
  from_sector: string;
  to_sector: string;
  confidence: number;
  evidence: string[];
  detected_at: string;
}

export interface SectorLeadership {
  leaders: SectorPerformance[];
  laggards: SectorPerformance[];
  improving: string[];
  deteriorating: string[];
}

export interface IndustryPerformance {
  industry: string;
  sector: string;
  avg_return_1m: number;
  avg_score: number;
  ticker_count: number;
  trend: "bullish" | "bearish" | "neutral";
}

export interface SectorHeatmapEntry {
  sector: string;
  period: string;
  value: number;
}

export interface SectorOutlook {
  sector: string;
  outlook: "bullish" | "bearish" | "neutral";
  reasoning: string;
  catalysts: string[];
  risks: string[];
}

export interface SectorRotationReport {
  sectors: SectorPerformance[];
  momentum: SectorMomentum[];
  rotation_signals: RotationSignal[];
  leadership: SectorLeadership;
  top_industries: IndustryPerformance[];
  weakening_industries: IndustryPerformance[];
  heatmap: SectorHeatmapEntry[];
  outlooks: SectorOutlook[];
  market_phase: "expansion" | "peak" | "contraction" | "recovery";
  generated_at: string;
}
