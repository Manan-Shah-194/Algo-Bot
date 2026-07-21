// Phase 8A: Relative Strength vs NIFTY 50
import { cached } from "./cache";
import { getProvider } from "./data-providers";

const RS_TTL = 10 * 60 * 1000; // 10 min cache

export type RSClassification = "MARKET_LEADER" | "IMPROVING" | "NEUTRAL" | "WEAKENING" | "LAGGARD";

export interface RelativeStrengthResult {
  score: number; // 0-100
  classification: RSClassification;
  relative1m: number | null;
  relative3m: number | null;
  relative6m: number | null;
  relative12m: number | null;
  trend: "improving" | "stable" | "deteriorating";
}

export async function computeRelativeStrength(
  stockCloses: number[],
  niftyCloses: number[]
): Promise<RelativeStrengthResult> {
  const periods: { name: string; days: number }[] = [
    { name: "1m", days: 22 },
    { name: "3m", days: 66 },
    { name: "6m", days: 132 },
    { name: "12m", days: 252 },
  ];

  const relatives: Record<string, number | null> = {};
  const available: { period: string; value: number; days: number }[] = [];

  for (const { name, days } of periods) {
    const stockReturn = calcReturn(stockCloses, days);
    const niftyReturn = calcReturn(niftyCloses, days);
    if (stockReturn != null && niftyReturn != null) {
      const rel = stockReturn - niftyReturn;
      relatives[name] = Math.round(rel * 100) / 100;
      available.push({ period: name, value: rel, days });
    } else {
      relatives[name] = null;
    }
  }

  if (available.length === 0) {
    return {
      score: 50,
      classification: "NEUTRAL",
      relative1m: null,
      relative3m: null,
      relative6m: null,
      relative12m: null,
      trend: "stable",
    };
  }

  // Score: weighted average of relative returns, mapped to 0-100
  // Short-term relative strength gets more weight
  const weights: Record<string, number> = { "1m": 0.35, "3m": 0.30, "6m": 0.20, "12m": 0.15 };
  let weightedSum = 0;
  let totalWeight = 0;

  for (const { period, value } of available) {
    const w = weights[period] ?? 0.25;
    // Map relative return to score: +20% → 100, -20% → 0, 0% → 50
    const mapped = Math.max(0, Math.min(100, 50 + value * 2.5));
    weightedSum += mapped * w;
    totalWeight += w;
  }

  const score = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;

  // Determine trend: compare shorter-term vs longer-term relative returns
  let trend: "improving" | "stable" | "deteriorating" = "stable";
  const r1m = relatives["1m"];
  const r3m = relatives["3m"];
  const r6m = relatives["6m"];

  if (r1m != null && r3m != null) {
    if (r1m > r3m + 2) trend = "improving";
    else if (r1m < r3m - 2) trend = "deteriorating";
  } else if (r1m != null && r6m != null) {
    if (r1m > r6m + 3) trend = "improving";
    else if (r1m < r6m - 3) trend = "deteriorating";
  }

  // Classification
  const classification = classify(score, available, trend);

  return {
    score,
    classification,
    relative1m: relatives["1m"] ?? null,
    relative3m: relatives["3m"] ?? null,
    relative6m: relatives["6m"] ?? null,
    relative12m: relatives["12m"] ?? null,
    trend,
  };
}

function calcReturn(closes: number[], days: number): number | null {
  if (closes.length < days + 1) return null;
  const current = closes[closes.length - 1]!;
  const past = closes[closes.length - 1 - days]!;
  if (past === 0) return null;
  return ((current - past) / past) * 100;
}

function classify(
  score: number,
  available: { period: string; value: number }[],
  trend: "improving" | "stable" | "deteriorating"
): RSClassification {
  // MARKET_LEADER: consistently outperforming across multiple timeframes
  const allPositive = available.length >= 2 && available.every(a => a.value > 2);
  if (score >= 70 && allPositive) return "MARKET_LEADER";

  // IMPROVING: trend is improving, shorter timeframes better than longer
  if (trend === "improving" && score >= 50) return "IMPROVING";

  // LAGGARD: consistently underperforming
  const allNegative = available.length >= 2 && available.every(a => a.value < -2);
  if (score <= 30 && allNegative) return "LAGGARD";

  // WEAKENING: trend is deteriorating
  if (trend === "deteriorating" && score <= 50) return "WEAKENING";

  // NEUTRAL: everything else
  if (score >= 55) return "IMPROVING";
  if (score <= 45) return "WEAKENING";
  return "NEUTRAL";
}

export async function fetchNiftyCloses(): Promise<number[]> {
  return cached("nifty:closes:1y", 5 * 60 * 1000, async () => {
    return getProvider().getHistory("NIFTY");
  });
}
