// Portfolio Rebalancing Engine — main entry point.
// Consumes: Recommendation Engine, Portfolio Analytics, Risk Engine,
// Allocation Engine, Opportunity Scanner, Exit Review, Diversification metrics.
// NEVER calculates recommendations itself — only optimizes allocation.

import { fetchPortfolioSnapshot } from "../portfolio-ai/summary";
import { buildHoldingInsights, summarizeRecommendations } from "../portfolio-ai/insights";
import { analyzeAllocation } from "../portfolio-ai/allocation";
import { analyzeRisk } from "../portfolio-ai/risk";
import { getProvider } from "../data-providers";
import { optimizePositions, computeSectorAdjustments } from "./optimizer";
import { generateExplanation } from "./explainer";
import type {
  RebalancePlan,
  RebalanceConstraints,
  DiversificationImprovement,
  RiskImprovement,
  ConfidenceImprovement,
  CashAllocation,
} from "./types";
import { DEFAULT_CONSTRAINTS } from "./types";

export type { RebalancePlan, RebalanceAction, RebalanceConstraints } from "./types";

export async function generateRebalancePlan(
  overrides?: Partial<RebalanceConstraints>,
  cashAvailable = 0,
  userId?: string
): Promise<RebalancePlan> {
  const constraints: RebalanceConstraints = { ...DEFAULT_CONSTRAINTS, ...overrides };

  // Gather all data from existing engines in parallel
  const [snapshot, insightsResult] = await Promise.all([
    fetchPortfolioSnapshot(userId),
    buildHoldingInsights(userId),
  ]);

  const { holdings, quotes } = insightsResult;

  if (holdings.length === 0) {
    return emptyPlan(constraints);
  }

  // Use existing allocation and risk engines
  const allocation = analyzeAllocation(snapshot);
  const risk = analyzeRisk(snapshot, holdings);
  const recSummary = summarizeRecommendations(holdings);

  // Build sector map from allocation data
  const sectorMap: Record<string, string> = {};
  const provider = getProvider();
  await Promise.allSettled(
    holdings.map(async h => {
      try {
        const fundamentals = await provider.getFundamentals(h.ticker);
        sectorMap[h.ticker] = fundamentals.sector || "Unknown";
      } catch {
        sectorMap[h.ticker] = "Unknown";
      }
    })
  );

  // Fetch opportunity data for BUY suggestions
  const opportunities = snapshot.summary?.positions
    ? holdings
        .filter(h => h.recommendation === "Buy" && h.recommendation_score >= 60)
        .map(h => ({ ticker: h.ticker, score: h.recommendation_score, categories: h.categories }))
    : [];

  // Fetch quotes for opportunities not already in quotes map
  const oppQuotes: Record<string, number> = { ...quotes };
  await Promise.allSettled(
    opportunities.map(async o => {
      if (!oppQuotes[o.ticker]) {
        try {
          const q = await provider.getQuote(o.ticker);
          oppQuotes[o.ticker] = q.ltp;
        } catch {}
      }
    })
  );

  const totalValue = allocation.position_allocation.reduce((s, p) => s + p.value, 0);

  // Run optimizer
  const actions = optimizePositions({
    holdings,
    quotes: oppQuotes,
    sectorMap,
    sectorAllocation: allocation.sector_allocation,
    positionAllocation: allocation.position_allocation,
    totalValue,
    constraints,
    opportunities,
  });

  // Compute sector adjustments
  const sectorAdjustments = computeSectorAdjustments(
    allocation.sector_allocation,
    sectorMap,
    holdings,
    constraints.max_sector_pct
  );

  // Project improvements
  const diversification = projectDiversification(allocation, actions);
  const riskImprovement = projectRisk(risk, actions);
  const confidence = projectConfidence(recSummary.avg_score, actions, holdings);

  // Cash allocation
  const cashAllocation = cashAvailable > 0
    ? computeCashAllocation(cashAvailable, actions, oppQuotes)
    : null;

  // Portfolio score (composite)
  const portfolioScore = computePortfolioScore(
    allocation.diversification_score,
    risk.risk_score,
    recSummary.avg_score
  );

  const plan: RebalancePlan = {
    portfolio_score: portfolioScore,
    actions,
    sector_adjustments: sectorAdjustments,
    diversification,
    risk: riskImprovement,
    confidence,
    cash_allocation: cashAllocation,
    explanation: [],
    constraints_used: constraints,
    generated_at: new Date().toISOString(),
  };

  plan.explanation = generateExplanation(plan);

  return plan;
}

function projectDiversification(
  current: ReturnType<typeof analyzeAllocation>,
  actions: ReturnType<typeof optimizePositions>
): DiversificationImprovement {
  const sellCount = actions.filter(a => a.action === "SELL" || a.action === "REPLACE").length;
  const buyCount = actions.filter(a => a.action === "BUY").length;
  const netPositionChange = buyCount - sellCount;
  const projectedScore = Math.min(100, current.diversification_score + netPositionChange * 3 + (sellCount > 0 ? 5 : 0));
  const projectedHHI = Math.max(500, current.hhi_index - netPositionChange * 100);

  return {
    current_score: current.diversification_score,
    projected_score: Math.round(projectedScore),
    improvement: Math.max(0, Math.round(projectedScore - current.diversification_score)),
    current_hhi: current.hhi_index,
    projected_hhi: Math.round(projectedHHI),
  };
}

function projectRisk(
  current: ReturnType<typeof analyzeRisk>,
  actions: ReturnType<typeof optimizePositions>
): RiskImprovement {
  const sellsAndReduces = actions.filter(a =>
    a.action === "SELL" || a.action === "REDUCE" || a.action === "REPLACE"
  );
  const riskReduction = sellsAndReduces.length * 4;
  const projectedScore = Math.max(0, current.risk_score - riskReduction);
  const projectedHighRisk = Math.max(0,
    current.high_risk_holdings.length - sellsAndReduces.filter(a => a.action === "SELL").length
  );

  return {
    current_risk_score: current.risk_score,
    projected_risk_score: Math.round(projectedScore),
    improvement: Math.max(0, Math.round(current.risk_score - projectedScore)),
    current_high_risk_count: current.high_risk_holdings.length,
    projected_high_risk_count: projectedHighRisk,
  };
}

function projectConfidence(
  currentAvg: number,
  actions: ReturnType<typeof optimizePositions>,
  holdings: { ticker: string; recommendation_score: number }[]
): ConfidenceImprovement {
  const removedTickers = new Set(
    actions.filter(a => a.action === "SELL" || a.action === "REPLACE").map(a => a.ticker)
  );
  const addedScores = actions.filter(a => a.action === "BUY").map(a => a.conviction);
  const remaining = holdings.filter(h => !removedTickers.has(h.ticker));
  const allScores = [...remaining.map(h => h.recommendation_score), ...addedScores];
  const projectedAvg = allScores.length > 0
    ? Math.round(allScores.reduce((s, v) => s + v, 0) / allScores.length)
    : currentAvg;

  return {
    current_avg_score: currentAvg,
    projected_avg_score: projectedAvg,
    improvement: Math.max(0, projectedAvg - currentAvg),
  };
}

function computeCashAllocation(
  cash: number,
  actions: ReturnType<typeof optimizePositions>,
  quotes: Record<string, number>
): CashAllocation {
  const buys = actions.filter(a => a.action === "BUY" && a.delta_value > 0);
  const totalBuyValue = buys.reduce((s, b) => s + b.delta_value, 0);
  const deployable = Math.min(cash * 0.8, totalBuyValue);

  const targets = buys.slice(0, 5).map(b => ({
    ticker: b.ticker,
    amount: Math.round((b.delta_value / (totalBuyValue || 1)) * deployable),
    reason: b.reasons[0] ?? "High opportunity score",
  }));

  return {
    current_cash: cash,
    suggested_deployment: Math.round(deployable),
    deployment_targets: targets,
    retain_cash: Math.round(cash - deployable),
    retain_reason: "Maintain 20% cash reserve for future opportunities and emergencies",
  };
}

function computePortfolioScore(
  diversificationScore: number,
  riskScore: number,
  avgConviction: number
): number {
  const riskAdjusted = 100 - riskScore;
  return Math.round(
    diversificationScore * 0.3 +
    riskAdjusted * 0.35 +
    avgConviction * 0.35
  );
}

function emptyPlan(constraints: RebalanceConstraints): RebalancePlan {
  return {
    portfolio_score: 0,
    actions: [],
    sector_adjustments: [],
    diversification: { current_score: 0, projected_score: 0, improvement: 0, current_hhi: 0, projected_hhi: 0 },
    risk: { current_risk_score: 0, projected_risk_score: 0, improvement: 0, current_high_risk_count: 0, projected_high_risk_count: 0 },
    confidence: { current_avg_score: 0, projected_avg_score: 0, improvement: 0 },
    cash_allocation: null,
    explanation: ["No holdings found. Add stocks to your portfolio to get rebalancing suggestions."],
    constraints_used: constraints,
    generated_at: new Date().toISOString(),
  };
}
