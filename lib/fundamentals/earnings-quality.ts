// Earnings Quality sub-score: measures whether reported profits are backed by
// real cash generation. High-quality earnings convert to cash reliably; low-
// quality earnings are paper profits that don't materialise as cash flow.
//
// Sub-components:
//   1. CFO/PAT (Cash From Operations vs Profit After Tax) — accrual quality
//   2. Cash Generation Quality — absolute and relative OCF health
//   3. Free Cash Flow Quality — FCF positivity & growth
//   4. Cash Conversion Consistency — stability of CFO/PAT across years

import type { Financials } from "../data-providers";
import {
  type FundamentalSubScore,
  unavailable,
  clamp,
  getRowValues,
  nonNull,
  stddev,
  pct,
} from "./common";

// ── Main scoring function ────────────────────────────────────────────────────

export function scoreEarningsQuality(fin: Financials | null): FundamentalSubScore {
  if (!fin) {
    return unavailable("No financial statements available for earnings quality analysis");
  }

  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;
  let maxScore = 0;

  const revenueValues = getRowValues(fin.income, "Total Revenue");
  const netIncomeValues = getRowValues(fin.income, "Net Income");
  const ocfValues = getRowValues(fin.cashflow, "Operating Cash Flow");
  const fcfValues = getRowValues(fin.cashflow, "Free Cash Flow");
  const capexValues = getRowValues(fin.cashflow, "Capital Expenditure");

  const niNums = nonNull(netIncomeValues);
  const ocfNums = nonNull(ocfValues);
  const fcfNums = nonNull(fcfValues);
  const revNums = nonNull(revenueValues);

  // ─── 1. CFO/PAT Analysis ──────────────────────────────────────────────────
  // CFO/PAT > 1 means the company generates more cash than it reports as
  // profit — a hallmark of conservative accounting and real earnings.

  if (niNums.length >= 1 && ocfNums.length >= 1) {
    const pairCount = Math.min(niNums.length, ocfNums.length);
    const cfoPat: number[] = [];
    for (let i = 0; i < pairCount; i++) {
      if (niNums[i]! > 0) {
        cfoPat.push(ocfNums[i]! / niNums[i]!);
      }
    }

    if (cfoPat.length >= 1) {
      maxScore += 25;
      const latestRatio = cfoPat[0]!;
      const avgRatio = cfoPat.reduce((s, v) => s + v, 0) / cfoPat.length;

      // Progressive scoring based on latest and average
      let cfoScore = 0;
      // Latest year
      if (latestRatio >= 1.2) cfoScore += 10;
      else if (latestRatio >= 1.0) cfoScore += 8;
      else if (latestRatio >= 0.7) cfoScore += 5;
      else if (latestRatio >= 0.4) cfoScore += 2;
      // else 0

      // Multi-year average (if available)
      if (cfoPat.length >= 2) {
        if (avgRatio >= 1.2) cfoScore += 10;
        else if (avgRatio >= 1.0) cfoScore += 8;
        else if (avgRatio >= 0.7) cfoScore += 5;
        else if (avgRatio >= 0.4) cfoScore += 2;
        // Bonus: consistently above 1.0
        if (cfoPat.every(r => r >= 0.8)) cfoScore += 5;
        else if (cfoPat.every(r => r >= 0.5)) cfoScore += 2;
      } else {
        // Single year: reduced max to reflect lower confidence
        cfoScore += Math.min(Math.round(latestRatio * 5), 10);
      }

      score += Math.min(cfoScore, 25);
      if (avgRatio >= 1.0 && cfoPat.length >= 2) {
        strengths.push(`Cash flow exceeds profits (avg CFO/PAT ${avgRatio.toFixed(1)}x over ${cfoPat.length} years)`);
      } else if (latestRatio >= 1.0) {
        strengths.push(`CFO/PAT ${latestRatio.toFixed(1)}x — earnings backed by cash`);
      } else if (latestRatio < 0.5) {
        concerns.push(`CFO/PAT only ${latestRatio.toFixed(1)}x — profits not converting to cash`);
      }
    }
  }

  // ─── 2. Cash Generation Quality ──────────────────────────────────────────
  // OCF relative to revenue: measures how much of the top line converts to
  // operating cash. Consistent positive OCF is more important than level.

  if (ocfNums.length >= 2 && revNums.length >= 2) {
    maxScore += 25;
    const pairCount = Math.min(ocfNums.length, revNums.length);
    const ocfMargins: number[] = [];
    for (let i = 0; i < pairCount; i++) {
      if (revNums[i]! > 0) ocfMargins.push(ocfNums[i]! / revNums[i]!);
    }

    let cashGenScore = 0;
    if (ocfMargins.length >= 2) {
      const avg = ocfMargins.reduce((s, v) => s + v, 0) / ocfMargins.length;
      const allPositive = ocfMargins.every(v => v > 0);
      const cv = ocfMargins.length >= 2 ? stddev(ocfMargins) / Math.max(Math.abs(avg), 0.01) : 0;

      // Level
      if (avg > 0.20) cashGenScore += 10;
      else if (avg > 0.12) cashGenScore += 7;
      else if (avg > 0.05) cashGenScore += 4;
      else if (avg > 0) cashGenScore += 2;
      // Consistency
      if (allPositive) cashGenScore += 8;
      else if (ocfMargins.filter(v => v > 0).length > ocfMargins.length * 0.7) cashGenScore += 4;
      // Stability
      if (cv < 0.30) cashGenScore += 7;
      else if (cv < 0.60) cashGenScore += 4;
      else cashGenScore += 1;

      score += Math.min(cashGenScore, 25);
      if (avg > 0.15 && allPositive) {
        strengths.push(`Strong cash generation (avg ${pct(avg)} of revenue, every year positive)`);
      } else if (!allPositive) {
        concerns.push("Operating cash flow negative in some years");
      }
    }
  } else if (ocfNums.length === 1 && revNums.length >= 1) {
    // Single year fallback with reduced weight
    maxScore += 15;
    const ratio = revNums[0]! > 0 ? ocfNums[0]! / revNums[0]! : 0;
    if (ratio > 0.20) score += 12;
    else if (ratio > 0.10) score += 8;
    else if (ratio > 0) score += 4;
    else score += 1;
  }

  // ─── 3. Free Cash Flow Quality ────────────────────────────────────────────
  // FCF positivity, growth trend, and level relative to net income.

  if (fcfNums.length >= 2) {
    maxScore += 25;
    const positiveCount = fcfNums.filter(v => v > 0).length;
    const positiveRatio = positiveCount / fcfNums.length;
    const latest = fcfNums[0]!;
    const oldest = fcfNums[fcfNums.length - 1]!;

    let fcfScore = 0;
    // Positivity across years
    if (positiveRatio === 1) fcfScore += 10;
    else if (positiveRatio >= 0.75) fcfScore += 7;
    else if (positiveRatio >= 0.5) fcfScore += 4;
    else fcfScore += 1;

    // Growth trend (newest vs oldest, only if both positive)
    if (latest > 0 && oldest > 0) {
      const growth = (latest - oldest) / oldest;
      if (growth > 0.30) fcfScore += 8;
      else if (growth > 0) fcfScore += 5;
      else fcfScore += 2;
    } else if (latest > 0) {
      fcfScore += 4;
    } else {
      fcfScore += 1;
    }

    // FCF/NI quality (latest year): FCF should be close to or above NI
    if (niNums.length >= 1 && niNums[0]! > 0 && latest > 0) {
      const fcfNiRatio = latest / niNums[0]!;
      if (fcfNiRatio > 0.8) fcfScore += 7;
      else if (fcfNiRatio > 0.5) fcfScore += 4;
      else fcfScore += 2;
    }

    score += Math.min(fcfScore, 25);
    if (positiveRatio === 1) {
      strengths.push(`Free cash flow positive in all ${fcfNums.length} years`);
    } else if (positiveRatio < 0.5) {
      concerns.push(`Free cash flow negative in ${fcfNums.length - positiveCount}/${fcfNums.length} years`);
    }
    if (latest > 0 && oldest > 0 && latest > oldest * 1.3) {
      strengths.push("FCF growing over time");
    }
  } else if (fcfNums.length === 1) {
    maxScore += 15;
    if (fcfNums[0]! > 0) {
      score += 10;
      if (niNums.length >= 1 && niNums[0]! > 0 && fcfNums[0]! / niNums[0]! > 0.7) score += 5;
    } else {
      score += 2;
      concerns.push("Free cash flow is negative");
    }
  }

  // ─── 4. Cash Conversion Consistency ───────────────────────────────────────
  // How stable is the CFO/Revenue ratio year to year? Erratic cash conversion
  // suggests earnings quality depends on working capital timing, not operations.

  if (ocfNums.length >= 3 && revNums.length >= 3) {
    maxScore += 25;
    const pairCount = Math.min(ocfNums.length, revNums.length);
    const conversionRatios: number[] = [];
    for (let i = 0; i < pairCount; i++) {
      if (revNums[i]! > 0) conversionRatios.push(ocfNums[i]! / revNums[i]!);
    }

    if (conversionRatios.length >= 3) {
      const avg = conversionRatios.reduce((s, v) => s + v, 0) / conversionRatios.length;
      const sd = stddev(conversionRatios);

      let convScore = 0;
      // Stability of conversion ratio
      if (sd < 0.03) convScore += 12;
      else if (sd < 0.06) convScore += 9;
      else if (sd < 0.10) convScore += 6;
      else if (sd < 0.15) convScore += 3;
      else convScore += 1;

      // Level: positive and meaningful average conversion
      if (avg > 0.15) convScore += 8;
      else if (avg > 0.08) convScore += 6;
      else if (avg > 0) convScore += 3;
      else convScore += 1;

      // Trend: is conversion improving?
      const recentAvg = conversionRatios.slice(0, Math.ceil(conversionRatios.length / 2))
        .reduce((s, v) => s + v, 0) / Math.ceil(conversionRatios.length / 2);
      if (recentAvg > avg) convScore += 5;
      else convScore += 2;

      score += Math.min(convScore, 25);
      if (sd < 0.05 && avg > 0.10) {
        strengths.push(`Cash conversion highly predictable (${pct(avg)} of revenue, σ=${(sd * 100).toFixed(1)}%)`);
      } else if (sd > 0.12) {
        concerns.push(`Erratic cash conversion — varies ${(sd * 100).toFixed(0)}% year to year`);
      }
    }
  }

  if (maxScore === 0) {
    return unavailable("Insufficient cash flow data for earnings quality analysis");
  }

  const normalized = clamp((score / maxScore) * 100);
  const yearsUsed = Math.max(ocfNums.length, fcfNums.length, niNums.length);
  const parts: string[] = [];
  if (ocfNums.length >= 1 && niNums.length >= 1) parts.push("CFO/PAT ratio");
  if (ocfNums.length >= 2) parts.push("cash generation");
  if (fcfNums.length >= 2) parts.push("FCF quality");
  if (ocfNums.length >= 3 && revNums.length >= 3) parts.push("conversion consistency");

  const explanation =
    `Earnings quality scores ${normalized}/100 across ${yearsUsed} years, evaluating ${parts.join(", ")}. ` +
    (normalized >= 70
      ? "Reported profits are well-backed by real cash — high confidence in stated earnings."
      : normalized >= 50
        ? "Cash generation is adequate but not fully aligned with reported profits."
        : normalized >= 30
          ? "Cash conversion is inconsistent — reported earnings may overstate economic reality."
          : "Earnings quality is poor — profits are largely paper-based and not generating cash.");

  return { score: normalized, available: true, strengths, weaknesses: concerns, explanation };
}
