// Business Quality sub-score: long-term consistency of growth, efficiency, and
// balance sheet strength. Uses multiple years of data to distinguish genuinely
// high-quality businesses from companies that appear strong in a single year.
//
// Sub-components:
//   1. Multi-year Revenue & Earnings Growth
//   2. ROE / ROCE / Margin Consistency
//   3. Balance Sheet Quality (debt quality + trend + liquidity)
//   4. Financial Stability (revenue / profit / margin volatility)

import type { NormalizedFundamentals, Financials } from "../data-providers";
import {
  type FundamentalSubScore,
  unavailable,
  clamp,
  getRowValues,
  nonNull,
  latestValue,
  yoyGrowthSeries,
  stddev,
  pct,
} from "./common";

// ── Helpers ──────────────────────────────────────────────────────────────────

// Coefficient of variation — measures relative spread (stddev / |mean|).
// Lower = more stable. Returns null when data is insufficient or mean is 0.
function coeffOfVariation(nums: number[]): number | null {
  if (nums.length < 2) return null;
  const mean = nums.reduce((s, v) => s + v, 0) / nums.length;
  if (mean === 0) return null;
  return stddev(nums) / Math.abs(mean);
}

// Compute multi-year ROE series from Net Income & Shareholder Equity rows.
function computeROESeries(fin: Financials): number[] {
  const ni = getRowValues(fin.income, "Net Income");
  const eq = getRowValues(fin.balance, "Shareholder Equity");
  if (!ni || !eq) return [];
  const out: number[] = [];
  for (let i = 0; i < Math.min(ni.length, eq.length); i++) {
    if (ni[i] != null && eq[i] != null && eq[i]! > 0) {
      out.push(ni[i]! / eq[i]!);
    }
  }
  return out;
}

// Compute multi-year ROCE series from Operating Income / (Total Assets − Current Liabilities).
function computeROCESeries(fin: Financials): number[] {
  const opInc = getRowValues(fin.income, "Operating Income");
  const assets = getRowValues(fin.balance, "Total Assets");
  const curLiab = getRowValues(fin.balance, "Current Liabilities");
  if (!opInc || !assets || !curLiab) return [];
  const out: number[] = [];
  for (let i = 0; i < Math.min(opInc.length, assets.length, curLiab.length); i++) {
    if (opInc[i] != null && assets[i] != null && curLiab[i] != null) {
      const ce = assets[i]! - curLiab[i]!;
      if (ce > 0) out.push(opInc[i]! / ce);
    }
  }
  return out;
}

// Multi-year net margin series from Net Income / Revenue.
function computeMarginSeries(fin: Financials): number[] {
  const rev = getRowValues(fin.income, "Total Revenue");
  const ni = getRowValues(fin.income, "Net Income");
  if (!rev || !ni) return [];
  const out: number[] = [];
  for (let i = 0; i < Math.min(rev.length, ni.length); i++) {
    if (rev[i] != null && ni[i] != null && rev[i]! > 0) {
      out.push(ni[i]! / rev[i]!);
    }
  }
  return out;
}

// Operating margin series from Operating Income / Revenue.
function computeOpMarginSeries(fin: Financials): number[] {
  const rev = getRowValues(fin.income, "Total Revenue");
  const opInc = getRowValues(fin.income, "Operating Income");
  if (!rev || !opInc) return [];
  const out: number[] = [];
  for (let i = 0; i < Math.min(rev.length, opInc.length); i++) {
    if (rev[i] != null && opInc[i] != null && rev[i]! > 0) {
      out.push(opInc[i]! / rev[i]!);
    }
  }
  return out;
}

// Current ratio series.
function computeCurrentRatioSeries(fin: Financials): number[] {
  const ca = getRowValues(fin.balance, "Current Assets");
  const cl = getRowValues(fin.balance, "Current Liabilities");
  if (!ca || !cl) return [];
  const out: number[] = [];
  for (let i = 0; i < Math.min(ca.length, cl.length); i++) {
    if (ca[i] != null && cl[i] != null && cl[i]! > 0) {
      out.push(ca[i]! / cl[i]!);
    }
  }
  return out;
}

// ── Main scoring function ────────────────────────────────────────────────────

export function scoreBusinessQuality(
  fund: NormalizedFundamentals | null,
  fin: Financials | null
): FundamentalSubScore {
  const strengths: string[] = [];
  const concerns: string[] = [];
  let score = 0;
  let maxScore = 0;

  // ─── 1. Multi-year Growth ─────────────────────────────────────────────────

  const revenueValues = fin ? getRowValues(fin.income, "Total Revenue") : null;
  const netIncomeValues = fin ? getRowValues(fin.income, "Net Income") : null;

  // Revenue growth consistency
  const revGrowth = yoyGrowthSeries(revenueValues);
  if (revGrowth.length >= 2) {
    maxScore += 20;
    const positiveCount = revGrowth.filter(g => g > 0).length;
    const avgGrowth = revGrowth.reduce((s, v) => s + v, 0) / revGrowth.length;
    const sd = stddev(revGrowth);

    // Progressive scoring: reward consistent growers, don't hard-penalize one bad year
    let growthScore = 0;
    // Base: average growth rate
    if (avgGrowth > 0.15) growthScore += 10;
    else if (avgGrowth > 0.08) growthScore += 7;
    else if (avgGrowth > 0) growthScore += 4;
    else growthScore += 1;
    // Bonus: proportion of growth years
    const growthRatio = positiveCount / revGrowth.length;
    growthScore += Math.round(growthRatio * 6);
    // Penalty: high volatility in growth rates (progressive)
    if (sd < 0.10) growthScore += 4;
    else if (sd < 0.20) growthScore += 2;

    score += Math.min(growthScore, 20);
    if (avgGrowth > 0.10 && positiveCount === revGrowth.length) {
      strengths.push(`Revenue grew every year (avg ${pct(avgGrowth, 0)})`);
    } else if (avgGrowth > 0.05 && growthRatio >= 0.67) {
      strengths.push(`Revenue grew in ${positiveCount}/${revGrowth.length} years`);
    } else if (avgGrowth < 0) {
      concerns.push(`Revenue declining on average (${pct(avgGrowth, 0)} avg growth)`);
    }
  }

  // Multi-year earnings growth
  const niGrowth = yoyGrowthSeries(netIncomeValues);
  if (niGrowth.length >= 2) {
    maxScore += 15;
    const positiveCount = niGrowth.filter(g => g > 0).length;
    const growthRatio = positiveCount / niGrowth.length;
    const avgGrowth = niGrowth.reduce((s, v) => s + v, 0) / niGrowth.length;

    let earningsScore = 0;
    if (avgGrowth > 0.15) earningsScore += 8;
    else if (avgGrowth > 0.05) earningsScore += 5;
    else if (avgGrowth > 0) earningsScore += 3;
    else earningsScore += 1;
    earningsScore += Math.round(growthRatio * 7);

    score += Math.min(earningsScore, 15);
    if (growthRatio === 1 && avgGrowth > 0.10) {
      strengths.push(`Earnings grew every year (avg ${pct(avgGrowth, 0)})`);
    } else if (growthRatio < 0.5) {
      concerns.push("Earnings declined in most years");
    }
  }

  // ─── 2. Business Efficiency Consistency ───────────────────────────────────

  const roeSeries = fin ? computeROESeries(fin) : [];
  if (roeSeries.length >= 2) {
    maxScore += 15;
    const cv = coeffOfVariation(roeSeries);
    const allPositive = roeSeries.every(v => v > 0);
    const avgROE = roeSeries.reduce((s, v) => s + v, 0) / roeSeries.length;

    let roeScore = 0;
    // Level: high average ROE
    if (avgROE > 0.18) roeScore += 6;
    else if (avgROE > 0.12) roeScore += 4;
    else if (avgROE > 0.05) roeScore += 2;
    // Consistency: low variation
    if (cv != null && cv < 0.20) roeScore += 5;
    else if (cv != null && cv < 0.40) roeScore += 3;
    else roeScore += 1;
    // All-positive bonus
    if (allPositive) roeScore += 4;

    score += Math.min(roeScore, 15);
    if (allPositive && avgROE > 0.15 && cv != null && cv < 0.25) {
      strengths.push(`ROE consistently high (avg ${pct(avgROE)}, ${roeSeries.length} years)`);
    } else if (!allPositive) {
      concerns.push("ROE turned negative in some years");
    }
  } else if (fund?.roe != null) {
    // Single-year fallback: score with reduced confidence
    maxScore += 10;
    const roe = fund.roe;
    if (roe > 0.18) score += 8;
    else if (roe > 0.12) score += 6;
    else if (roe > 0.05) score += 3;
    else score += 1;
  }

  // ROCE consistency
  const roceSeries = fin ? computeROCESeries(fin) : [];
  if (roceSeries.length >= 2) {
    maxScore += 10;
    const cv = coeffOfVariation(roceSeries);
    const allPositive = roceSeries.every(v => v > 0);
    const avgROCE = roceSeries.reduce((s, v) => s + v, 0) / roceSeries.length;

    let roceScore = 0;
    if (avgROCE > 0.15) roceScore += 4;
    else if (avgROCE > 0.08) roceScore += 3;
    else if (avgROCE > 0) roceScore += 1;
    if (cv != null && cv < 0.25) roceScore += 4;
    else if (cv != null && cv < 0.45) roceScore += 2;
    if (allPositive) roceScore += 2;

    score += Math.min(roceScore, 10);
    if (allPositive && avgROCE > 0.12 && cv != null && cv < 0.30) {
      strengths.push(`ROCE consistently strong (avg ${pct(avgROCE)}, ${roceSeries.length} years)`);
    }
  }

  // Operating margin consistency
  const opMarginSeries = fin ? computeOpMarginSeries(fin) : [];
  if (opMarginSeries.length >= 2) {
    maxScore += 10;
    const cv = coeffOfVariation(opMarginSeries);
    const allPositive = opMarginSeries.every(v => v > 0);
    const avg = opMarginSeries.reduce((s, v) => s + v, 0) / opMarginSeries.length;

    let marginScore = 0;
    if (avg > 0.20) marginScore += 4;
    else if (avg > 0.10) marginScore += 3;
    else if (avg > 0) marginScore += 1;
    if (cv != null && cv < 0.15) marginScore += 4;
    else if (cv != null && cv < 0.30) marginScore += 3;
    else marginScore += 1;
    if (allPositive) marginScore += 2;

    score += Math.min(marginScore, 10);
    if (avg > 0.15 && cv != null && cv < 0.20 && allPositive) {
      strengths.push(`Stable operating margins (avg ${pct(avg)}, low variability)`);
    } else if (!allPositive) {
      concerns.push("Operating margin turned negative in some years");
    }
  }

  // ─── 3. Balance Sheet Quality ─────────────────────────────────────────────

  const debtValues = fin ? nonNull(getRowValues(fin.balance, "Total Debt")) : [];
  const equityValues = fin ? nonNull(getRowValues(fin.balance, "Shareholder Equity")) : [];

  // Debt quality: debt/equity trend across years
  if (debtValues.length >= 2 && equityValues.length >= 2) {
    maxScore += 10;
    const deRatios: number[] = [];
    for (let i = 0; i < Math.min(debtValues.length, equityValues.length); i++) {
      if (equityValues[i]! > 0) deRatios.push(debtValues[i]! / equityValues[i]!);
    }
    if (deRatios.length >= 2) {
      const latest = deRatios[0]!;
      const oldest = deRatios[deRatios.length - 1]!;
      const improving = latest < oldest;
      let deScore = 0;
      if (latest < 0.30) deScore += 4;
      else if (latest < 0.80) deScore += 3;
      else if (latest < 1.5) deScore += 1;
      if (improving) deScore += 4;
      else if (latest <= oldest * 1.1) deScore += 2;
      if (deRatios.every(d => d < 1.0)) deScore += 2;
      score += Math.min(deScore, 10);
      if (improving && latest < 0.50) strengths.push("Leverage declining over time");
      else if (latest > 1.5 && !improving) concerns.push("Leverage high and rising");
    }
  } else if (fund?.debt_to_equity != null) {
    maxScore += 6;
    const de = fund.debt_to_equity / 100; // convert from percentage
    if (de < 0.30) score += 6;
    else if (de < 0.80) score += 4;
    else if (de < 1.5) score += 2;
    else score += 1;
  }

  // Liquidity quality: current ratio trend
  const crSeries = fin ? computeCurrentRatioSeries(fin) : [];
  if (crSeries.length >= 2) {
    maxScore += 10;
    const avg = crSeries.reduce((s, v) => s + v, 0) / crSeries.length;
    const allAboveOne = crSeries.every(v => v >= 1.0);
    const latest = crSeries[0]!;

    let liqScore = 0;
    if (avg > 2.0) liqScore += 4;
    else if (avg > 1.5) liqScore += 3;
    else if (avg > 1.0) liqScore += 2;
    else liqScore += 1;
    if (allAboveOne) liqScore += 3;
    if (latest >= avg) liqScore += 3;
    else liqScore += 1;

    score += Math.min(liqScore, 10);
    if (allAboveOne && avg > 1.5) strengths.push(`Liquidity consistently strong (avg CR ${avg.toFixed(1)})`);
    else if (!allAboveOne) concerns.push("Current ratio fell below 1.0 in some years");
  }

  // ─── 4. Financial Stability ───────────────────────────────────────────────

  // Revenue stability (coefficient of variation)
  const revValues = nonNull(revenueValues);
  if (revValues.length >= 3) {
    maxScore += 10;
    const cv = coeffOfVariation(revValues);
    if (cv != null) {
      // For revenue, lower CV = more predictable top line
      if (cv < 0.10) { score += 10; strengths.push("Very predictable revenue base"); }
      else if (cv < 0.20) { score += 7; }
      else if (cv < 0.35) { score += 4; }
      else { score += 2; concerns.push("Revenue is highly unpredictable between years"); }
    } else {
      score += 5;
    }
  }

  // Net margin stability
  const marginSeries = fin ? computeMarginSeries(fin) : [];
  if (marginSeries.length >= 3) {
    maxScore += 10;
    const sd = stddev(marginSeries);
    const avg = marginSeries.reduce((s, v) => s + v, 0) / marginSeries.length;
    // Progressive: stable margins matter more than absolute level here
    if (sd < 0.02) { score += 10; }
    else if (sd < 0.05) { score += 7; strengths.push("Margins stable across years"); }
    else if (sd < 0.10) { score += 4; }
    else { score += 2; concerns.push("Wide margin swings between years"); }
  }

  if (maxScore === 0) {
    return unavailable("Insufficient multi-year data for business quality analysis");
  }

  const normalized = clamp((score / maxScore) * 100);
  const yearsUsed = Math.max(revValues.length, roeSeries.length, debtValues.length);
  const parts: string[] = [];
  if (revGrowth.length >= 2) parts.push(`${revGrowth.length + 1}-year growth`);
  if (roeSeries.length >= 2) parts.push("ROE consistency");
  if (roceSeries.length >= 2) parts.push("ROCE consistency");
  if (opMarginSeries.length >= 2) parts.push("margin stability");
  if (debtValues.length >= 2) parts.push("debt quality");
  if (crSeries.length >= 2) parts.push("liquidity trend");

  const explanation =
    `Business quality scores ${normalized}/100 across ${yearsUsed} years, evaluating ${parts.join(", ")}. ` +
    (normalized >= 70
      ? "This is a high-quality business with consistent long-term performance — not a one-year wonder."
      : normalized >= 50
        ? "Business quality is reasonable but some dimensions are uneven across years."
        : normalized >= 30
          ? "Quality concerns exist — performance depends heavily on which year you examine."
          : "Business quality is poor — results are unreliable and inconsistent over time.");

  return { score: normalized, available: true, strengths, weaknesses: concerns, explanation };
}
