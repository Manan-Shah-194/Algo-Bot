// Investment Research Workspace — public API.
//
// Import from this index:
//   import { generateResearchWorkspace, generateResearchSummary } from "@/lib/research";

export { generateResearchWorkspace } from "./workspace";
export type { WorkspaceOptions } from "./workspace";
export { generateResearchSummary } from "./summary";
export { buildPeerComparison } from "./peers";

export {
  buildBusinessOverview,
  buildCompetitivePosition,
  buildFundamentalAnalysis,
  buildTechnicalAnalysis,
  buildValuationAnalysis,
  buildRiskAnalysis,
  buildOpportunityAnalysis,
  buildTradePlanSection,
  buildExitStrategy,
  buildNewsSummary,
  buildInvestmentSummary,
} from "./sections";

export type {
  ResearchWorkspace,
  BusinessOverview,
  CompetitivePosition,
  FundamentalAnalysis,
  TechnicalAnalysis,
  ValuationAnalysis,
  RiskAnalysis,
  OpportunityAnalysis,
  TradePlanSection,
  ExitStrategy,
  PeerComparison,
  PeerEntry,
  NewsSummary,
  InvestmentSummary,
  ResearchSection,
} from "./types";

// Report generation
export { generateReport } from "./report";
export type { ReportOptions, GeneratedReport } from "./report";
export { renderSection, renderAllSections, DEFAULT_SECTIONS } from "./templates";
export type { ReportSection, SectionOutput } from "./templates";
export { exportResearchReport } from "./export";
export type { ExportFormat, ExportOptions, ExportResult } from "./export";
