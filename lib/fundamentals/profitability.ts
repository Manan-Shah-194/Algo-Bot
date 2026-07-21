// Profitability sub-score: ROE, ROA, ROCE, operating margin, net margin.

import type { NormalizedFundamentals, Financials } from "../data-providers";
import {
  type FundamentalSubScore,
  unavailable,
  clamp,
  getRowValues,
  latestValue,
  pct,
} from "./common";

// ROCE = Operating Income / (Total Assets − Current Liabilities), from the
// latest annual statements. Returns null when inputs are missing.
export function computeROCE(fin: Financials | null): number | null {
  if (!fin) return null;
  const opIncome = latestValue(getRowValues(fin.income, "Operating Income"));
  const totalAssets = latestValue(getRowValues(fin.balance, "Total Assets"));
  const currentLiabilities = latestValue(getRowValues(fin.balance, "Current Liabilities"));
  if (opIncome == null || totalAssets == null || currentLiabilities == null) return null;
  const capitalEmployed = totalAssets - currentLiabilities;
  if (capitalEmployed <= 0) return null;
  return opIncome / capitalEmployed;
}

export function scoreProfitability(
  fund: NormalizedFundamentals | null,
  fin: Financials | null
): FundamentalSubScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  let score = 0;
  let maxScore = 0;

  // ROE (same thresholds the legacy fundamental factor used)
  if (fund?.roe != null) {
    maxScore += 25;
    const roe = fund.roe;
    if (roe > 0.20) { score += 25; strengths.push(`ROE ${pct(roe)} — excellent capital efficiency`); }
    else if (roe > 0.15) { score += 20; strengths.push(`ROE ${pct(roe)}`); }
    else if (roe > 0.10) { score += 14; }
    else if (roe > 0) { score += 7; }
    else { weaknesses.push(`ROE ${pct(roe)} — destroying shareholder value`); }
  }

  // ROA
  if (fund?.roa != null) {
    maxScore += 20;
    const roa = fund.roa;
    if (roa > 0.10) { score += 20; strengths.push(`ROA ${pct(roa)} — highly efficient asset base`); }
    else if (roa > 0.05) { score += 15; }
    else if (roa > 0.02) { score += 9; }
    else if (roa > 0) { score += 4; }
    else { weaknesses.push(`ROA ${pct(roa)} — negative return on assets`); }
  }

  // ROCE (computed from statements when available)
  const roce = computeROCE(fin);
  if (roce != null) {
    maxScore += 20;
    if (roce > 0.20) { score += 20; strengths.push(`ROCE ${pct(roce)} — strong return on capital employed`); }
    else if (roce > 0.12) { score += 15; }
    else if (roce > 0.06) { score += 8; }
    else if (roce > 0) { score += 4; }
    else { weaknesses.push(`ROCE ${pct(roce)} — capital employed unproductively`); }
  }

  // Operating margin
  if (fund?.operating_margin != null) {
    maxScore += 15;
    const om = fund.operating_margin;
    if (om > 0.25) { score += 15; strengths.push(`Operating margin ${pct(om)}`); }
    else if (om > 0.15) { score += 11; }
    else if (om > 0.05) { score += 6; }
    else if (om > 0) { score += 2; }
    else { weaknesses.push("Negative operating margin"); }
  }

  // Net margin
  if (fund?.profit_margin != null) {
    maxScore += 20;
    const nm = fund.profit_margin;
    if (nm > 0.20) { score += 20; strengths.push(`Net margin ${pct(nm)} — strong pricing power`); }
    else if (nm > 0.10) { score += 14; }
    else if (nm > 0.05) { score += 8; }
    else if (nm > 0) { score += 4; }
    else { weaknesses.push("Negative net margin"); }
  }

  if (maxScore === 0) {
    return unavailable("No profitability data available");
  }

  const normalized = clamp((score / maxScore) * 100);
  const metrics: string[] = [];
  if (fund?.roe != null) metrics.push(`ROE ${pct(fund.roe)}`);
  if (fund?.roa != null) metrics.push(`ROA ${pct(fund.roa)}`);
  if (roce != null) metrics.push(`ROCE ${pct(roce)}`);
  if (fund?.operating_margin != null) metrics.push(`operating margin ${pct(fund.operating_margin)}`);
  if (fund?.profit_margin != null) metrics.push(`net margin ${pct(fund.profit_margin)}`);
  const explanation =
    `Profitability scores ${normalized}/100 from ${metrics.join(", ")}. ` +
    (normalized >= 70
      ? "The business converts capital and revenue into profit efficiently."
      : normalized >= 45
        ? "Profitability is adequate but not a competitive advantage."
        : "The business struggles to generate returns.");

  return { score: normalized, available: true, strengths, weaknesses, explanation };
}
