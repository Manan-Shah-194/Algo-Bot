// Portfolio AI — main analyzer. Combines all sub-modules into a single
// portfolio health assessment. This is the primary entry point.

import { fetchPortfolioSnapshot } from "./summary";
import { buildHoldingInsights, summarizeRecommendations, summarizePerformance } from "./insights";
import { analyzeAllocation } from "./allocation";
import { analyzeRisk } from "./risk";
import type { HealthRating, HoldingInsight, PortfolioHealthResult } from "./types";

export async function analyzePortfolio(userId?: string): Promise<PortfolioHealthResult> {
  const [snapshot, insightsResult] = await Promise.all([
    fetchPortfolioSnapshot(userId),
    buildHoldingInsights(userId),
  ]);

  const { holdings } = insightsResult;

  const allocationAnalysis = analyzeAllocation(snapshot);
  const riskAnalysis = analyzeRisk(snapshot, holdings);
  const recSummary = summarizeRecommendations(holdings);
  const perfSummary = summarizePerformance(holdings);

  // Strongest holdings: Buy + high score + positive performance
  const strongest = [...holdings]
    .filter(h => h.recommendation === "Buy" || h.recommendation_score >= 60)
    .sort((a, b) => b.recommendation_score - a.recommendation_score)
    .slice(0, 5);

  // Weakest holdings: Sell or low score or exit flagged
  const weakest = [...holdings]
    .filter(h =>
      h.recommendation === "Sell" ||
      h.recommendation_score < 40 ||
      h.exit_classification === "EXIT" ||
      h.exit_classification === "REDUCE"
    )
    .sort((a, b) => a.recommendation_score - b.recommendation_score)
    .slice(0, 5);

  // Attention needed: deteriorating or flagged
  const attention = holdings.filter(h =>
    h.exit_classification === "WATCH" ||
    h.exit_classification === "REDUCE" ||
    h.exit_classification === "EXIT" ||
    (h.rs_classification === "LAGGARD" && h.weight_pct > 5) ||
    (h.rs_classification === "WEAKENING" && h.recommendation === "Hold" && h.pnl_pct != null && h.pnl_pct < -10)
  ).slice(0, 8);

  // Opportunities: holdings with good categories
  const opportunities = holdings
    .filter(h => h.categories.length > 0 && h.recommendation !== "Sell")
    .map(h => ({ ticker: h.ticker, score: h.recommendation_score, categories: h.categories }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // Overall health score
  const healthScore = computeHealthScore(
    recSummary,
    riskAnalysis.risk_score,
    allocationAnalysis.diversification_score,
    perfSummary.win_rate,
    holdings.length
  );

  const healthRating = toHealthRating(healthScore);

  const explanation = buildExplanation(
    healthRating,
    healthScore,
    recSummary,
    riskAnalysis,
    allocationAnalysis,
    perfSummary,
    holdings.length
  );

  return {
    health_rating: healthRating,
    health_score: healthScore,
    diversification_score: allocationAnalysis.diversification_score,
    risk_score: riskAnalysis.risk_score,
    strongest_holdings: strongest,
    weakest_holdings: weakest,
    attention_needed: attention,
    concentration_warnings: allocationAnalysis.concentration_warnings,
    allocation_insights: allocationAnalysis.allocation_insights,
    recommendation_summary: recSummary,
    performance_summary: perfSummary,
    opportunities,
    explanation,
    generated_at: new Date().toISOString(),
  };
}

function computeHealthScore(
  recSummary: { avg_score: number; buy_count: number; sell_count: number; buy_tickers: string[] },
  riskScore: number,
  diversificationScore: number,
  winRate: number,
  holdingsCount: number
): number {
  if (holdingsCount === 0) return 0;

  // Recommendation quality (0-35)
  const recQuality = Math.min(recSummary.avg_score * 0.35, 35);

  // Diversification (0-25)
  const divScore = diversificationScore * 0.25;

  // Risk inverse (0-25) — lower risk = higher health
  const riskContrib = (100 - riskScore) * 0.25;

  // Win rate (0-15)
  const winContrib = winRate * 0.15;

  return Math.round(Math.min(recQuality + divScore + riskContrib + winContrib, 100));
}

function toHealthRating(score: number): HealthRating {
  if (score >= 80) return "EXCELLENT";
  if (score >= 65) return "GOOD";
  if (score >= 45) return "FAIR";
  if (score >= 25) return "POOR";
  return "CRITICAL";
}

function buildExplanation(
  rating: HealthRating,
  score: number,
  recSummary: { buy_count: number; hold_count: number; sell_count: number; avg_score: number },
  riskAnalysis: { risk_rating: string; high_risk_holdings: unknown[] },
  allocAnalysis: { diversification_rating: string; concentration_warnings: unknown[] },
  perfSummary: { win_rate: number; total_winners: number; total_losers: number },
  holdingsCount: number
): string {
  const parts: string[] = [];

  parts.push(`Portfolio health is ${rating} (score: ${score}/100) across ${holdingsCount} holdings.`);

  parts.push(
    `Recommendations: ${recSummary.buy_count} Buy, ${recSummary.hold_count} Hold, ${recSummary.sell_count} Sell (avg score: ${recSummary.avg_score}).`
  );

  parts.push(`Risk: ${riskAnalysis.risk_rating}. Diversification: ${allocAnalysis.diversification_rating}.`);

  if (perfSummary.total_winners + perfSummary.total_losers > 0) {
    parts.push(`Performance: ${perfSummary.win_rate}% win rate (${perfSummary.total_winners}W / ${perfSummary.total_losers}L).`);
  }

  if (riskAnalysis.high_risk_holdings.length > 0) {
    parts.push(`${riskAnalysis.high_risk_holdings.length} holding(s) require attention due to elevated risk.`);
  }

  if (allocAnalysis.concentration_warnings.length > 0) {
    parts.push(`${allocAnalysis.concentration_warnings.length} concentration warning(s) detected.`);
  }

  return parts.join(" ");
}
