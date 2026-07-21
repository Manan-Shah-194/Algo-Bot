// Economic Intelligence Dashboard — main entry point.
// Complements existing stock analysis with macro context.

import { fetchAllIndicators, buildCalendar } from "./macro-service";
import { fetchPortfolioSnapshot } from "../portfolio-ai/summary";
import type {
  EconomicDashboard,
  MacroTrend,
  SectorImpact,
  MacroSummary,
  PortfolioMacroExposure,
  EconomicIndicatorData,
} from "./types";

export type { EconomicDashboard, EconomicIndicatorData, MacroTrend, SectorImpact } from "./types";

const RATE_SENSITIVE = ["Banking", "NBFC", "Real Estate", "Auto", "Realty"];
const COMMODITY_SENSITIVE = ["Metal", "Energy", "Oil & Gas", "Mining", "Chemicals"];
const EXPORT_SENSITIVE = ["IT", "Pharma", "Auto", "Textile"];
const DEFENSIVE = ["FMCG", "Pharma", "Healthcare", "Utilities"];
const CYCLICAL = ["Auto", "Real Estate", "Metal", "Infrastructure", "Capital Goods", "Cement"];

export async function generateEconomicDashboard(): Promise<EconomicDashboard> {
  const [indicators, snapshot] = await Promise.all([
    fetchAllIndicators(),
    fetchPortfolioSnapshot().catch(() => null),
  ]);

  const trends = analyzeTrends(indicators);
  const sectorImpacts = analyzeSectorImpacts(indicators);
  const summary = generateSummary(indicators, trends);
  const calendar = buildCalendar();

  let portfolioExposure: PortfolioMacroExposure | null = null;
  if (snapshot?.allocation) {
    portfolioExposure = analyzePortfolioExposure(
      snapshot.allocation.sector_allocation
    );
  }

  return {
    indicators,
    trends,
    sector_impacts: sectorImpacts,
    calendar,
    summary,
    portfolio_exposure: portfolioExposure,
    generated_at: new Date().toISOString(),
  };
}

function analyzeTrends(indicators: EconomicIndicatorData[]): MacroTrend[] {
  const trends: MacroTrend[] = [];
  const find = (name: string) => indicators.find(i => i.name === name);

  const crude = find("Crude Oil (WTI)");
  if (crude) {
    if (crude.trend === "rising") {
      trends.push({
        indicator: "Crude Oil",
        direction: "bearish",
        impact: `Crude rising (${crude.change_pct?.toFixed(1)}%) increases input costs for India`,
        affected_sectors: ["Auto", "FMCG", "Airlines", "Paints", "Chemicals"],
      });
    } else if (crude.trend === "falling") {
      trends.push({
        indicator: "Crude Oil",
        direction: "bullish",
        impact: `Crude falling (${crude.change_pct?.toFixed(1)}%) reduces import bill for India`,
        affected_sectors: ["Auto", "FMCG", "Airlines", "Paints"],
      });
    }
  }

  const usdInr = find("USD/INR");
  if (usdInr) {
    if (usdInr.trend === "rising") {
      trends.push({
        indicator: "USD/INR",
        direction: "bearish",
        impact: `Rupee weakening against dollar (${usdInr.change_pct?.toFixed(1)}%)`,
        affected_sectors: ["IT (benefits)", "Pharma (benefits)", "Oil & Gas (hurts)", "Auto (mixed)"],
      });
    } else if (usdInr.trend === "falling") {
      trends.push({
        indicator: "USD/INR",
        direction: "bullish",
        impact: `Rupee strengthening (${usdInr.change_pct?.toFixed(1)}%) — reduces import costs`,
        affected_sectors: ["Oil & Gas (benefits)", "Capital Goods (benefits)", "IT (hurts)"],
      });
    }
  }

  const vix = find("VIX");
  if (vix) {
    if (vix.value > 25) {
      trends.push({
        indicator: "VIX",
        direction: "bearish",
        impact: `High global volatility (VIX: ${vix.value.toFixed(1)}) — risk-off environment`,
        affected_sectors: ["All sectors", "FII-heavy sectors"],
      });
    } else if (vix.value < 15) {
      trends.push({
        indicator: "VIX",
        direction: "bullish",
        impact: `Low volatility (VIX: ${vix.value.toFixed(1)}) — risk-on environment`,
        affected_sectors: ["Small/Mid Cap", "Growth stocks"],
      });
    }
  }

  const gold = find("Gold");
  if (gold && gold.trend === "rising") {
    trends.push({
      indicator: "Gold",
      direction: "neutral",
      impact: `Gold rising (${gold.change_pct?.toFixed(1)}%) — safe-haven demand increasing`,
      affected_sectors: ["Jewellery", "Gold Finance"],
    });
  }

  const usYield = find("US 10Y Yield");
  if (usYield) {
    if (usYield.value > 4.5) {
      trends.push({
        indicator: "US 10Y Yield",
        direction: "bearish",
        impact: `High US yields (${usYield.value.toFixed(2)}%) attract FII outflows from emerging markets`,
        affected_sectors: ["Banking", "IT", "All FII-heavy sectors"],
      });
    }
  }

  return trends;
}

function analyzeSectorImpacts(indicators: EconomicIndicatorData[]): SectorImpact[] {
  const impacts: SectorImpact[] = [];
  const find = (name: string) => indicators.find(i => i.name === name);

  const crude = find("Crude Oil (WTI)");
  const usdInr = find("USD/INR");
  const vix = find("VIX");

  const sectorAnalysis: { sector: string; factors: { driver: string; positive: boolean }[] }[] = [
    {
      sector: "IT",
      factors: [
        ...(usdInr?.trend === "rising" ? [{ driver: "Weak rupee benefits export revenue", positive: true }] : []),
        ...(usdInr?.trend === "falling" ? [{ driver: "Strong rupee hurts export margins", positive: false }] : []),
      ],
    },
    {
      sector: "Banking",
      factors: [
        ...(vix && vix.value > 20 ? [{ driver: "High volatility creates NPA concerns", positive: false }] : []),
      ],
    },
    {
      sector: "Auto",
      factors: [
        ...(crude?.trend === "rising" ? [{ driver: "Rising crude increases input costs", positive: false }] : []),
        ...(crude?.trend === "falling" ? [{ driver: "Falling crude reduces input costs", positive: true }] : []),
      ],
    },
    {
      sector: "Pharma",
      factors: [
        ...(usdInr?.trend === "rising" ? [{ driver: "Weak rupee benefits export pharma", positive: true }] : []),
      ],
    },
    {
      sector: "FMCG",
      factors: [
        ...(crude?.trend === "falling" ? [{ driver: "Lower crude reduces packaging/transport costs", positive: true }] : []),
      ],
    },
    {
      sector: "Metal",
      factors: [
        ...(crude?.trend === "rising" ? [{ driver: "Rising energy costs pressure margins", positive: false }] : []),
      ],
    },
  ];

  for (const sa of sectorAnalysis) {
    if (sa.factors.length === 0) continue;
    const positiveCount = sa.factors.filter(f => f.positive).length;
    const negativeCount = sa.factors.filter(f => !f.positive).length;
    const impact: "positive" | "negative" | "neutral" =
      positiveCount > negativeCount ? "positive" : negativeCount > positiveCount ? "negative" : "neutral";

    impacts.push({
      sector: sa.sector,
      impact,
      reasoning: sa.factors.map(f => f.driver).join("; "),
      macro_drivers: sa.factors.map(f => f.driver),
    });
  }

  return impacts;
}

function generateSummary(indicators: EconomicIndicatorData[], trends: MacroTrend[]): MacroSummary {
  const bullish = trends.filter(t => t.direction === "bullish").length;
  const bearish = trends.filter(t => t.direction === "bearish").length;

  const outlook: "bullish" | "bearish" | "mixed" | "neutral" =
    bullish > bearish + 1 ? "bullish"
    : bearish > bullish + 1 ? "bearish"
    : bullish === 0 && bearish === 0 ? "neutral"
    : "mixed";

  const confidence = Math.min(90, 50 + Math.abs(bullish - bearish) * 10);

  const themes: string[] = [];
  const risks: string[] = [];
  const opportunities: string[] = [];

  const find = (name: string) => indicators.find(i => i.name === name);
  const vix = find("VIX");
  const crude = find("Crude Oil (WTI)");
  const usdInr = find("USD/INR");

  if (vix && vix.value > 20) {
    themes.push("Elevated global volatility");
    risks.push("Risk-off flows may pressure emerging markets");
  }
  if (crude?.trend === "rising") {
    themes.push("Rising crude oil");
    risks.push("Imported inflation pressure on India's current account");
  }
  if (usdInr?.trend === "rising") {
    themes.push("Rupee depreciation");
    opportunities.push("IT and pharma exporters benefit from weak rupee");
  }
  if (crude?.trend === "falling") {
    opportunities.push("Falling crude reduces India's import bill");
  }

  if (themes.length === 0) themes.push("Macro environment is relatively stable");

  return { overall_outlook: outlook, confidence, key_themes: themes, risks, opportunities };
}

function analyzePortfolioExposure(
  sectorAllocation: { sector: string; pct: number }[]
): PortfolioMacroExposure {
  let rateSensitive = 0;
  let commoditySensitive = 0;
  let exportSensitive = 0;
  let defensive = 0;
  let cyclical = 0;

  for (const sa of sectorAllocation) {
    const sector = sa.sector;
    if (RATE_SENSITIVE.some(s => sector.toLowerCase().includes(s.toLowerCase()))) rateSensitive += sa.pct;
    if (COMMODITY_SENSITIVE.some(s => sector.toLowerCase().includes(s.toLowerCase()))) commoditySensitive += sa.pct;
    if (EXPORT_SENSITIVE.some(s => sector.toLowerCase().includes(s.toLowerCase()))) exportSensitive += sa.pct;
    if (DEFENSIVE.some(s => sector.toLowerCase().includes(s.toLowerCase()))) defensive += sa.pct;
    if (CYCLICAL.some(s => sector.toLowerCase().includes(s.toLowerCase()))) cyclical += sa.pct;
  }

  const riskFactors: string[] = [];
  if (rateSensitive > 40) riskFactors.push("Heavy rate-sensitive exposure — vulnerable to RBI rate hikes");
  if (commoditySensitive > 30) riskFactors.push("Significant commodity exposure — vulnerable to crude/metal volatility");
  if (exportSensitive > 40) riskFactors.push("High export exposure — USD/INR movements directly impact returns");
  if (cyclical > 50) riskFactors.push("Portfolio tilted cyclical — vulnerable in economic slowdowns");
  if (defensive < 15) riskFactors.push("Low defensive exposure — limited downside protection");

  return {
    rate_sensitive_pct: Math.round(rateSensitive * 10) / 10,
    commodity_sensitive_pct: Math.round(commoditySensitive * 10) / 10,
    export_sensitive_pct: Math.round(exportSensitive * 10) / 10,
    defensive_pct: Math.round(defensive * 10) / 10,
    cyclical_pct: Math.round(cyclical * 10) / 10,
    risk_factors: riskFactors,
  };
}
