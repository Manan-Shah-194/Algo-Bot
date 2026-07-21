// Research Workspace — main orchestrator. Produces a complete research report
// for any stock by aggregating outputs from all existing engines.
// No calculations are performed here — pure aggregation.

import { computeScoring, type ScoringResult } from "../scoring";
import { assessOpportunity } from "../opportunities";
import { generateTradePlan } from "../trade-plan";
import { assessExitReview } from "../exit-review";
import { getProvider } from "../data-providers";
import type { Fundamentals } from "../data-providers";
import { buildPeerComparison } from "./peers";
import {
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
import type { ResearchWorkspace } from "./types";

export interface WorkspaceOptions {
  includePeers?: boolean;
  includeExitReview?: boolean;
}

export async function generateResearchWorkspace(
  symbol: string,
  options: WorkspaceOptions = {}
): Promise<ResearchWorkspace> {
  const { includePeers = true, includeExitReview = true } = options;

  // Core scoring — single call, no duplication
  const scoring = await computeScoring(symbol);

  // Supplementary data fetches
  const provider = getProvider();
  let fundamentals: Fundamentals | null = null;
  try {
    fundamentals = await provider.getFundamentals(symbol);
  } catch {}

  // Opportunity + Trade Plan (reuse existing engines)
  const opportunity = assessOpportunity(scoring);
  const tradePlan = generateTradePlan(scoring);

  // Exit review (optional — may not apply if not a holding)
  let exitReview: Awaited<ReturnType<typeof assessExitReview>> | null = null;
  if (includeExitReview) {
    try {
      exitReview = await assessExitReview(symbol, scoring);
    } catch {}
  }

  // Peer comparison (optional — can be slow)
  let peerComparison = { peers: [], summary: "Peer comparison not requested." } as Awaited<ReturnType<typeof buildPeerComparison>>;
  if (includePeers) {
    try {
      peerComparison = await buildPeerComparison(symbol, scoring);
    } catch {
      peerComparison = { peers: [], summary: "Peer comparison unavailable." };
    }
  }

  return {
    ticker: scoring.ticker,
    generated_at: new Date().toISOString(),
    business_overview: buildBusinessOverview(fundamentals),
    competitive_position: buildCompetitivePosition(scoring),
    fundamental_analysis: buildFundamentalAnalysis(scoring),
    technical_analysis: buildTechnicalAnalysis(scoring),
    valuation_analysis: buildValuationAnalysis(scoring, fundamentals),
    risk_analysis: buildRiskAnalysis(scoring),
    opportunity_analysis: buildOpportunityAnalysis(opportunity),
    trade_plan: buildTradePlanSection(tradePlan),
    exit_strategy: buildExitStrategy(exitReview),
    peer_comparison: peerComparison,
    news_summary: buildNewsSummary(scoring),
    investment_summary: buildInvestmentSummary(scoring),
  };
}
