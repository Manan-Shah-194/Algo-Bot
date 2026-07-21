// Financial Consistency sub-score: does the company produce stable results
// across multiple fiscal years, or does the latest statement flatter it?

import type { Financials } from "../data-providers";
import {
  type FundamentalSubScore,
  unavailable,
  clamp,
  getRowValues,
  nonNull,
  yoyGrowthSeries,
  stddev,
} from "./common";

export function scoreConsistency(fin: Financials | null): FundamentalSubScore {
  if (!fin) {
    return unavailable("No multi-year financial statements available");
  }

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  let score = 0;
  let maxScore = 0;

  const revenueValues = getRowValues(fin.income, "Total Revenue");
  const netIncomeValues = getRowValues(fin.income, "Net Income");
  const fcfValues = getRowValues(fin.cashflow, "Free Cash Flow");
  const ocfValues = getRowValues(fin.cashflow, "Operating Cash Flow");

  // Earnings consistency: positive and growing net income across years
  const ni = nonNull(netIncomeValues);
  if (ni.length >= 2) {
    maxScore += 25;
    const allPositive = ni.every(v => v > 0);
    const growing = ni[0]! > ni[ni.length - 1]!; // values newest-first
    if (allPositive && growing) {
      score += 25;
      strengths.push(`Profitable in all ${ni.length} reported years with growing earnings`);
    } else if (allPositive) {
      score += 18;
      strengths.push(`Profitable in all ${ni.length} reported years`);
    } else if (ni.filter(v => v > 0).length > ni.length / 2) {
      score += 10;
      weaknesses.push("Loss-making in some years");
    } else {
      score += 3;
      weaknesses.push("Unprofitable in most reported years");
    }
  }

  // Revenue consistency: fraction of years revenue grew
  const revGrowth = yoyGrowthSeries(revenueValues);
  if (revGrowth.length >= 2) {
    maxScore += 25;
    const upYears = revGrowth.filter(g => g > 0).length;
    if (upYears === revGrowth.length) { score += 25; strengths.push("Revenue increased every year"); }
    else if (upYears >= (revGrowth.length * 2) / 3) { score += 18; }
    else if (upYears >= revGrowth.length / 2) { score += 10; }
    else { score += 4; weaknesses.push("Revenue shrank in most years"); }
  }

  // Free cash flow consistency (same rule the legacy fundamental factor used)
  const fcf = nonNull(fcfValues);
  if (fcf.length >= 2) {
    maxScore += 25;
    const positiveYears = fcf.filter(v => v > 0).length;
    if (positiveYears === fcf.length) { score += 25; strengths.push("Consistent free cash flow"); }
    else if (positiveYears > fcf.length / 2) { score += 15; }
    else { score += 4; weaknesses.push("Inconsistent free cash flow"); }
  } else {
    // Fall back to operating cash flow when FCF is not reported
    const ocf = nonNull(ocfValues);
    if (ocf.length >= 2) {
      maxScore += 25;
      const positiveYears = ocf.filter(v => v > 0).length;
      if (positiveYears === ocf.length) { score += 22; strengths.push("Consistently positive operating cash flow"); }
      else if (positiveYears > ocf.length / 2) { score += 13; }
      else { score += 4; weaknesses.push("Inconsistent operating cash flow"); }
    }
  }

  // Margin stability: net margin volatility across years
  if (revenueValues && netIncomeValues) {
    const margins: number[] = [];
    for (let i = 0; i < Math.min(revenueValues.length, netIncomeValues.length); i++) {
      const rev = revenueValues[i];
      const niv = netIncomeValues[i];
      if (rev != null && niv != null && rev > 0) margins.push(niv / rev);
    }
    if (margins.length >= 3) {
      maxScore += 25;
      const sd = stddev(margins);
      if (sd < 0.03) { score += 25; strengths.push("Very stable profit margins year to year"); }
      else if (sd < 0.06) { score += 18; }
      else if (sd < 0.12) { score += 10; }
      else { score += 4; weaknesses.push("Volatile profit margins between years"); }
    }
  }

  if (maxScore === 0) {
    return unavailable("Insufficient multi-year data for consistency analysis");
  }

  const years = Math.max(ni.length, nonNull(revenueValues).length);
  const normalized = clamp((score / maxScore) * 100);
  const explanation =
    `Financial consistency scores ${normalized}/100 across ${years} reported years of statements. ` +
    (normalized >= 70
      ? "Performance is dependable — the latest results are typical, not an outlier."
      : normalized >= 45
        ? "Results are moderately stable with some year-to-year variation."
        : "Results swing significantly between years — treat single-year metrics with caution.");

  return { score: normalized, available: true, strengths, weaknesses, explanation };
}
