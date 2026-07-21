import type { Horizon } from "../scoring";
import type {
  RecHistoryRow,
  PricePoint,
  EvaluatedRecommendation,
  CallType,
} from "./types";
import { classifyOutcome, getHorizonDays } from "./metrics";
import { round } from "./utils";

export function evaluateRecommendations(
  history: RecHistoryRow[],
  priceMap: Map<string, PricePoint[]>,
  benchmarkPrices: PricePoint[]
): EvaluatedRecommendation[] {
  const results: EvaluatedRecommendation[] = [];
  const benchmarkByDate = indexByDate(benchmarkPrices);

  for (const rec of history) {
    const prices = priceMap.get(rec.ticker);
    if (!prices || prices.length === 0) continue;

    const call = rec.call as CallType;
    if (call !== "Buy" && call !== "Hold" && call !== "Sell") continue;

    const horizon = rec.horizon as Horizon;
    const recDate = rec.created_at.slice(0, 10);
    const holdingDays = getHorizonDays(horizon);

    const priceAtRec = findClosestPrice(prices, recDate, 3);
    const targetDate = addDays(recDate, holdingDays);
    const priceAfter = findClosestPrice(prices, targetDate, 5);

    let returnPct: number | null = null;
    let benchmarkReturnPct: number | null = null;
    let relativeReturnPct: number | null = null;
    let actualDays: number | null = null;

    if (priceAtRec != null && priceAfter != null) {
      returnPct = round(((priceAfter - priceAtRec) / priceAtRec) * 100);

      const benchStart = findClosestBenchmark(benchmarkByDate, recDate, 3);
      const benchEnd = findClosestBenchmark(benchmarkByDate, targetDate, 5);
      if (benchStart != null && benchEnd != null) {
        benchmarkReturnPct = round(((benchEnd - benchStart) / benchStart) * 100);
        relativeReturnPct = round(returnPct - benchmarkReturnPct);
      }

      actualDays = daysBetween(recDate, targetDate);
    }

    const outcome = classifyOutcome(call, returnPct);

    results.push({
      id: rec.id,
      ticker: rec.ticker,
      horizon,
      call,
      combined_score: rec.combined_score,
      confidence: rec.confidence,
      data_quality: rec.data_quality,
      factor_scores: {
        technical: rec.technical_score,
        fundamental: rec.fundamental_score,
        valuation: rec.valuation_score,
        sentiment: rec.sentiment_score,
        risk: rec.risk_score,
      },
      recorded_at: rec.created_at,
      price_at_rec: priceAtRec,
      price_after: priceAfter,
      return_pct: returnPct,
      benchmark_return_pct: benchmarkReturnPct,
      relative_return_pct: relativeReturnPct,
      holding_days: actualDays,
      outcome,
    });
  }

  return results;
}

function indexByDate(prices: PricePoint[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of prices) {
    map.set(p.date, p.close);
  }
  return map;
}

function findClosestPrice(
  prices: PricePoint[],
  targetDate: string,
  toleranceDays: number
): number | null {
  const target = new Date(targetDate).getTime();

  let best: PricePoint | null = null;
  let bestDist = Infinity;

  for (const p of prices) {
    const dist = Math.abs(new Date(p.date).getTime() - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }

  if (!best) return null;
  const maxMs = toleranceDays * 24 * 60 * 60 * 1000;
  return bestDist <= maxMs ? best.close : null;
}

function findClosestBenchmark(
  byDate: Map<string, number>,
  targetDate: string,
  toleranceDays: number
): number | null {
  const val = byDate.get(targetDate);
  if (val != null) return val;

  for (let d = 1; d <= toleranceDays; d++) {
    const before = byDate.get(addDays(targetDate, -d));
    if (before != null) return before;
    const after = byDate.get(addDays(targetDate, d));
    if (after != null) return after;
  }

  return null;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  const ms = new Date(b).getTime() - new Date(a).getTime();
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

