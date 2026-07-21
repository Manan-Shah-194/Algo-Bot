// Portfolio Rebalancing Engine — explanation generator.

import type {
  RebalancePlan,
  RebalanceAction,
  SectorAdjustment,
  DiversificationImprovement,
  RiskImprovement,
} from "./types";

export function generateExplanation(plan: RebalancePlan): string[] {
  const lines: string[] = [];

  const sells = plan.actions.filter(a => a.action === "SELL");
  const reduces = plan.actions.filter(a => a.action === "REDUCE");
  const buys = plan.actions.filter(a => a.action === "BUY");
  const replaces = plan.actions.filter(a => a.action === "REPLACE");
  const holds = plan.actions.filter(a => a.action === "HOLD");

  lines.push(`Portfolio Score: ${plan.portfolio_score}/100`);

  if (sells.length > 0) {
    lines.push(`Exit ${sells.length} position(s): ${sells.map(s => s.ticker).join(", ")} — flagged by exit review or sell signals.`);
  }

  if (replaces.length > 0) {
    for (const r of replaces) {
      const rep = r.replacement ? ` → replace with ${r.replacement}` : "";
      lines.push(`Replace ${r.ticker}${rep} — low conviction with market laggard status.`);
    }
  }

  if (reduces.length > 0) {
    lines.push(`Reduce ${reduces.length} position(s): ${reduces.map(r => `${r.ticker} (${r.current_weight_pct}% → ${r.target_weight_pct}%)`).join(", ")}.`);
  }

  if (buys.length > 0) {
    lines.push(`Add ${buys.length} new position(s): ${buys.map(b => `${b.ticker} (target ${b.target_weight_pct}%)`).join(", ")}.`);
  }

  lines.push(`${holds.length} position(s) to hold at current weight.`);

  const overweight = plan.sector_adjustments.filter(s => s.status === "overweight");
  const underweight = plan.sector_adjustments.filter(s => s.status === "underweight");

  if (overweight.length > 0) {
    lines.push(`Overweight sectors: ${overweight.map(s => `${s.sector} (${s.current_pct}%)`).join(", ")}.`);
  }
  if (underweight.length > 0) {
    lines.push(`Underweight sectors: ${underweight.map(s => `${s.sector} (${s.current_pct}%)`).join(", ")}.`);
  }

  if (plan.diversification.improvement > 0) {
    lines.push(`Diversification improves from ${plan.diversification.current_score} → ${plan.diversification.projected_score} (+${plan.diversification.improvement}).`);
  }

  if (plan.risk.improvement > 0) {
    lines.push(`Risk score improves from ${plan.risk.current_risk_score} → ${plan.risk.projected_risk_score} (−${plan.risk.improvement}).`);
  }

  if (plan.confidence.improvement > 0) {
    lines.push(`Average conviction improves from ${plan.confidence.current_avg_score} → ${plan.confidence.projected_avg_score} (+${plan.confidence.improvement}).`);
  }

  if (plan.cash_allocation && plan.cash_allocation.suggested_deployment > 0) {
    lines.push(`Deploy ₹${Math.round(plan.cash_allocation.suggested_deployment).toLocaleString("en-IN")} across ${plan.cash_allocation.deployment_targets.length} opportunity(ies).`);
  }

  return lines;
}
