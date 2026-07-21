// Portfolio AI — allocation analysis layer.

import type { PortfolioSnapshot } from "./summary";
import type { AllocationInsight, ConcentrationWarning, PortfolioAllocationAnalysis } from "./types";

const POSITION_THRESHOLD = 20;
const SECTOR_THRESHOLD = 35;
const IDEAL_MIN_POSITIONS = 8;
const IDEAL_MIN_SECTORS = 4;

export function analyzeAllocation(snapshot: PortfolioSnapshot): PortfolioAllocationAnalysis {
  const alloc = snapshot.allocation;

  const sectorAllocation = alloc?.sector_allocation ?? [];
  const positionAllocation = alloc?.position_allocation ?? [];
  const sectorCount = sectorAllocation.length;
  const positionCount = positionAllocation.length;

  const concentrationWarnings: ConcentrationWarning[] = [];
  const allocationInsights: AllocationInsight[] = [];

  // Position concentration warnings
  for (const pos of positionAllocation) {
    if (pos.pct > POSITION_THRESHOLD) {
      concentrationWarnings.push({
        type: "position",
        name: pos.ticker,
        pct: pos.pct,
        threshold: POSITION_THRESHOLD,
        severity: pos.pct > 30 ? "high" : "medium",
        message: `${pos.ticker} is ${pos.pct.toFixed(1)}% of portfolio (threshold: ${POSITION_THRESHOLD}%)`,
      });
    }
  }

  // Sector concentration warnings
  for (const sec of sectorAllocation) {
    if (sec.pct > SECTOR_THRESHOLD && sec.sector !== "Unknown") {
      concentrationWarnings.push({
        type: "sector",
        name: sec.sector,
        pct: sec.pct,
        threshold: SECTOR_THRESHOLD,
        severity: sec.pct > 50 ? "high" : "medium",
        message: `${sec.sector} sector is ${sec.pct.toFixed(1)}% of portfolio (threshold: ${SECTOR_THRESHOLD}%)`,
      });
    }
  }

  // Allocation insights
  if (positionCount < IDEAL_MIN_POSITIONS) {
    allocationInsights.push({
      type: "underdiversified",
      message: `Only ${positionCount} positions. Consider adding more for diversification (ideal: ${IDEAL_MIN_POSITIONS}+).`,
      severity: positionCount < 4 ? "critical" : "warning",
    });
  } else if (positionCount >= IDEAL_MIN_POSITIONS && concentrationWarnings.length === 0) {
    allocationInsights.push({
      type: "well_diversified",
      message: `${positionCount} positions across ${sectorCount} sectors with no concentration breaches.`,
      severity: "info",
    });
  }

  if (sectorCount < IDEAL_MIN_SECTORS && sectorCount > 0) {
    allocationInsights.push({
      type: "sector_missing",
      message: `Only ${sectorCount} sectors represented. Broader sector exposure reduces correlation risk.`,
      severity: "warning",
    });
  }

  for (const sec of sectorAllocation) {
    if (sec.pct > 40 && sec.sector !== "Unknown") {
      allocationInsights.push({
        type: "sector_heavy",
        message: `Heavy ${sec.sector} exposure (${sec.pct.toFixed(0)}%). Sector-specific risk is elevated.`,
        severity: sec.pct > 50 ? "critical" : "warning",
      });
    }
  }

  for (const pos of positionAllocation) {
    if (pos.pct > 25) {
      allocationInsights.push({
        type: "position_oversized",
        message: `${pos.ticker} at ${pos.pct.toFixed(1)}% is oversized. Consider trimming to reduce single-stock risk.`,
        severity: pos.pct > 35 ? "critical" : "warning",
      });
    }
  }

  // HHI (Herfindahl-Hirschman Index) for concentration
  const hhi = positionAllocation.reduce((sum, p) => sum + (p.pct / 100) ** 2, 0) * 10000;

  const diversificationScore = computeDiversificationScore(positionCount, sectorCount, hhi, concentrationWarnings.length);

  const diversificationRating = diversificationScore >= 80 ? "EXCELLENT" as const
    : diversificationScore >= 60 ? "GOOD" as const
    : diversificationScore >= 40 ? "FAIR" as const
    : "POOR" as const;

  const explanationParts: string[] = [];
  explanationParts.push(`${positionCount} positions across ${sectorCount} sectors`);
  if (hhi < 1500) explanationParts.push("Low concentration (HHI < 1500)");
  else if (hhi < 2500) explanationParts.push("Moderate concentration (HHI 1500–2500)");
  else explanationParts.push(`High concentration (HHI ${Math.round(hhi)})`);
  if (concentrationWarnings.length > 0) explanationParts.push(`${concentrationWarnings.length} concentration warning(s)`);

  return {
    diversification_score: diversificationScore,
    diversification_rating: diversificationRating,
    sector_count: sectorCount,
    position_count: positionCount,
    hhi_index: Math.round(hhi),
    sector_allocation: sectorAllocation,
    position_allocation: positionAllocation,
    concentration_warnings: concentrationWarnings,
    allocation_insights: allocationInsights,
    explanation: explanationParts.join(". ") + ".",
  };
}

function computeDiversificationScore(
  positionCount: number,
  sectorCount: number,
  hhi: number,
  warningCount: number
): number {
  let score = 50;

  // Position count (0-25)
  if (positionCount >= 12) score += 25;
  else if (positionCount >= 8) score += 20;
  else if (positionCount >= 5) score += 12;
  else score += positionCount * 2;

  // Sector breadth (0-25)
  if (sectorCount >= 6) score += 25;
  else if (sectorCount >= 4) score += 18;
  else if (sectorCount >= 3) score += 10;
  else score += sectorCount * 3;

  // HHI penalty (0 to -30)
  if (hhi > 3000) score -= 30;
  else if (hhi > 2500) score -= 20;
  else if (hhi > 1500) score -= 10;

  // Warning penalty
  score -= warningCount * 5;

  return Math.max(0, Math.min(100, Math.round(score)));
}
