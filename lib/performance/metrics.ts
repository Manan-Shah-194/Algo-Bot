import type { CallAccuracy, CallType, EvaluatedRecommendation, RecommendationOutcome } from "./types";
import { round } from "./utils";

export function computeCallAccuracy(recs: EvaluatedRecommendation[]): CallAccuracy {
  const resolved = recs.filter(r => r.outcome !== "pending");
  const total = resolved.length;

  if (total === 0) {
    return {
      total: 0, success: 0, failure: 0, neutral: 0, pending: recs.length,
      success_rate: 0, failure_rate: 0, avg_return: 0, max_gain: 0, max_loss: 0,
    };
  }

  const success = resolved.filter(r => r.outcome === "success").length;
  const failure = resolved.filter(r => r.outcome === "failure").length;
  const neutral = resolved.filter(r => r.outcome === "neutral").length;
  const pending = recs.filter(r => r.outcome === "pending").length;

  const returns = resolved.filter(r => r.return_pct != null).map(r => r.return_pct!);
  const avg_return = returns.length > 0
    ? round(returns.reduce((s, v) => s + v, 0) / returns.length)
    : 0;

  return {
    total,
    success,
    failure,
    neutral,
    pending,
    success_rate: round((success / total) * 100),
    failure_rate: round((failure / total) * 100),
    avg_return,
    max_gain: returns.length > 0 ? round(Math.max(...returns)) : 0,
    max_loss: returns.length > 0 ? round(Math.min(...returns)) : 0,
  };
}

export function computeCallAccuracyByType(
  recs: EvaluatedRecommendation[],
  callType: CallType
): CallAccuracy {
  return computeCallAccuracy(recs.filter(r => r.call === callType));
}

const HORIZON_DAYS: Record<string, number> = {
  short: 30,
  medium: 90,
  long: 365,
};

export function getHorizonDays(horizon: string): number {
  return HORIZON_DAYS[horizon] ?? 90;
}

export function classifyOutcome(
  call: CallType,
  returnPct: number | null
): RecommendationOutcome {
  if (returnPct == null) return "pending";

  const THRESHOLD = 2;

  switch (call) {
    case "Buy":
      if (returnPct > THRESHOLD) return "success";
      if (returnPct < -THRESHOLD) return "failure";
      return "neutral";

    case "Sell":
      if (returnPct < -THRESHOLD) return "success";
      if (returnPct > THRESHOLD) return "failure";
      return "neutral";

    case "Hold":
      if (Math.abs(returnPct) <= THRESHOLD * 2) return "success";
      if (returnPct < -THRESHOLD * 2) return "failure";
      return "neutral";

    default:
      return "pending";
  }
}

export function computeCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;

  const x = xs.slice(0, n);
  const y = ys.slice(0, n);

  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;

  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }

  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? 0 : round(num / denom, 4);
}
