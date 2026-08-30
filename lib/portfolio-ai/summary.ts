// Portfolio AI — summary builder. Produces structured portfolio summaries
// by combining outputs from existing chatbot tools.

import {
  getPortfolioSummary,
  getPortfolioRisk,
  getPortfolioAllocation,
  getMarketContext,
} from "../chatbot/tools";
import type {
  PortfolioSummaryResult,
  PortfolioRiskResult,
  PortfolioAllocationResult,
  MarketContextResult,
} from "../chatbot/types";

export interface PortfolioSnapshot {
  summary: PortfolioSummaryResult | null;
  risk: PortfolioRiskResult | null;
  allocation: PortfolioAllocationResult | null;
  market: MarketContextResult | null;
}

export async function fetchPortfolioSnapshot(userId?: string): Promise<PortfolioSnapshot> {
  const [summaryRes, riskRes, allocRes, marketRes] = await Promise.allSettled([
    getPortfolioSummary(userId),
    getPortfolioRisk(userId),
    getPortfolioAllocation(userId),
    getMarketContext(),
  ]);

  return {
    summary: summaryRes.status === "fulfilled" && summaryRes.value.success ? summaryRes.value.data! : null,
    risk: riskRes.status === "fulfilled" && riskRes.value.success ? riskRes.value.data! : null,
    allocation: allocRes.status === "fulfilled" && allocRes.value.success ? allocRes.value.data! : null,
    market: marketRes.status === "fulfilled" && marketRes.value.success ? marketRes.value.data! : null,
  };
}
