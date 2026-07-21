// Portfolio Forecast Engine — Monte Carlo simulation.
// Uses historical returns and volatility. Does NOT predict individual stock prices.

import type { MonteCarloResult, PerformanceProjection, ConfidenceInterval } from "./types";

export function runMonteCarlo(
  currentValue: number,
  annualReturnPct: number,
  annualVolPct: number,
  horizonMonths: number,
  simulations = 5000,
  niftyReturnPct = 12
): MonteCarloResult {
  const monthlyReturn = annualReturnPct / 100 / 12;
  const monthlyVol = (annualVolPct / 100) / Math.sqrt(12);
  const niftyMonthlyReturn = niftyReturnPct / 100 / 12;
  const finalValues: number[] = [];

  for (let i = 0; i < simulations; i++) {
    let value = currentValue;
    for (let m = 0; m < horizonMonths; m++) {
      const z = boxMullerRandom();
      const monthReturn = monthlyReturn + monthlyVol * z;
      value *= (1 + monthReturn);
    }
    finalValues.push(value);
  }

  finalValues.sort((a, b) => a - b);

  const lossCount = finalValues.filter(v => v < currentValue).length;
  const niftyFinalValue = currentValue * Math.pow(1 + niftyMonthlyReturn, horizonMonths);
  const beatNiftyCount = finalValues.filter(v => v > niftyFinalValue).length;

  // Distribution buckets
  const minVal = finalValues[0]!;
  const maxVal = finalValues[finalValues.length - 1]!;
  const bucketCount = 20;
  const bucketSize = (maxVal - minVal) / bucketCount;
  const distribution: { bucket_min: number; bucket_max: number; count: number }[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const bMin = minVal + i * bucketSize;
    const bMax = bMin + bucketSize;
    const count = finalValues.filter(v => v >= bMin && (i === bucketCount - 1 ? v <= bMax : v < bMax)).length;
    distribution.push({ bucket_min: Math.round(bMin), bucket_max: Math.round(bMax), count });
  }

  return {
    simulations,
    horizon_months: horizonMonths,
    percentiles: {
      p5: Math.round(percentile(finalValues, 5)),
      p10: Math.round(percentile(finalValues, 10)),
      p25: Math.round(percentile(finalValues, 25)),
      p50: Math.round(percentile(finalValues, 50)),
      p75: Math.round(percentile(finalValues, 75)),
      p90: Math.round(percentile(finalValues, 90)),
      p95: Math.round(percentile(finalValues, 95)),
    },
    expected_value: Math.round(finalValues.reduce((s, v) => s + v, 0) / simulations),
    probability_of_loss: Math.round((lossCount / simulations) * 100),
    probability_of_beating_nifty: Math.round((beatNiftyCount / simulations) * 100),
    distribution,
  };
}

export function generateProjections(
  currentValue: number,
  annualReturnPct: number,
  annualVolPct: number,
  horizonMonths: number
): PerformanceProjection[] {
  const projections: PerformanceProjection[] = [];
  const monthlyReturn = annualReturnPct / 100 / 12;
  const monthlyVol = (annualVolPct / 100) / Math.sqrt(12);

  for (let m = 1; m <= horizonMonths; m++) {
    const expected = currentValue * Math.pow(1 + monthlyReturn, m);
    const worstAnnual = (annualReturnPct - 2 * annualVolPct) / 100 / 12;
    const bestAnnual = (annualReturnPct + 1.5 * annualVolPct) / 100 / 12;
    const worst = currentValue * Math.pow(1 + worstAnnual, m);
    const best = currentValue * Math.pow(1 + bestAnnual, m);

    projections.push({
      month: m,
      best_case: Math.round(best),
      expected: Math.round(expected),
      worst_case: Math.round(worst),
    });
  }

  return projections;
}

export function generateConfidenceIntervals(
  currentValue: number,
  annualReturnPct: number,
  annualVolPct: number
): ConfidenceInterval[] {
  const horizons = [3, 6, 12, 24, 36];
  return horizons.map(months => {
    const r = annualReturnPct / 100;
    const v = annualVolPct / 100;
    const t = months / 12;
    const expected = currentValue * Math.pow(1 + r, t);
    const stdDev = currentValue * v * Math.sqrt(t);

    return {
      horizon_months: months,
      low: Math.round(expected - 1.96 * stdDev),
      mid: Math.round(expected),
      high: Math.round(expected + 1.96 * stdDev),
      confidence_level: 95,
    };
  });
}

function percentile(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower]!;
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (idx - lower);
}

function boxMullerRandom(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}
