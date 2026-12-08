import { getSnapshots, type Snapshot } from "@/lib/snapshots";

export interface AdvancedMetrics {
  data_status: "ready" | "insufficient_history";
  snapshot_count: number;
  observations: string[];
  var_95: number;
  cvar_95: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  daily_volatility: number;
  annualized_volatility: number;
  max_drawdown: number;
}

export function calculateDailyReturns(prices: number[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    if (prices[i - 1] !== 0) {
      returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
    }
  }
  return returns;
}

export function calculateVaR(returns: number[], confidence = 0.95): number {
  if (returns.length === 0) return 0;
  const sorted = [...returns].sort((a, b) => a - b);
  const index = Math.ceil((1 - confidence) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

export function calculateCVaR(returns: number[], confidence = 0.95): number {
  if (returns.length === 0) return 0;
  const sorted = [...returns].sort((a, b) => a - b);
  const cutoffIndex = Math.ceil((1 - confidence) * sorted.length);
  const tail = sorted.slice(0, Math.max(1, cutoffIndex));
  return tail.reduce((a, b) => a + b, 0) / tail.length;
}

export function calculateSharpeRatio(
  returns: number[],
  riskFreeRate = 6.5 / 100 / 252
): number {
  if (returns.length === 0) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance =
    returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  if (stdDev === 0) return 0;
  return (mean - riskFreeRate) / stdDev;
}

export function calculateSortinoRatio(
  returns: number[],
  targetReturn = 0,
  riskFreeRate = 6.5 / 100 / 252
): number {
  if (returns.length === 0) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const downside = returns
    .filter((r) => r < targetReturn)
    .map((r) => (r - targetReturn) ** 2);
  if (downside.length === 0) return mean > riskFreeRate ? Infinity : 0;
  const downsideStdDev = Math.sqrt(downside.reduce((a, b) => a + b, 0) / downside.length);
  if (downsideStdDev === 0) return 0;
  return (mean - riskFreeRate) / downsideStdDev;
}

export function calculateCalmarRatio(
  returns: number[],
  maxDrawdown: number
): number {
  if (returns.length === 0 || maxDrawdown >= 0) return 0;
  const totalReturn = returns.reduce((a, b) => a + b, 0);
  const annualizedReturn = (1 + totalReturn / returns.length) ** 252 - 1;
  return annualizedReturn / Math.abs(maxDrawdown);
}

export function calculateMaxDrawdown(values: number[]): number {
  if (values.length < 2) return 0;
  let peak = values[0];
  let maxDD = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    const dd = (v - peak) / peak;
    if (dd < maxDD) maxDD = dd;
  }
  return maxDD;
}

export async function computeAdvancedMetrics(): Promise<AdvancedMetrics> {
  const empty: AdvancedMetrics = {
    data_status: "insufficient_history",
    snapshot_count: 0,
    observations: ["At least 5 portfolio snapshots are required before risk metrics are meaningful."],
    var_95: 0, cvar_95: 0, sharpe: 0, sortino: 0, calmar: 0,
    daily_volatility: 0, annualized_volatility: 0, max_drawdown: 0,
  };

  try {
    const snapshots = await getSnapshots();
    if (snapshots.length < 5) return { ...empty, snapshot_count: snapshots.length };

    const values = snapshots.map((s) => s.current);
    const returns = calculateDailyReturns(values);
    if (returns.length < 2) return { ...empty, snapshot_count: snapshots.length };

    const maxDD = calculateMaxDrawdown(values);
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / returns.length;
    const dailyVol = Math.sqrt(variance);

    return {
      data_status: "ready",
      snapshot_count: snapshots.length,
      observations: ["Metrics are calculated from captured portfolio snapshots."],
      var_95: calculateVaR(returns, 0.95),
      cvar_95: calculateCVaR(returns, 0.95),
      sharpe: calculateSharpeRatio(returns),
      sortino: calculateSortinoRatio(returns),
      calmar: calculateCalmarRatio(returns, maxDD),
      daily_volatility: dailyVol,
      annualized_volatility: dailyVol * Math.sqrt(252),
      max_drawdown: maxDD,
    };
  } catch (e) {
    console.error("Failed to compute advanced metrics:", e);
    return empty;
  }
}
