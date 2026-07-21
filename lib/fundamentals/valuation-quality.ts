// Valuation Quality sub-score: PE, PB, PEG, earnings yield with sector-aware
// thresholds. The scoring math is ported unchanged from the legacy
// scoreValuation() in lib/scoring.ts so the recommendation engine's valuation
// factor stays numerically identical.

import type { NormalizedFundamentals } from "../data-providers";
import { type FundamentalSubScore, unavailable, clamp } from "./common";

export interface ValuationThresholds {
  pe_low: number;
  pe_mid: number;
  pe_high: number;
  pb_low: number;
  pb_mid: number;
  pb_high: number;
}

export const SECTOR_THRESHOLDS: Record<string, ValuationThresholds> = {
  "Financial Services": { pe_low: 10, pe_mid: 18, pe_high: 30, pb_low: 1.0, pb_mid: 2.5, pb_high: 5.0 },
  "Technology":         { pe_low: 18, pe_mid: 30, pe_high: 50, pb_low: 3.0, pb_mid: 8.0, pb_high: 15.0 },
  "Consumer Cyclical":  { pe_low: 15, pe_mid: 28, pe_high: 45, pb_low: 2.0, pb_mid: 5.0, pb_high: 10.0 },
  "Consumer Defensive": { pe_low: 20, pe_mid: 35, pe_high: 55, pb_low: 3.0, pb_mid: 8.0, pb_high: 15.0 },
  "Energy":             { pe_low: 6, pe_mid: 12, pe_high: 20, pb_low: 0.8, pb_mid: 1.8, pb_high: 3.5 },
  "Industrials":        { pe_low: 12, pe_mid: 22, pe_high: 35, pb_low: 1.5, pb_mid: 4.0, pb_high: 8.0 },
  "Healthcare":         { pe_low: 15, pe_mid: 28, pe_high: 45, pb_low: 2.0, pb_mid: 5.0, pb_high: 10.0 },
  "Basic Materials":    { pe_low: 8, pe_mid: 15, pe_high: 25, pb_low: 1.0, pb_mid: 2.5, pb_high: 5.0 },
  "Utilities":          { pe_low: 10, pe_mid: 18, pe_high: 28, pb_low: 1.0, pb_mid: 2.0, pb_high: 4.0 },
  "Real Estate":        { pe_low: 12, pe_mid: 22, pe_high: 35, pb_low: 1.0, pb_mid: 2.5, pb_high: 5.0 },
  "Communication Services": { pe_low: 12, pe_mid: 22, pe_high: 40, pb_low: 1.5, pb_mid: 4.0, pb_high: 8.0 },
};

export const DEFAULT_THRESHOLDS: ValuationThresholds = {
  pe_low: 12, pe_mid: 22, pe_high: 40, pb_low: 1.5, pb_mid: 4.0, pb_high: 8.0,
};

export function getThresholds(sector: string | null): ValuationThresholds {
  if (!sector) return DEFAULT_THRESHOLDS;
  return SECTOR_THRESHOLDS[sector] || DEFAULT_THRESHOLDS;
}

export function scoreValuationQuality(fund: NormalizedFundamentals | null): FundamentalSubScore {
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (!fund) {
    return unavailable("No valuation data available");
  }

  const thresholds = getThresholds(fund.sector);
  let score = 0;
  let factors = 0;

  const pe = fund.pe_trailing ?? fund.pe_forward;
  if (pe != null && pe > 0) {
    if (pe < thresholds.pe_low) { score += 35; strengths.push(`P/E ${pe.toFixed(1)} — undervalued for sector`); }
    else if (pe < thresholds.pe_mid) { score += 25; strengths.push(`P/E ${pe.toFixed(1)} — fair value`); }
    else if (pe < thresholds.pe_high) { score += 12; }
    else { weaknesses.push(`P/E ${pe.toFixed(1)} — expensive for sector`); score += 3; }
    factors++;
  }

  if (fund.price_to_book != null && fund.price_to_book > 0) {
    const pb = fund.price_to_book;
    if (pb < thresholds.pb_low) { score += 25; strengths.push(`P/B ${pb.toFixed(1)} — deep value`); }
    else if (pb < thresholds.pb_mid) { score += 18; }
    else if (pb < thresholds.pb_high) { score += 8; }
    else { weaknesses.push(`P/B ${pb.toFixed(1)} — premium valuation`); score += 2; }
    factors++;
  }

  let earningsYield: number | null = null;
  if (pe != null && pe > 0) {
    earningsYield = (1 / pe) * 100;
    if (earningsYield > 8) { score += 20; strengths.push(`Earnings yield ${earningsYield.toFixed(1)}%`); }
    else if (earningsYield > 5) { score += 14; }
    else if (earningsYield > 3) { score += 8; }
    else { score += 3; }
    factors++;
  }

  const peg = fund.peg_ratio
    ?? (pe != null && pe > 0 && fund.revenue_growth != null && fund.revenue_growth > 0
      ? pe / (fund.revenue_growth * 100)
      : null);
  if (peg != null && peg > 0) {
    if (peg < 1) { score += 20; strengths.push(`PEG ratio ${peg.toFixed(1)} — growth at reasonable price`); }
    else if (peg < 2) { score += 14; }
    else if (peg < 3) { score += 7; }
    else { weaknesses.push("Expensive relative to growth"); score += 2; }
    factors++;
  }

  if (factors === 0) {
    return unavailable("No valuation metrics available");
  }

  const maxPossible = factors <= 2 ? factors * 30 : 100;
  const normalized = clamp((score / maxPossible) * 100);

  const metrics: string[] = [];
  if (pe != null && pe > 0) metrics.push(`P/E ${pe.toFixed(1)}`);
  if (fund.price_to_book != null && fund.price_to_book > 0) metrics.push(`P/B ${fund.price_to_book.toFixed(1)}`);
  if (peg != null && peg > 0) metrics.push(`PEG ${peg.toFixed(1)}`);
  if (earningsYield != null) metrics.push(`earnings yield ${earningsYield.toFixed(1)}%`);
  const sectorNote = fund.sector ? ` against ${fund.sector} sector benchmarks` : " against market-wide benchmarks";
  const explanation =
    `Valuation quality scores ${normalized}/100 from ${metrics.join(", ")}${sectorNote}. ` +
    (normalized >= 70
      ? "The stock trades at an attractive price for what the business earns."
      : normalized >= 45
        ? "The stock is roughly fairly priced."
        : "The stock is expensive relative to earnings, book value, or growth.");

  return { score: normalized, available: true, strengths, weaknesses, explanation };
}
