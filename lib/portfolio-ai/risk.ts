// Portfolio AI — risk analysis layer.

import type { PortfolioSnapshot } from "./summary";
import type { HoldingInsight, PortfolioRiskAnalysis } from "./types";

export function analyzeRisk(
  snapshot: PortfolioSnapshot,
  holdings: HoldingInsight[]
): PortfolioRiskAnalysis {
  const risk = snapshot.risk;
  const maxDrawdown = risk?.max_drawdown ?? 0;
  const volatility = risk?.annualized_volatility ?? null;
  const beta = risk?.portfolio_beta ?? null;
  const sharpe = risk?.sharpe_ratio ?? null;
  const largestPosition = risk?.largest_position ?? null;
  const top3 = risk?.top3_concentration_pct ?? 0;

  const highRiskHoldings: { ticker: string; reason: string; weight_pct: number }[] = [];
  const weakRRHoldings: { ticker: string; risk_reward: number | null; weight_pct: number }[] = [];

  for (const h of holdings) {
    if (h.recommendation === "Sell") {
      highRiskHoldings.push({ ticker: h.ticker, reason: "Sell recommendation", weight_pct: h.weight_pct });
    } else if (h.exit_classification === "EXIT" || h.exit_classification === "REDUCE") {
      highRiskHoldings.push({ ticker: h.ticker, reason: `Exit review: ${h.exit_classification}`, weight_pct: h.weight_pct });
    } else if (h.rs_classification === "LAGGARD" && h.weight_pct > 8) {
      highRiskHoldings.push({ ticker: h.ticker, reason: "Market laggard with large weight", weight_pct: h.weight_pct });
    }

    if (h.risk_reward != null && h.risk_reward < 1.0) {
      weakRRHoldings.push({ ticker: h.ticker, risk_reward: h.risk_reward, weight_pct: h.weight_pct });
    }
  }

  const riskScore = computeRiskScore(maxDrawdown, volatility, top3, highRiskHoldings.length, holdings.length);

  const riskRating = riskScore >= 75 ? "VERY_HIGH" as const
    : riskScore >= 55 ? "HIGH" as const
    : riskScore >= 35 ? "MODERATE" as const
    : "LOW" as const;

  const explanationParts: string[] = [];
  if (maxDrawdown > 15) explanationParts.push(`Max drawdown of ${maxDrawdown.toFixed(1)}% indicates significant historical downside`);
  if (top3 > 60) explanationParts.push(`Top 3 positions constitute ${top3.toFixed(0)}% of portfolio — high concentration`);
  if (highRiskHoldings.length > 0) explanationParts.push(`${highRiskHoldings.length} holding(s) flagged as high risk`);
  if (weakRRHoldings.length > 0) explanationParts.push(`${weakRRHoldings.length} holding(s) have unfavorable risk/reward`);
  if (explanationParts.length === 0) explanationParts.push("Portfolio risk metrics are within acceptable ranges");

  return {
    risk_score: riskScore,
    risk_rating: riskRating,
    max_drawdown_pct: maxDrawdown,
    volatility_pct: volatility,
    beta,
    sharpe,
    largest_position: largestPosition,
    top3_concentration_pct: top3,
    high_risk_holdings: highRiskHoldings,
    weak_rr_holdings: weakRRHoldings,
    explanation: explanationParts.join(". ") + ".",
  };
}

function computeRiskScore(
  drawdown: number,
  volatility: number | null,
  top3Pct: number,
  highRiskCount: number,
  totalCount: number
): number {
  let score = 0;

  // Drawdown contribution (0-30)
  score += Math.min(drawdown / 30 * 30, 30);

  // Volatility contribution (0-20)
  if (volatility != null) {
    score += Math.min(volatility / 40 * 20, 20);
  }

  // Concentration contribution (0-25)
  if (top3Pct > 40) {
    score += Math.min((top3Pct - 40) / 40 * 25, 25);
  }

  // High-risk holdings contribution (0-25)
  if (totalCount > 0) {
    const ratio = highRiskCount / totalCount;
    score += Math.min(ratio * 50, 25);
  }

  return Math.round(Math.min(score, 100));
}
