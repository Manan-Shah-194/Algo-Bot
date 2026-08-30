// Portfolio AI — holding-level insights. Scores and classifies each holding
// using existing Recommendation, Entry Readiness, Trade Plan, Exit Review engines.

import { computeScoring } from "../scoring";
import { assessOpportunity } from "../opportunities";
import { assessExitReview } from "../exit-review";
import { getAllPositions } from "../transactions";
import { getProvider } from "../data-providers";
import { ensureTables } from "../schema";
import type { HoldingInsight, PerformanceSummary, PortfolioRecommendationSummary } from "./types";

export async function buildHoldingInsights(userId?: string): Promise<{
  holdings: HoldingInsight[];
  quotes: Record<string, number>;
}> {
  await ensureTables();
  const positions = await getAllPositions(userId);
  const active = positions.filter(p => p.quantity > 0);

  if (active.length === 0) return { holdings: [], quotes: {} };

  const provider = getProvider();
  const quotes: Record<string, number> = {};

  await Promise.allSettled(
    active.map(async t => {
      try { quotes[t.ticker] = (await provider.getQuote(t.ticker)).ltp; } catch {
        // Quote unavailable — falls back to avg_cost below
      }
    })
  );

  // Compute total portfolio value for weight calculation
  let totalValue = 0;
  const values: Record<string, number> = {};
  for (const p of active) {
    const ltp = quotes[p.ticker] ?? p.avg_cost;
    const val = ltp * p.quantity;
    values[p.ticker] = val;
    totalValue += val;
  }

  const holdings: HoldingInsight[] = [];

  // Process each holding through existing engines
  for (const pos of active) {
    try {
      const scoring = await computeScoring(pos.ticker);
      const opp = assessOpportunity(scoring);
      const medium = scoring.horizons.medium;
      const ltp = quotes[pos.ticker] ?? pos.avg_cost;
      const currentValue = ltp * pos.quantity;
      const pnlPct = pos.invested > 0 ? ((currentValue - pos.invested) / pos.invested) * 100 : null;

      let exitClassification: string | undefined;
      try {
        const exitReview = await assessExitReview(pos.ticker, scoring);
        exitClassification = exitReview.classification;
      } catch {
        // Exit review is supplementary — holding proceeds without it
      }

      holdings.push({
        ticker: pos.ticker,
        recommendation: medium.call,
        recommendation_score: medium.combined_score,
        entry_score: scoring.entry_readiness?.entry_score ?? null,
        risk_reward: opp.trade_plan?.risk_reward_ratio ?? null,
        pnl_pct: pnlPct != null ? Math.round(pnlPct * 100) / 100 : null,
        current_value: Math.round(currentValue),
        weight_pct: totalValue > 0 ? Math.round((currentValue / totalValue) * 10000) / 100 : 0,
        rs_classification: scoring.relative_strength.classification,
        exit_classification: exitClassification,
        categories: opp.categories.map(c => c.type),
        concerns: [
          ...scoring.factors.risk.weaknesses.slice(0, 2),
          ...scoring.factors.technical.weaknesses.slice(0, 1),
        ],
      });
    } catch {
      // Skip holdings that fail scoring
      const ltp = quotes[pos.ticker] ?? pos.avg_cost;
      const currentValue = ltp * pos.quantity;
      holdings.push({
        ticker: pos.ticker,
        recommendation: "Hold",
        recommendation_score: 50,
        entry_score: null,
        risk_reward: null,
        pnl_pct: pos.invested > 0 ? Math.round(((currentValue - pos.invested) / pos.invested) * 10000) / 100 : null,
        current_value: Math.round(currentValue),
        weight_pct: totalValue > 0 ? Math.round((currentValue / totalValue) * 10000) / 100 : 0,
        rs_classification: "NEUTRAL",
        categories: [],
        concerns: ["Scoring unavailable — data may be insufficient"],
      });
    }
  }

  return { holdings, quotes };
}

export function summarizeRecommendations(holdings: HoldingInsight[]): PortfolioRecommendationSummary {
  const buyTickers: string[] = [];
  const holdTickers: string[] = [];
  const sellTickers: string[] = [];

  for (const h of holdings) {
    if (h.recommendation === "Buy") buyTickers.push(h.ticker);
    else if (h.recommendation === "Sell") sellTickers.push(h.ticker);
    else holdTickers.push(h.ticker);
  }

  const avgScore = holdings.length > 0
    ? Math.round(holdings.reduce((s, h) => s + h.recommendation_score, 0) / holdings.length)
    : 0;

  const sorted = [...holdings].sort((a, b) => b.recommendation_score - a.recommendation_score);
  const strongest = sorted.length > 0
    ? { ticker: sorted[0]!.ticker, score: sorted[0]!.recommendation_score, call: sorted[0]!.recommendation }
    : null;

  return {
    buy_count: buyTickers.length,
    hold_count: holdTickers.length,
    sell_count: sellTickers.length,
    buy_tickers: buyTickers,
    hold_tickers: holdTickers,
    sell_tickers: sellTickers,
    avg_score: avgScore,
    strongest_conviction: strongest,
  };
}

export function summarizePerformance(
  holdings: HoldingInsight[]
): PerformanceSummary {
  const withPnl = holdings.filter(h => h.pnl_pct != null) as (HoldingInsight & { pnl_pct: number })[];

  const sorted = [...withPnl].sort((a, b) => b.pnl_pct - a.pnl_pct);
  const best = sorted.slice(0, 5).map(h => ({ ticker: h.ticker, pnl_pct: h.pnl_pct }));
  const worst = sorted.slice(-5).reverse().map(h => ({ ticker: h.ticker, pnl_pct: h.pnl_pct }));

  const winners = withPnl.filter(h => h.pnl_pct > 0);
  const losers = withPnl.filter(h => h.pnl_pct < 0);

  const totalGain = winners.reduce((s, h) => {
    const invested = h.current_value != null && h.pnl_pct !== 0
      ? h.current_value / (1 + h.pnl_pct / 100)
      : 0;
    return s + (h.current_value ?? 0) - invested;
  }, 0);

  const totalLoss = losers.reduce((s, h) => {
    const invested = h.current_value != null && h.pnl_pct !== 0
      ? h.current_value / (1 + h.pnl_pct / 100)
      : 0;
    return s + (h.current_value ?? 0) - invested;
  }, 0);

  return {
    best_performers: best,
    worst_performers: worst,
    total_winners: winners.length,
    total_losers: losers.length,
    win_rate: withPnl.length > 0 ? Math.round((winners.length / withPnl.length) * 100) : 0,
    total_unrealized_gain: Math.round(totalGain),
    total_unrealized_loss: Math.round(totalLoss),
  };
}
