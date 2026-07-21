// Portfolio Rebalancing Engine — optimizer.
// Consumes outputs from existing engines to determine optimal allocation.

import type { HoldingInsight } from "../portfolio-ai/types";
import type {
  RebalanceAction,
  RebalanceActionType,
  RebalanceConstraints,
  SectorAdjustment,
  DEFAULT_CONSTRAINTS,
} from "./types";

interface OptimizerInput {
  holdings: HoldingInsight[];
  quotes: Record<string, number>;
  sectorMap: Record<string, string>;
  sectorAllocation: { sector: string; pct: number }[];
  positionAllocation: { ticker: string; pct: number; value: number }[];
  totalValue: number;
  constraints: RebalanceConstraints;
  opportunities: { ticker: string; score: number; categories: string[] }[];
}

export function optimizePositions(input: OptimizerInput): RebalanceAction[] {
  const {
    holdings, quotes, sectorMap, positionAllocation,
    totalValue, constraints, opportunities,
  } = input;

  const actions: RebalanceAction[] = [];
  const posMap = new Map(positionAllocation.map(p => [p.ticker, p]));

  for (const h of holdings) {
    const pos = posMap.get(h.ticker);
    const currentWeight = pos?.pct ?? 0;
    const currentValue = pos?.value ?? 0;
    const ltp = quotes[h.ticker] ?? 0;
    if (ltp === 0) continue;

    const { action, targetWeight, reasons } = classifyAction(h, currentWeight, constraints);

    const deltaValue = ((targetWeight - currentWeight) / 100) * totalValue;
    const deltaShares = ltp > 0 ? Math.round(deltaValue / ltp) : 0;

    if (action === "HOLD" && Math.abs(deltaValue) < constraints.min_trade_value) {
      actions.push({
        ticker: h.ticker,
        action: "HOLD",
        current_weight_pct: round2(currentWeight),
        target_weight_pct: round2(currentWeight),
        current_value: Math.round(currentValue),
        delta_value: 0,
        delta_shares: 0,
        conviction: h.recommendation_score,
        confidence: h.entry_score ?? 50,
        reasons: ["Position is appropriately sized"],
      });
      continue;
    }

    let replacement: string | undefined;
    if (action === "SELL" || action === "REPLACE") {
      const sector = sectorMap[h.ticker] ?? "Unknown";
      const candidate = opportunities.find(o =>
        (sectorMap[o.ticker] ?? "Unknown") === sector &&
        o.score >= 60 &&
        !holdings.some(existing => existing.ticker === o.ticker)
      );
      if (candidate) {
        replacement = candidate.ticker;
        reasons.push(`Consider replacing with ${candidate.ticker} (score: ${candidate.score})`);
      }
    }

    actions.push({
      ticker: h.ticker,
      action,
      current_weight_pct: round2(currentWeight),
      target_weight_pct: round2(targetWeight),
      current_value: Math.round(currentValue),
      delta_value: Math.round(deltaValue),
      delta_shares: deltaShares,
      conviction: h.recommendation_score,
      confidence: h.entry_score ?? 50,
      reasons,
      replacement,
    });
  }

  // Add BUY suggestions from opportunities not already held
  const heldTickers = new Set(holdings.map(h => h.ticker));
  const buyBudget = totalValue * (constraints.max_turnover_pct / 100) * 0.5;
  let spent = 0;
  const topOpps = opportunities
    .filter(o => !heldTickers.has(o.ticker) && o.score >= 60)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  for (const opp of topOpps) {
    const targetWeight = Math.min(
      constraints.max_position_pct * 0.6,
      (buyBudget - spent) / totalValue * 100
    );
    if (targetWeight < 2) break;
    const deltaValue = (targetWeight / 100) * totalValue;
    if (spent + deltaValue > buyBudget) break;
    const ltp = quotes[opp.ticker];
    if (!ltp) continue;

    spent += deltaValue;
    actions.push({
      ticker: opp.ticker,
      action: "BUY",
      current_weight_pct: 0,
      target_weight_pct: round2(targetWeight),
      current_value: 0,
      delta_value: Math.round(deltaValue),
      delta_shares: Math.round(deltaValue / ltp),
      conviction: opp.score,
      confidence: 50,
      reasons: [
        `High opportunity score (${opp.score})`,
        ...opp.categories.slice(0, 2).map(c => c.replace(/_/g, " ")),
      ],
    });
  }

  return actions.sort((a, b) => actionPriority(a.action) - actionPriority(b.action));
}

function classifyAction(
  h: HoldingInsight,
  currentWeight: number,
  constraints: RebalanceConstraints
): { action: RebalanceActionType; targetWeight: number; reasons: string[] } {
  const reasons: string[] = [];
  const score = h.recommendation_score;
  const exit = h.exit_classification;
  const rs = h.rs_classification;

  // EXIT signals
  if (exit === "EXIT_REVIEW" || h.recommendation === "Sell") {
    reasons.push(exit === "EXIT_REVIEW" ? "Exit review flagged" : "Sell recommendation");
    if (h.concerns.length > 0) reasons.push(h.concerns[0]!);
    return { action: "SELL", targetWeight: 0, reasons };
  }

  // REDUCE signals
  if (exit === "REDUCE_REVIEW" || currentWeight > constraints.max_position_pct) {
    if (currentWeight > constraints.max_position_pct) {
      reasons.push(`Position exceeds ${constraints.max_position_pct}% limit (${currentWeight.toFixed(1)}%)`);
    }
    if (exit === "REDUCE_REVIEW") reasons.push("Reduce review flagged");
    const target = Math.min(currentWeight * 0.6, constraints.max_position_pct * 0.8);
    return { action: "REDUCE", targetWeight: target, reasons };
  }

  // REPLACE — weak holding with low conviction
  if (score < 35 && rs === "LAGGARD") {
    reasons.push("Low conviction score with market laggard status");
    return { action: "REPLACE", targetWeight: 0, reasons };
  }

  // Conviction-based weight adjustment
  let targetWeight = currentWeight;
  if (score >= 75 && currentWeight < constraints.max_position_pct * 0.8) {
    targetWeight = Math.min(currentWeight * 1.2, constraints.max_position_pct * 0.8);
    reasons.push("High conviction — increase allocation");
  } else if (score >= 55) {
    reasons.push("Adequate conviction — maintain position");
  } else if (score < 45) {
    targetWeight = currentWeight * 0.8;
    reasons.push("Below-average conviction — trim position");
  } else {
    reasons.push("Position is appropriately sized");
  }

  return { action: "HOLD", targetWeight, reasons };
}

export function computeSectorAdjustments(
  sectorAllocation: { sector: string; pct: number }[],
  sectorMap: Record<string, string>,
  holdings: HoldingInsight[],
  maxSectorPct: number
): SectorAdjustment[] {
  const idealPerSector = Math.min(maxSectorPct, 100 / Math.max(sectorAllocation.length, 3));
  return sectorAllocation.map(s => {
    const tickers = holdings.filter(h => (sectorMap[h.ticker] ?? "Unknown") === s.sector).map(h => h.ticker);
    let status: "overweight" | "underweight" | "balanced";
    let targetPct: number;
    if (s.pct > maxSectorPct) {
      status = "overweight";
      targetPct = maxSectorPct;
    } else if (s.pct < idealPerSector * 0.5 && s.sector !== "Unknown") {
      status = "underweight";
      targetPct = idealPerSector;
    } else {
      status = "balanced";
      targetPct = s.pct;
    }
    return {
      sector: s.sector,
      current_pct: round2(s.pct),
      target_pct: round2(targetPct),
      status,
      adjustment_pct: round2(targetPct - s.pct),
      affected_tickers: tickers,
    };
  });
}

function actionPriority(a: RebalanceActionType): number {
  const order: Record<RebalanceActionType, number> = { SELL: 0, REPLACE: 1, REDUCE: 2, BUY: 3, HOLD: 4 };
  return order[a] ?? 5;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
