// Fundamental Intelligence Engine — modular, explainable business analysis.
//
// Seven independent sub-scores evaluate different aspects of business quality.
// The overall Fundamental Score combines business growth, profitability,
// balance sheet, consistency, business quality, and earnings quality.
// Valuation quality is computed alongside them but excluded from the overall
// weighting, because the recommendation engine already weighs valuation as its
// own separate factor — including it here would double-count price.

import type { NormalizedFundamentals, Financials } from "../data-providers";
import { type FundamentalSubScore, clamp } from "./common";
import { scoreBusinessGrowth } from "./business-growth";
import { scoreProfitability } from "./profitability";
import { scoreBalanceSheet } from "./balance-sheet";
import { scoreValuationQuality } from "./valuation-quality";
import { scoreConsistency } from "./consistency";
import { scoreBusinessQuality } from "./business-quality";
import { scoreEarningsQuality } from "./earnings-quality";

export type { FundamentalSubScore } from "./common";
export { scoreBusinessGrowth } from "./business-growth";
export { scoreProfitability, computeROCE } from "./profitability";
export { scoreBalanceSheet } from "./balance-sheet";
export {
  scoreValuationQuality,
  getThresholds,
  SECTOR_THRESHOLDS,
  DEFAULT_THRESHOLDS,
  type ValuationThresholds,
} from "./valuation-quality";
export { scoreConsistency } from "./consistency";
export { scoreBusinessQuality } from "./business-quality";
export { scoreEarningsQuality } from "./earnings-quality";

export interface FundamentalIntelligence {
  overall: FundamentalSubScore;
  business_growth: FundamentalSubScore;
  profitability: FundamentalSubScore;
  balance_sheet: FundamentalSubScore;
  valuation_quality: FundamentalSubScore;
  consistency: FundamentalSubScore;
  business_quality: FundamentalSubScore;
  earnings_quality: FundamentalSubScore;
}

// Weights for the overall Fundamental Score. Valuation quality is
// intentionally excluded (see module comment above).
const SUB_SCORE_WEIGHTS: { key: OverallKey; weight: number }[] = [
  { key: "business_growth", weight: 0.15 },
  { key: "profitability", weight: 0.20 },
  { key: "balance_sheet", weight: 0.15 },
  { key: "consistency", weight: 0.10 },
  { key: "business_quality", weight: 0.20 },
  { key: "earnings_quality", weight: 0.20 },
];

type OverallKey = "business_growth" | "profitability" | "balance_sheet" | "consistency" | "business_quality" | "earnings_quality";

export function computeFundamentalIntelligence(
  fund: NormalizedFundamentals | null,
  fin: Financials | null
): FundamentalIntelligence {
  const business_growth = scoreBusinessGrowth(fund, fin);
  const profitability = scoreProfitability(fund, fin);
  const balance_sheet = scoreBalanceSheet(fund, fin);
  const valuation_quality = scoreValuationQuality(fund);
  const consistency = scoreConsistency(fin);
  const business_quality = scoreBusinessQuality(fund, fin);
  const earnings_quality = scoreEarningsQuality(fin);

  const subs: Record<OverallKey, FundamentalSubScore> = {
    business_growth,
    profitability,
    balance_sheet,
    consistency,
    business_quality,
    earnings_quality,
  };

  // Redistribute weights across available sub-scores (same policy the
  // recommendation engine uses for missing factors).
  const available = SUB_SCORE_WEIGHTS.filter(s => subs[s.key].available);
  const missingWeight = SUB_SCORE_WEIGHTS
    .filter(s => !subs[s.key].available)
    .reduce((s, w) => s + w.weight, 0);
  const availableWeight = available.reduce((s, w) => s + w.weight, 0);

  let overallScore = 50;
  if (availableWeight > 0) {
    overallScore = 0;
    for (const { key, weight } of available) {
      const adjusted = weight + (weight / availableWeight) * missingWeight;
      overallScore += subs[key].score * adjusted;
    }
    overallScore = clamp(overallScore);
  }

  const overallAvailable = available.length >= 1;
  const allKeys: OverallKey[] = ["profitability", "business_growth", "balance_sheet", "consistency", "business_quality", "earnings_quality"];
  const strengths = allKeys.flatMap(k => subs[k].strengths);
  const weaknesses = allKeys.flatMap(k => (subs[k].available ? subs[k].weaknesses : []));

  const summary = available
    .map(({ key }) => `${key.replace(/_/g, " ")} ${subs[key].score}/100`)
    .join(", ");
  const explanation = overallAvailable
    ? `Overall fundamental score ${overallScore}/100, combining ${summary}.` +
      (available.length < SUB_SCORE_WEIGHTS.length
        ? ` ${SUB_SCORE_WEIGHTS.length - available.length} sub-score(s) unavailable; weights redistributed.`
        : "")
    : "No fundamental data available to score this company.";

  return {
    overall: {
      score: overallScore,
      available: overallAvailable,
      strengths,
      weaknesses,
      explanation,
    },
    business_growth,
    profitability,
    balance_sheet,
    valuation_quality,
    consistency,
    business_quality,
    earnings_quality,
  };
}
