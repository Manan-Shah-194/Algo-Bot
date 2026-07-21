// Portfolio AI — opportunity identification within existing holdings.
// Surfaces holdings that are approaching buy zones, have strong entry readiness,
// or match opportunity categories — all using existing engine outputs.

import type { HoldingInsight } from "./types";

export type OpportunityType =
  | "strong_entry"
  | "approaching_buy_zone"
  | "breakout_candidate"
  | "turnaround_candidate"
  | "high_opportunity_score"
  | "add_to_winner";

export interface PortfolioOpportunity {
  type: OpportunityType;
  ticker: string;
  title: string;
  reason: string;
  score: number;
  entry_score: number | null;
  risk_reward: number | null;
  categories: string[];
}

export function identifyOpportunities(holdings: HoldingInsight[]): PortfolioOpportunity[] {
  const opportunities: PortfolioOpportunity[] = [];

  for (const h of holdings) {
    // Strong entry readiness
    if (h.entry_score != null && h.entry_score >= 70 && h.recommendation === "Buy") {
      opportunities.push({
        type: "strong_entry",
        ticker: h.ticker,
        title: `${h.ticker} has strong entry readiness`,
        reason: `Entry score ${h.entry_score}/100 with Buy recommendation (score: ${h.recommendation_score}). Timing is favorable for adding.`,
        score: h.entry_score,
        entry_score: h.entry_score,
        risk_reward: h.risk_reward,
        categories: h.categories,
      });
    }

    // Approaching buy zone (favorable entry, not yet strong)
    if (h.entry_score != null && h.entry_score >= 55 && h.entry_score < 70 && h.recommendation === "Buy") {
      opportunities.push({
        type: "approaching_buy_zone",
        ticker: h.ticker,
        title: `${h.ticker} approaching buy zone`,
        reason: `Entry readiness improving (${h.entry_score}/100). Buy recommendation with score ${h.recommendation_score}.`,
        score: h.entry_score,
        entry_score: h.entry_score,
        risk_reward: h.risk_reward,
        categories: h.categories,
      });
    }

    // Breakout candidates
    if (h.categories.includes("BREAKOUT_CANDIDATE") || h.categories.includes("BREAK_AND_RETEST")) {
      if (!opportunities.some(o => o.ticker === h.ticker && o.type === "strong_entry")) {
        opportunities.push({
          type: "breakout_candidate",
          ticker: h.ticker,
          title: `${h.ticker} is a breakout candidate`,
          reason: `Classified as ${h.categories.filter(c => c.includes("BREAK")).join(", ")}. Watch for volume confirmation.`,
          score: h.recommendation_score,
          entry_score: h.entry_score,
          risk_reward: h.risk_reward,
          categories: h.categories,
        });
      }
    }

    // Turnaround candidates
    if (h.categories.includes("TURNAROUND_CANDIDATE") || h.categories.includes("RECOVERY_CANDIDATE")) {
      opportunities.push({
        type: "turnaround_candidate",
        ticker: h.ticker,
        title: `${h.ticker} shows turnaround potential`,
        reason: `Classified as ${h.categories.filter(c => c.includes("TURNAROUND") || c.includes("RECOVERY")).join(", ")}. Monitor for sustained improvement.`,
        score: h.recommendation_score,
        entry_score: h.entry_score,
        risk_reward: h.risk_reward,
        categories: h.categories,
      });
    }

    // High opportunity score + Buy
    if (h.recommendation_score >= 70 && h.recommendation === "Buy" && h.risk_reward != null && h.risk_reward >= 2.0) {
      if (!opportunities.some(o => o.ticker === h.ticker)) {
        opportunities.push({
          type: "high_opportunity_score",
          ticker: h.ticker,
          title: `${h.ticker} has excellent risk/reward`,
          reason: `Score ${h.recommendation_score} with R:R ${h.risk_reward.toFixed(1)}. Strong conviction Buy.`,
          score: h.recommendation_score,
          entry_score: h.entry_score,
          risk_reward: h.risk_reward,
          categories: h.categories,
        });
      }
    }

    // Add to winner — strong performer with continued Buy signal
    if (
      h.recommendation === "Buy" &&
      h.recommendation_score >= 65 &&
      h.pnl_pct != null && h.pnl_pct > 10 &&
      h.rs_classification === "MARKET_LEADER" &&
      h.weight_pct < 15
    ) {
      if (!opportunities.some(o => o.ticker === h.ticker)) {
        opportunities.push({
          type: "add_to_winner",
          ticker: h.ticker,
          title: `${h.ticker} — consider adding to winner`,
          reason: `Up ${h.pnl_pct.toFixed(1)}%, market leader with continued Buy (${h.recommendation_score}). Position weight ${h.weight_pct.toFixed(1)}% leaves room to add.`,
          score: h.recommendation_score,
          entry_score: h.entry_score,
          risk_reward: h.risk_reward,
          categories: h.categories,
        });
      }
    }
  }

  // Sort by score descending
  opportunities.sort((a, b) => b.score - a.score);

  return opportunities;
}
