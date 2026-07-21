// Portfolio AI — intelligent alert generation.
// Produces actionable alerts from existing portfolio analysis without duplicating calculations.

import type { HoldingInsight, ConcentrationWarning, PortfolioRiskAnalysis, PortfolioAllocationAnalysis } from "./types";

export type AlertSeverity = "critical" | "warning" | "info";
export type AlertCategory = "risk" | "allocation" | "recommendation" | "exit" | "opportunity" | "performance";

export interface PortfolioAlert {
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  tickers: string[];
}

export function generateAlerts(
  holdings: HoldingInsight[],
  riskAnalysis: PortfolioRiskAnalysis,
  allocationAnalysis: PortfolioAllocationAnalysis
): PortfolioAlert[] {
  const alerts: PortfolioAlert[] = [];

  // Risk alerts
  if (riskAnalysis.risk_rating === "VERY_HIGH") {
    alerts.push({
      severity: "critical",
      category: "risk",
      title: "Portfolio risk is very high",
      message: `Risk score ${riskAnalysis.risk_score}/100. ${riskAnalysis.explanation}`,
      tickers: riskAnalysis.high_risk_holdings.map(h => h.ticker),
    });
  } else if (riskAnalysis.risk_rating === "HIGH") {
    alerts.push({
      severity: "warning",
      category: "risk",
      title: "Elevated portfolio risk",
      message: `Risk score ${riskAnalysis.risk_score}/100. Consider reviewing high-risk positions.`,
      tickers: riskAnalysis.high_risk_holdings.map(h => h.ticker),
    });
  }

  // Concentration alerts
  for (const warning of allocationAnalysis.concentration_warnings) {
    if (warning.severity === "high") {
      alerts.push({
        severity: "critical",
        category: "allocation",
        title: `${warning.type === "position" ? "Position" : "Sector"} concentration breach`,
        message: warning.message,
        tickers: warning.type === "position" ? [warning.name] : [],
      });
    } else {
      alerts.push({
        severity: "warning",
        category: "allocation",
        title: `${warning.type === "position" ? "Position" : "Sector"} nearing concentration limit`,
        message: warning.message,
        tickers: warning.type === "position" ? [warning.name] : [],
      });
    }
  }

  // Exit condition alerts
  const exitHoldings = holdings.filter(h => h.exit_classification === "EXIT");
  if (exitHoldings.length > 0) {
    alerts.push({
      severity: "critical",
      category: "exit",
      title: `Exit conditions triggered for ${exitHoldings.length} holding(s)`,
      message: `${exitHoldings.map(h => h.ticker).join(", ")} — exit review engines recommend exiting these positions.`,
      tickers: exitHoldings.map(h => h.ticker),
    });
  }

  const reduceHoldings = holdings.filter(h => h.exit_classification === "REDUCE");
  if (reduceHoldings.length > 0) {
    alerts.push({
      severity: "warning",
      category: "exit",
      title: `Reduce review for ${reduceHoldings.length} holding(s)`,
      message: `${reduceHoldings.map(h => h.ticker).join(", ")} — consider trimming these positions.`,
      tickers: reduceHoldings.map(h => h.ticker),
    });
  }

  // Recommendation change alerts
  const sellHoldings = holdings.filter(h => h.recommendation === "Sell" && h.weight_pct > 3);
  if (sellHoldings.length > 0) {
    alerts.push({
      severity: "warning",
      category: "recommendation",
      title: `Sell recommendation on ${sellHoldings.length} active holding(s)`,
      message: `${sellHoldings.map(h => `${h.ticker} (${h.weight_pct.toFixed(1)}%)`).join(", ")} carry Sell signals while still in portfolio.`,
      tickers: sellHoldings.map(h => h.ticker),
    });
  }

  // Oversized position alerts
  const oversized = holdings.filter(h => h.weight_pct > 25);
  for (const h of oversized) {
    if (!allocationAnalysis.concentration_warnings.some(w => w.name === h.ticker)) {
      alerts.push({
        severity: "warning",
        category: "allocation",
        title: `${h.ticker} is ${h.weight_pct.toFixed(0)}% of portfolio`,
        message: `Single position dominates portfolio. Consider trimming to reduce single-stock risk.`,
        tickers: [h.ticker],
      });
    }
  }

  // Weak risk/reward alert
  if (riskAnalysis.weak_rr_holdings.length >= 3) {
    alerts.push({
      severity: "info",
      category: "risk",
      title: `${riskAnalysis.weak_rr_holdings.length} holdings have weak risk/reward`,
      message: `Holdings with R:R below 1.0: ${riskAnalysis.weak_rr_holdings.map(h => h.ticker).join(", ")}. Consider if better opportunities exist.`,
      tickers: riskAnalysis.weak_rr_holdings.map(h => h.ticker),
    });
  }

  // Performance alert — significant losses
  const bigLosers = holdings.filter(h => h.pnl_pct != null && h.pnl_pct < -20 && h.weight_pct > 5);
  if (bigLosers.length > 0) {
    alerts.push({
      severity: "warning",
      category: "performance",
      title: `${bigLosers.length} holding(s) down more than 20%`,
      message: `${bigLosers.map(h => `${h.ticker} (${h.pnl_pct!.toFixed(1)}%)`).join(", ")} — review if thesis is intact.`,
      tickers: bigLosers.map(h => h.ticker),
    });
  }

  // Sort: critical first, then warning, then info
  const severityOrder: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 };
  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return alerts;
}
