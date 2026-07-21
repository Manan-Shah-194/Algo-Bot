// Portfolio AI Engine — public API.
//
// Import from this index:
//   import { analyzePortfolio, generateProactiveInsights, ... } from "@/lib/portfolio-ai";

export { analyzePortfolio } from "./analyzer";
export { fetchPortfolioSnapshot } from "./summary";
export { buildHoldingInsights, summarizeRecommendations, summarizePerformance } from "./insights";
export { analyzeAllocation } from "./allocation";
export { analyzeRisk } from "./risk";
export { generateProactiveInsights } from "./insight-engine";
export { generateAlerts } from "./alerts";
export { identifyOpportunities } from "./opportunities";

export type {
  HealthRating,
  HoldingInsight,
  ConcentrationWarning,
  AllocationInsight,
  PortfolioRecommendationSummary,
  PerformanceSummary,
  PortfolioHealthResult,
  PortfolioRiskAnalysis,
  PortfolioAllocationAnalysis,
} from "./types";

export type { PortfolioAlert, AlertSeverity, AlertCategory } from "./alerts";
export type { PortfolioOpportunity, OpportunityType } from "./opportunities";
export type { ProactiveInsights, PortfolioStrength, PortfolioRiskInsight } from "./insight-engine";
