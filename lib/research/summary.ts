// Research Workspace — generates a text summary from the workspace data.
// Used by the chatbot to provide concise research outputs.

import type { ResearchWorkspace } from "./types";

export function generateResearchSummary(ws: ResearchWorkspace): string {
  const parts: string[] = [];

  // Business
  const biz = ws.business_overview;
  if (biz.name !== "Unknown") {
    parts.push(`**${biz.name}** (${ws.ticker})${biz.sector ? ` — ${biz.sector}` : ""}${biz.industry ? ` / ${biz.industry}` : ""}.`);
  } else {
    parts.push(`**${ws.ticker}**`);
  }

  // Investment summary
  const inv = ws.investment_summary;
  parts.push(`\nRecommendation: **${inv.medium_term.call}** (score ${inv.medium_term.score}, confidence ${inv.medium_term.confidence}%). Conviction: ${inv.overall_conviction}.`);
  parts.push(`Horizons: Short ${inv.short_term.call} (${inv.short_term.score}), Medium ${inv.medium_term.call} (${inv.medium_term.score}), Long ${inv.long_term.call} (${inv.long_term.score}).`);

  // Technical
  const tech = ws.technical_analysis;
  parts.push(`\nTechnical: ${tech.overall_score}/100. RS: ${tech.rs_classification} (${tech.rs_score}). Regime: ${tech.regime}.`);
  if (tech.entry_readiness) {
    parts.push(`Entry: ${tech.entry_readiness.entry_bias} (${tech.entry_readiness.entry_score}/100).`);
  }

  // Fundamental
  const fund = ws.fundamental_analysis;
  if (fund.available) {
    parts.push(`\nFundamentals: ${fund.overall_score}/100.`);
  }

  // Valuation
  const val = ws.valuation_analysis;
  if (val.available) {
    const metrics: string[] = [];
    if (val.pe_trailing != null) metrics.push(`PE ${val.pe_trailing.toFixed(1)}`);
    if (val.price_to_book != null) metrics.push(`PB ${val.price_to_book.toFixed(1)}`);
    if (val.peg_ratio != null) metrics.push(`PEG ${val.peg_ratio.toFixed(2)}`);
    if (metrics.length > 0) parts.push(`Valuation (${val.score}/100): ${metrics.join(", ")}.`);
  }

  // Opportunity
  const opp = ws.opportunity_analysis;
  parts.push(`\nOpportunity: ${opp.classification} (score ${opp.opportunity_score}).`);
  if (opp.categories.length > 0) {
    parts.push(`Categories: ${opp.categories.map(c => c.type.replace(/_/g, " ")).join(", ")}.`);
  }

  // Trade plan
  const tp = ws.trade_plan;
  if (tp.available && tp.entry_zone && tp.stop_loss) {
    parts.push(`\nTrade Plan: Entry ${tp.entry_zone.low.toFixed(2)}–${tp.entry_zone.high.toFixed(2)}. Stop ${tp.stop_loss.price.toFixed(2)} (${tp.stop_loss.distance_pct.toFixed(1)}%). R:R ${tp.risk_reward_ratio?.toFixed(1) ?? "—"}.`);
    if (tp.targets.length > 0) {
      parts.push(`Targets: ${tp.targets.map(t => `${t.label} ₹${t.price.toFixed(0)} (+${t.reward_pct.toFixed(1)}%)`).join(", ")}.`);
    }
  }

  // Key strengths/risks
  if (inv.key_strengths.length > 0) {
    parts.push(`\nStrengths: ${inv.key_strengths.slice(0, 4).join("; ")}.`);
  }
  if (inv.key_risks.length > 0) {
    parts.push(`Risks: ${inv.key_risks.slice(0, 4).join("; ")}.`);
  }

  // Data quality
  parts.push(`\nData quality: ${inv.data_quality}%.`);

  return parts.join("\n");
}
