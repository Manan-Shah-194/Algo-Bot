// Business Growth sub-score: revenue growth, earnings growth, growth trend,
// and growth stability across multiple fiscal years.

import type { NormalizedFundamentals, Financials } from "../data-providers";
import {
  type FundamentalSubScore,
  unavailable,
  clamp,
  getRowValues,
  yoyGrowthSeries,
  stddev,
  pct,
} from "./common";

export function scoreBusinessGrowth(
  fund: NormalizedFundamentals | null,
  fin: Financials | null
): FundamentalSubScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  let score = 0;
  let maxScore = 0;

  // Revenue growth (latest, from fundamentals snapshot)
  if (fund?.revenue_growth != null) {
    maxScore += 25;
    const g = fund.revenue_growth;
    if (g > 0.20) { score += 25; strengths.push(`Revenue growing ${pct(g, 0)} — strong expansion`); }
    else if (g > 0.10) { score += 20; strengths.push(`Revenue growing ${pct(g, 0)}`); }
    else if (g > 0) { score += 12; }
    else { score += 3; weaknesses.push(`Revenue declining ${pct(g, 0)}`); }
  }

  // Earnings growth: forward vs trailing EPS, falling back to net income history
  const revenueValues = fin ? getRowValues(fin.income, "Total Revenue") : null;
  const netIncomeValues = fin ? getRowValues(fin.income, "Net Income") : null;
  let earningsScored = false;
  if (fund?.eps_trailing != null && fund.eps_forward != null && fund.eps_trailing > 0) {
    maxScore += 25;
    earningsScored = true;
    const epsG = fund.eps_forward / fund.eps_trailing;
    if (epsG > 1.15) { score += 25; strengths.push(`EPS expected to grow ${pct(epsG - 1, 0)}`); }
    else if (epsG > 1.05) { score += 20; strengths.push(`EPS expected to grow ${pct(epsG - 1, 0)}`); }
    else if (epsG >= 1) { score += 12; }
    else { score += 4; weaknesses.push(`EPS forecast to decline ${pct(1 - epsG, 0)}`); }
  } else if (netIncomeValues) {
    const growth = yoyGrowthSeries(netIncomeValues);
    if (growth.length >= 1) {
      maxScore += 25;
      earningsScored = true;
      const latest = growth[0]!;
      if (latest > 0.15) { score += 25; strengths.push(`Earnings grew ${pct(latest, 0)} last year`); }
      else if (latest > 0.05) { score += 18; }
      else if (latest > 0) { score += 12; }
      else { score += 4; weaknesses.push(`Earnings fell ${pct(-latest, 0)} last year`); }
    }
  }

  // Growth trend: how consistently revenue grew across reported years
  const revGrowth = yoyGrowthSeries(revenueValues);
  if (revGrowth.length >= 2) {
    maxScore += 25;
    const upYears = revGrowth.filter(g => g > 0).length;
    if (upYears === revGrowth.length) {
      score += 25;
      strengths.push(`Revenue grew in all ${revGrowth.length} reported year-over-year periods`);
    } else if (upYears >= (revGrowth.length * 2) / 3) {
      score += 18;
    } else if (upYears >= revGrowth.length / 2) {
      score += 10;
    } else {
      score += 3;
      weaknesses.push(`Revenue declined in ${revGrowth.length - upYears} of ${revGrowth.length} years`);
    }
  }

  // Growth stability: volatility of year-over-year revenue growth
  if (revGrowth.length >= 2) {
    maxScore += 25;
    const sd = stddev(revGrowth);
    if (sd < 0.10) { score += 25; strengths.push("Very stable growth rate"); }
    else if (sd < 0.20) { score += 18; }
    else if (sd < 0.35) { score += 10; }
    else { score += 4; weaknesses.push("Erratic growth — large swings between years"); }
  }

  if (maxScore === 0) {
    return unavailable("No growth data available");
  }

  const normalized = clamp((score / maxScore) * 100);
  const parts: string[] = [];
  if (fund?.revenue_growth != null) parts.push(`revenue growth ${pct(fund.revenue_growth, 0)}`);
  if (earningsScored) parts.push("earnings trajectory assessed");
  if (revGrowth.length >= 2) parts.push(`${revGrowth.length + 1} years of revenue history analyzed`);
  const explanation =
    `Business growth scores ${normalized}/100 based on ${parts.join(", ")}. ` +
    (normalized >= 70
      ? "The company is expanding consistently."
      : normalized >= 45
        ? "Growth is present but uneven or moderate."
        : "Growth is weak, declining, or unstable.");

  return { score: normalized, available: true, strengths, weaknesses, explanation };
}
