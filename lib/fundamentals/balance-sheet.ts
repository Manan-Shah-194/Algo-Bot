// Balance Sheet sub-score: leverage, liquidity, debt trend, financial stability.

import type { NormalizedFundamentals, Financials } from "../data-providers";
import {
  type FundamentalSubScore,
  unavailable,
  clamp,
  getRowValues,
  latestValue,
  nonNull,
  pct,
} from "./common";

export function scoreBalanceSheet(
  fund: NormalizedFundamentals | null,
  fin: Financials | null
): FundamentalSubScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  let score = 0;
  let maxScore = 0;

  // Debt to equity (Yahoo reports this as a percentage, e.g. 45 = 0.45x)
  if (fund?.debt_to_equity != null) {
    maxScore += 30;
    const de = fund.debt_to_equity;
    if (de < 30) { score += 30; strengths.push(`Debt/equity ${de.toFixed(0)}% — low leverage`); }
    else if (de < 80) { score += 22; }
    else if (de < 150) { score += 12; }
    else { score += 4; weaknesses.push(`Debt/equity ${de.toFixed(0)}% — heavily leveraged`); }
  }

  // Current ratio (liquidity) from the latest balance sheet
  const currentAssets = fin ? latestValue(getRowValues(fin.balance, "Current Assets")) : null;
  const currentLiabilities = fin ? latestValue(getRowValues(fin.balance, "Current Liabilities")) : null;
  let currentRatio: number | null = null;
  if (currentAssets != null && currentLiabilities != null && currentLiabilities > 0) {
    maxScore += 25;
    currentRatio = currentAssets / currentLiabilities;
    if (currentRatio > 2) { score += 25; strengths.push(`Current ratio ${currentRatio.toFixed(1)} — strong liquidity`); }
    else if (currentRatio > 1.5) { score += 20; }
    else if (currentRatio > 1) { score += 12; }
    else if (currentRatio > 0.8) { score += 6; weaknesses.push(`Current ratio ${currentRatio.toFixed(1)} — thin liquidity buffer`); }
    else { score += 2; weaknesses.push(`Current ratio ${currentRatio.toFixed(1)} — short-term liabilities exceed assets`); }
  }

  // Debt trend across reported years (values newest-first)
  const debtValues = fin ? nonNull(getRowValues(fin.balance, "Total Debt")) : [];
  if (debtValues.length >= 2) {
    maxScore += 20;
    const latest = debtValues[0]!;
    const oldest = debtValues[debtValues.length - 1]!;
    if (latest === 0) {
      score += 20;
      strengths.push("Debt-free balance sheet");
    } else if (oldest > 0) {
      const change = (latest - oldest) / oldest;
      if (change < -0.10) { score += 20; strengths.push(`Debt reduced ${pct(-change, 0)} over ${debtValues.length} years`); }
      else if (change < 0.10) { score += 14; }
      else if (change < 0.50) { score += 8; }
      else { score += 3; weaknesses.push(`Debt grew ${pct(change, 0)} over ${debtValues.length} years`); }
    } else {
      // Went from zero debt to some debt
      score += 8;
    }
  }

  // Financial stability: cash cushion relative to debt, equity health
  const cash = fund?.total_cash ?? (fin ? latestValue(getRowValues(fin.balance, "Cash & Equivalents")) : null);
  const debt = fund?.total_debt ?? (debtValues.length > 0 ? debtValues[0]! : null);
  if (cash != null && debt != null) {
    maxScore += 25;
    if (debt === 0 || cash > debt) {
      score += 25;
      strengths.push("Net cash position — cash exceeds total debt");
    } else if (cash > debt * 0.5) {
      score += 18;
    } else if (cash > debt * 0.2) {
      score += 10;
    } else {
      score += 5;
      weaknesses.push("Small cash cushion relative to debt");
    }
  }
  const equityValues = fin ? nonNull(getRowValues(fin.balance, "Shareholder Equity")) : [];
  if (equityValues.length >= 1) {
    maxScore += 10;
    const negativeYears = equityValues.filter(v => v <= 0).length;
    if (negativeYears === 0) { score += 10; }
    else { score += 1; weaknesses.push("Negative shareholder equity reported"); }
  }

  if (maxScore === 0) {
    return unavailable("No balance sheet data available");
  }

  const normalized = clamp((score / maxScore) * 100);
  const parts: string[] = [];
  if (fund?.debt_to_equity != null) parts.push(`debt/equity ${fund.debt_to_equity.toFixed(0)}%`);
  if (currentRatio != null) parts.push(`current ratio ${currentRatio.toFixed(1)}`);
  if (debtValues.length >= 2) parts.push(`${debtValues.length}-year debt trend`);
  if (cash != null && debt != null) parts.push("cash-vs-debt cushion");
  const explanation =
    `Balance sheet scores ${normalized}/100 from ${parts.join(", ")}. ` +
    (normalized >= 70
      ? "The balance sheet is conservative and resilient."
      : normalized >= 45
        ? "Leverage and liquidity are manageable but worth monitoring."
        : "The balance sheet carries meaningful financial risk.");

  return { score: normalized, available: true, strengths, weaknesses, explanation };
}
