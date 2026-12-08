import { fetchPortfolioSnapshot, buildHoldingInsights, analyzeAllocation, analyzeRisk } from "../portfolio-ai";
import { cached } from "../cache";
import { getProvider } from "../data-providers";
import type {
  SimulationResult, ScenarioDefinition, HoldingImpact,
  SectorImpactResult, StressScore, RecoveryEstimate, DiversificationEffectiveness,
} from "./types";
import { PRESET_SCENARIOS } from "./types";

export type { SimulationResult, ScenarioDefinition } from "./types";
export { PRESET_SCENARIOS } from "./types";

const SECTOR_SENSITIVITIES: Record<string, Record<string, number>> = {
  nifty_crash:          { Banking: 1.3, Finance: 1.2, IT: 0.8, FMCG: 0.6, Pharma: 0.5, Auto: 1.1, Metal: 1.4, Energy: 1.0, Infra: 1.2, Consumer: 0.9, Defence: 0.7, Industrial: 1.0 },
  inflation_rise:       { Banking: -0.5, Finance: -0.4, IT: -0.2, FMCG: -0.6, Pharma: -0.3, Auto: -0.7, Metal: 0.3, Energy: 0.4, Infra: -0.5, Consumer: -0.6, Defence: -0.1, Industrial: -0.3 },
  crude_spike:          { Banking: -0.2, Finance: -0.1, IT: 0.1, FMCG: -0.3, Pharma: -0.1, Auto: -0.8, Metal: 0.2, Energy: 0.7, Infra: -0.4, Consumer: -0.3, Defence: 0.0, Industrial: -0.2 },
  rupee_depreciation:   { Banking: -0.3, Finance: -0.2, IT: 0.8, FMCG: -0.2, Pharma: 0.5, Auto: -0.4, Metal: 0.1, Energy: -0.5, Infra: -0.3, Consumer: -0.2, Defence: 0.0, Industrial: -0.1 },
  banking_crash:        { Banking: 1.0, Finance: 0.7, IT: 0.1, FMCG: 0.05, Pharma: 0.05, Auto: 0.2, Metal: 0.1, Energy: 0.1, Infra: 0.3, Consumer: 0.1, Defence: 0.0, Industrial: 0.1 },
  it_rally:             { Banking: 0.05, Finance: 0.05, IT: 1.0, FMCG: 0.0, Pharma: 0.05, Auto: 0.05, Metal: 0.0, Energy: 0.0, Infra: 0.0, Consumer: 0.05, Defence: 0.1, Industrial: 0.1 },
  rate_hike:            { Banking: -0.4, Finance: -0.5, IT: -0.1, FMCG: -0.2, Pharma: -0.1, Auto: -0.5, Metal: -0.3, Energy: -0.2, Infra: -0.6, Consumer: -0.3, Defence: -0.1, Industrial: -0.3 },
  recession:            { Banking: -0.8, Finance: -0.7, IT: -0.5, FMCG: -0.2, Pharma: -0.1, Auto: -0.9, Metal: -1.0, Energy: -0.6, Infra: -0.8, Consumer: -0.5, Defence: -0.2, Industrial: -0.7 },
  "2008_crisis":        { Banking: 1.3, Finance: 1.2, IT: 0.9, FMCG: 0.5, Pharma: 0.4, Auto: 1.1, Metal: 1.5, Energy: 1.0, Infra: 1.3, Consumer: 0.8, Defence: 0.5, Industrial: 1.1 },
  covid_crash:          { Banking: 1.2, Finance: 1.0, IT: 0.7, FMCG: 0.4, Pharma: -0.2, Auto: 1.3, Metal: 1.1, Energy: 1.0, Infra: 1.0, Consumer: 0.9, Defence: 0.3, Industrial: 0.8 },
  rising_rates:         { Banking: -0.6, Finance: -0.7, IT: -0.2, FMCG: -0.3, Pharma: -0.1, Auto: -0.6, Metal: -0.4, Energy: -0.3, Infra: -0.8, Consumer: -0.4, Defence: -0.1, Industrial: -0.4 },
  geopolitical:         { Banking: -0.5, Finance: -0.4, IT: -0.3, FMCG: -0.2, Pharma: -0.1, Auto: -0.6, Metal: -0.3, Energy: -0.7, Infra: -0.5, Consumer: -0.3, Defence: 0.3, Industrial: -0.4 },
  prolonged_recession:  { Banking: -0.7, Finance: -0.6, IT: -0.4, FMCG: -0.15, Pharma: -0.1, Auto: -0.8, Metal: -0.9, Energy: -0.5, Infra: -0.7, Consumer: -0.4, Defence: -0.15, Industrial: -0.6 },
};

export async function runSimulation(
  scenarioId: string,
  paramOverrides?: Record<string, number>,
): Promise<SimulationResult> {
  const scenario = PRESET_SCENARIOS.find(s => s.id === scenarioId);
  if (!scenario) throw new Error(`Unknown scenario: ${scenarioId}`);

  const paramValues: Record<string, number> = {};
  for (const p of scenario.parameters) {
    paramValues[p.name] = paramOverrides?.[p.name] ?? p.default_value;
  }

  const [snapshot, { holdings, quotes }] = await Promise.all([
    fetchPortfolioSnapshot(),
    buildHoldingInsights(),
  ]);

  if (holdings.length === 0) {
    throw new Error("No active holdings found. Add holdings first, then run a portfolio stress simulation.");
  }

  const provider = getProvider();
  const fundamentalsMap = new Map<string, any>();
  await Promise.all(
    holdings.map(async h => {
      try {
        const f = await provider.getFundamentals(h.ticker);
        fundamentalsMap.set(h.ticker, f);
      } catch { /* skip */ }
    })
  );

  const fundamentalsCoverage = fundamentalsMap.size / holdings.length;
  const assumptions = [
    "Projected impact is a scenario estimate, not a backtest or price forecast.",
    "Sector sensitivities are model assumptions; beta is used where fundamentals are available.",
  ];
  if (fundamentalsCoverage < 1) {
    assumptions.push(`${holdings.length - fundamentalsMap.size} holding(s) lacked fundamentals and used neutral beta/sector defaults.`);
  }

  const allocationAnalysis = snapshot ? analyzeAllocation(snapshot) : null;
  const riskAnalysis = snapshot ? analyzeRisk(snapshot, holdings) : null;

  const sensitivities = SECTOR_SENSITIVITIES[scenarioId] ?? {};
  const magnitude = getMagnitude(scenario, paramValues);

  const holdingImpacts: HoldingImpact[] = [];
  let totalValue = 0;
  let totalImpact = 0;

  for (const h of holdings) {
    const fund = fundamentalsMap.get(h.ticker);
    const sector = fund?.sector ?? "Unknown";
    const mappedSector = mapToSectorKey(sector);
    const beta = fund?.beta ?? 1.0;
    const sectorSensitivity = sensitivities[mappedSector] ?? 0.5;

    let impactPct: number;
    if (scenario.category === "market") {
      impactPct = magnitude * beta;
    } else if (scenario.category === "sector") {
      impactPct = magnitude * sectorSensitivity;
    } else if (scenario.category === "macro") {
      impactPct = magnitude * sectorSensitivity * (beta * 0.5 + 0.5);
    } else {
      impactPct = magnitude * sectorSensitivity * beta;
    }

    const currentValue = h.current_value ?? 0;
    const impactAmount = currentValue * (impactPct / 100);
    const projectedValue = currentValue + impactAmount;

    holdingImpacts.push({
      ticker: h.ticker,
      current_value: currentValue,
      projected_value: Math.max(0, projectedValue),
      impact_pct: round2(impactPct),
      impact_amount: Math.round(impactAmount),
      beta_exposure: round2(beta),
      sector: mappedSector,
      sensitivity: Math.abs(impactPct) > 15 ? "high" : Math.abs(impactPct) > 5 ? "medium" : "low",
    });

    totalValue += currentValue;
    totalImpact += impactAmount;
  }

  const portfolioImpactPct = totalValue > 0 ? (totalImpact / totalValue) * 100 : 0;

  const sectorImpacts = buildSectorImpacts(holdingImpacts, totalValue);
  const stressScore = computeStressScore(portfolioImpactPct, holdingImpacts);
  const recovery = estimateRecovery(scenario, portfolioImpactPct, stressScore);
  const diversification = assessDiversificationEffectiveness(
    allocationAnalysis?.diversification_score ?? 50,
    holdingImpacts,
    portfolioImpactPct,
  );

  holdingImpacts.sort((a, b) => a.impact_pct - b.impact_pct);

  return {
    data_quality: "portfolio_based",
    assumptions,
    scenario,
    parameter_values: paramValues,
    portfolio_impact_pct: round2(portfolioImpactPct),
    portfolio_impact_amount: Math.round(totalImpact),
    expected_drawdown_pct: round2(Math.abs(Math.min(0, portfolioImpactPct))),
    holdings_impacts: holdingImpacts,
    sector_impacts: sectorImpacts,
    stress_score: stressScore,
    recovery,
    diversification,
    worst_affected: holdingImpacts.filter(h => h.sensitivity === "high").map(h => h.ticker).slice(0, 5),
    least_affected: [...holdingImpacts].reverse().filter(h => h.sensitivity === "low").map(h => h.ticker).slice(0, 5),
    generated_at: new Date().toISOString(),
  };
}

function getMagnitude(scenario: ScenarioDefinition, params: Record<string, number>): number {
  const p = scenario.parameters[0];
  if (!p) return 0;
  const val = params[p.name] ?? p.default_value;
  if (scenario.id === "inflation_rise") return -(val / 100) * 3;
  if (scenario.id === "rate_hike") return -(val / 100) * 4;
  if (scenario.id === "recession") return -(val / 10) * 25;
  return val;
}

function mapToSectorKey(sector: string): string {
  const s = sector.toLowerCase();
  if (s.includes("technology") || s.includes("software") || s.includes("it")) return "IT";
  if (s.includes("bank")) return "Banking";
  if (s.includes("financ") || s.includes("insurance")) return "Finance";
  if (s.includes("consumer") && s.includes("stapl")) return "FMCG";
  if (s.includes("pharma") || s.includes("health") || s.includes("drug")) return "Pharma";
  if (s.includes("auto") || s.includes("vehicle")) return "Auto";
  if (s.includes("metal") || s.includes("mining") || s.includes("steel")) return "Metal";
  if (s.includes("energy") || s.includes("oil") || s.includes("gas") || s.includes("power")) return "Energy";
  if (s.includes("infra") || s.includes("construct") || s.includes("cement") || s.includes("real")) return "Infra";
  if (s.includes("consumer") || s.includes("retail") || s.includes("food") || s.includes("hotel")) return "Consumer";
  if (s.includes("defen")) return "Defence";
  if (s.includes("industrial") || s.includes("electric") || s.includes("engineer")) return "Industrial";
  return "Consumer";
}

function buildSectorImpacts(holdings: HoldingImpact[], totalValue: number): SectorImpactResult[] {
  const map = new Map<string, { impacts: number[]; amounts: number[]; count: number; totalValue: number }>();
  for (const h of holdings) {
    if (!map.has(h.sector)) map.set(h.sector, { impacts: [], amounts: [], count: 0, totalValue: 0 });
    const e = map.get(h.sector)!;
    e.impacts.push(h.impact_pct);
    e.amounts.push(h.impact_amount);
    e.count++;
    e.totalValue += h.current_value;
  }

  const results: SectorImpactResult[] = [];
  for (const [sector, data] of map) {
    results.push({
      sector,
      weight_pct: round2(totalValue > 0 ? (data.totalValue / totalValue) * 100 : 0),
      impact_pct: round2(data.impacts.reduce((s, v) => s + v, 0) / data.impacts.length),
      impact_amount: Math.round(data.amounts.reduce((s, v) => s + v, 0)),
      holdings_affected: data.count,
    });
  }

  return results.sort((a, b) => a.impact_pct - b.impact_pct);
}

function computeStressScore(portfolioImpactPct: number, holdings: HoldingImpact[]): StressScore {
  const absImpact = Math.abs(portfolioImpactPct);
  const highSensitivityPct = holdings.filter(h => h.sensitivity === "high").length / Math.max(holdings.length, 1) * 100;
  const score = Math.min(100, Math.round(absImpact * 3 + highSensitivityPct * 0.5));

  const rating: StressScore["rating"] =
    score >= 75 ? "CRITICAL" : score >= 50 ? "VULNERABLE" : score >= 25 ? "MODERATE" : "RESILIENT";

  const explanation = rating === "RESILIENT"
    ? "Portfolio is well-positioned to handle this scenario"
    : rating === "MODERATE"
    ? "Portfolio would experience manageable stress"
    : rating === "VULNERABLE"
    ? "Portfolio has significant exposure to this scenario"
    : "Portfolio is highly vulnerable — consider hedging or rebalancing";

  return { score, rating, explanation };
}

function estimateRecovery(scenario: ScenarioDefinition, impactPct: number, stress: StressScore): RecoveryEstimate {
  const absImpact = Math.abs(impactPct);
  let baseDays = absImpact * 5;
  if (scenario.category === "event") baseDays *= 2;
  if (scenario.category === "sector") baseDays *= 0.7;

  const factors: string[] = [];
  if (absImpact < 5) { factors.push("Mild impact supports quick recovery"); baseDays *= 0.5; }
  if (absImpact > 20) { factors.push("Severe impact may extend recovery"); baseDays *= 1.5; }
  if (stress.rating === "RESILIENT") factors.push("Portfolio diversification aids recovery");

  return {
    scenario: scenario.name,
    estimated_days: Math.round(Math.max(7, baseDays)),
    confidence: stress.score < 50 ? 70 : 45,
    factors,
  };
}

function assessDiversificationEffectiveness(
  preScore: number,
  holdings: HoldingImpact[],
  portfolioImpactPct: number,
): DiversificationEffectiveness {
  const avgAbsImpact = holdings.length > 0
    ? holdings.reduce((s, h) => s + Math.abs(h.impact_pct), 0) / holdings.length
    : 0;
  const cushion = avgAbsImpact > 0 ? (avgAbsImpact - Math.abs(portfolioImpactPct)) / avgAbsImpact * 100 : 0;
  const postScore = Math.max(0, preScore - Math.abs(portfolioImpactPct));
  const effective = cushion > 10;

  return {
    pre_stress_score: preScore,
    post_stress_score: Math.round(postScore),
    cushion_pct: round2(Math.max(0, cushion)),
    effective,
    explanation: effective
      ? "Diversification provides meaningful cushion against this scenario"
      : "Portfolio lacks sufficient diversification to buffer this scenario",
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
