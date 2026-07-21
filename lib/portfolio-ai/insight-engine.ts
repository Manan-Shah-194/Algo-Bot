// Portfolio AI — Proactive Insight Engine.
// Automatically identifies strengths, risks, alerts, and opportunities
// from existing portfolio analysis. No new calculations — pure intelligence layer.

import { fetchPortfolioSnapshot } from "./summary";
import { buildHoldingInsights } from "./insights";
import { analyzeAllocation } from "./allocation";
import { analyzeRisk } from "./risk";
import { generateAlerts, type PortfolioAlert } from "./alerts";
import { identifyOpportunities, type PortfolioOpportunity } from "./opportunities";
import type { HoldingInsight, PortfolioRiskAnalysis, PortfolioAllocationAnalysis } from "./types";

export interface PortfolioStrength {
  ticker: string;
  title: string;
  reason: string;
  score: number;
}

export interface PortfolioRiskInsight {
  ticker: string | null;
  title: string;
  reason: string;
  severity: "high" | "medium" | "low";
}

export interface ProactiveInsights {
  strengths: PortfolioStrength[];
  risks: PortfolioRiskInsight[];
  alerts: PortfolioAlert[];
  opportunities: PortfolioOpportunity[];
  summary: string;
  generated_at: string;
}

export async function generateProactiveInsights(): Promise<ProactiveInsights> {
  const [snapshot, insightsResult] = await Promise.all([
    fetchPortfolioSnapshot(),
    buildHoldingInsights(),
  ]);

  const { holdings } = insightsResult;

  if (holdings.length === 0) {
    return {
      strengths: [],
      risks: [],
      alerts: [],
      opportunities: [],
      summary: "No active holdings in portfolio.",
      generated_at: new Date().toISOString(),
    };
  }

  const allocationAnalysis = analyzeAllocation(snapshot);
  const riskAnalysis = analyzeRisk(snapshot, holdings);

  const strengths = identifyStrengths(holdings);
  const risks = identifyRisks(holdings, riskAnalysis, allocationAnalysis);
  const alerts = generateAlerts(holdings, riskAnalysis, allocationAnalysis);
  const opportunities = identifyOpportunities(holdings);

  const summary = buildSummary(strengths, risks, alerts, opportunities, holdings.length);

  return {
    strengths,
    risks,
    alerts,
    opportunities,
    summary,
    generated_at: new Date().toISOString(),
  };
}

function identifyStrengths(holdings: HoldingInsight[]): PortfolioStrength[] {
  const strengths: PortfolioStrength[] = [];

  // Highest quality holdings (strong fundamentals + Buy)
  const qualityHoldings = holdings
    .filter(h => h.recommendation === "Buy" && h.recommendation_score >= 65)
    .sort((a, b) => b.recommendation_score - a.recommendation_score);

  for (const h of qualityHoldings.slice(0, 3)) {
    strengths.push({
      ticker: h.ticker,
      title: `${h.ticker} — high conviction Buy`,
      reason: `Score ${h.recommendation_score}/100, ${h.rs_classification.replace(/_/g, " ").toLowerCase()}${h.categories.length > 0 ? `. Categories: ${h.categories.slice(0, 2).join(", ").replace(/_/g, " ")}` : ""}.`,
      score: h.recommendation_score,
    });
  }

  // Strongest technical setups (market leaders + improving RS)
  const techStrong = holdings
    .filter(h => h.rs_classification === "MARKET_LEADER" || h.rs_classification === "IMPROVING")
    .filter(h => !strengths.some(s => s.ticker === h.ticker))
    .sort((a, b) => b.recommendation_score - a.recommendation_score);

  for (const h of techStrong.slice(0, 2)) {
    strengths.push({
      ticker: h.ticker,
      title: `${h.ticker} — ${h.rs_classification.replace(/_/g, " ").toLowerCase()} relative strength`,
      reason: `Outperforming the market. Recommendation: ${h.recommendation} (${h.recommendation_score}).`,
      score: h.recommendation_score,
    });
  }

  // Best performers that still have Buy
  const performingBuys = holdings
    .filter(h => h.recommendation === "Buy" && h.pnl_pct != null && h.pnl_pct > 15)
    .filter(h => !strengths.some(s => s.ticker === h.ticker))
    .sort((a, b) => (b.pnl_pct ?? 0) - (a.pnl_pct ?? 0));

  for (const h of performingBuys.slice(0, 2)) {
    strengths.push({
      ticker: h.ticker,
      title: `${h.ticker} — strong performer with continued upside`,
      reason: `Up ${h.pnl_pct!.toFixed(1)}% with ongoing Buy recommendation (${h.recommendation_score}).`,
      score: h.recommendation_score,
    });
  }

  return strengths.slice(0, 7);
}

function identifyRisks(
  holdings: HoldingInsight[],
  riskAnalysis: PortfolioRiskAnalysis,
  allocationAnalysis: PortfolioAllocationAnalysis
): PortfolioRiskInsight[] {
  const risks: PortfolioRiskInsight[] = [];

  // Weak technical structures (laggards)
  const laggards = holdings.filter(h => h.rs_classification === "LAGGARD");
  if (laggards.length > 0) {
    for (const h of laggards.slice(0, 3)) {
      risks.push({
        ticker: h.ticker,
        title: `${h.ticker} — market laggard`,
        reason: `Underperforming the market (${h.weight_pct.toFixed(1)}% of portfolio). Score: ${h.recommendation_score}.`,
        severity: h.weight_pct > 10 ? "high" : "medium",
      });
    }
  }

  // Holdings with exit flags
  const exitFlagged = holdings.filter(h => h.exit_classification === "EXIT" || h.exit_classification === "REDUCE");
  for (const h of exitFlagged) {
    if (!risks.some(r => r.ticker === h.ticker)) {
      risks.push({
        ticker: h.ticker,
        title: `${h.ticker} — ${h.exit_classification!.toLowerCase()} flagged`,
        reason: `Exit review engine flagged this position. Weight: ${h.weight_pct.toFixed(1)}%.`,
        severity: h.exit_classification === "EXIT" ? "high" : "medium",
      });
    }
  }

  // High concentration risk
  if (riskAnalysis.top3_concentration_pct > 60) {
    risks.push({
      ticker: null,
      title: "Top 3 concentration above 60%",
      reason: `Top 3 holdings represent ${riskAnalysis.top3_concentration_pct.toFixed(0)}% of portfolio value. A correction in any one could significantly impact returns.`,
      severity: riskAnalysis.top3_concentration_pct > 75 ? "high" : "medium",
    });
  }

  // Weak diversification
  if (allocationAnalysis.diversification_score < 40) {
    risks.push({
      ticker: null,
      title: "Weak portfolio diversification",
      reason: `Diversification score: ${allocationAnalysis.diversification_score}/100 (${allocationAnalysis.diversification_rating}). ${allocationAnalysis.position_count} positions across ${allocationAnalysis.sector_count} sectors.`,
      severity: allocationAnalysis.diversification_score < 25 ? "high" : "medium",
    });
  }

  // Volatility risk
  if (riskAnalysis.volatility_pct != null && riskAnalysis.volatility_pct > 25) {
    risks.push({
      ticker: null,
      title: "Elevated portfolio volatility",
      reason: `Annualized volatility ${riskAnalysis.volatility_pct.toFixed(1)}% is above comfortable levels. Max drawdown: ${riskAnalysis.max_drawdown_pct.toFixed(1)}%.`,
      severity: riskAnalysis.volatility_pct > 35 ? "high" : "medium",
    });
  }

  // Sell-rated holdings with significant weight
  const heavySells = holdings.filter(h => h.recommendation === "Sell" && h.weight_pct > 5);
  for (const h of heavySells) {
    if (!risks.some(r => r.ticker === h.ticker)) {
      risks.push({
        ticker: h.ticker,
        title: `${h.ticker} — Sell signal with ${h.weight_pct.toFixed(1)}% weight`,
        reason: `Recommendation score ${h.recommendation_score}. Consider reducing exposure.`,
        severity: h.weight_pct > 10 ? "high" : "medium",
      });
    }
  }

  // Sort by severity
  const severityOrder = { high: 0, medium: 1, low: 2 };
  risks.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return risks.slice(0, 10);
}

function buildSummary(
  strengths: PortfolioStrength[],
  risks: PortfolioRiskInsight[],
  alerts: PortfolioAlert[],
  opportunities: PortfolioOpportunity[],
  holdingsCount: number
): string {
  const parts: string[] = [];

  parts.push(`Portfolio scan across ${holdingsCount} holdings.`);

  if (strengths.length > 0) {
    parts.push(`${strengths.length} strength(s): ${strengths.slice(0, 3).map(s => s.ticker).join(", ")} lead.`);
  }

  const criticalAlerts = alerts.filter(a => a.severity === "critical");
  if (criticalAlerts.length > 0) {
    parts.push(`${criticalAlerts.length} critical alert(s) require attention.`);
  } else if (alerts.length > 0) {
    parts.push(`${alerts.length} alert(s), none critical.`);
  }

  const highRisks = risks.filter(r => r.severity === "high");
  if (highRisks.length > 0) {
    parts.push(`${highRisks.length} high-severity risk(s) identified.`);
  }

  if (opportunities.length > 0) {
    parts.push(`${opportunities.length} opportunity(ies): ${opportunities.slice(0, 2).map(o => o.ticker).join(", ")}.`);
  }

  return parts.join(" ");
}
