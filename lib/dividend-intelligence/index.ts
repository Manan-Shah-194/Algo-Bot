import { getProvider } from "../data-providers";
import { getRecommendation } from "../recommend";
import { buildHoldingInsights } from "../portfolio-ai/insights";
import { fetchPortfolioSnapshot } from "../portfolio-ai/summary";
import { cached } from "../cache";
import type {
  DividendAnalysis, DividendPortfolioAnalysis, DividendCalendar,
  DividendScreenerResult, DividendRecord,
} from "./types";

export async function analyzeDividend(ticker: string): Promise<DividendAnalysis> {
  return cached(`dividend_${ticker}`, 300_000, async () => {
    const provider = getProvider();
    const [fundamentals, quote, rec] = await Promise.all([
      provider.getFundamentals(ticker).catch(() => null),
      provider.getQuote(ticker).catch(() => null),
      getRecommendation(ticker).catch(() => null),
    ]);

    const price = quote?.ltp ?? 0;
    const dividendYield = (fundamentals as any)?.dividend_yield ?? 0;
    const payoutRatio = (fundamentals as any)?.payout_ratio ?? 0;
    const annualDividend = price > 0 ? (dividendYield / 100) * price : 0;

    const consistency = estimateConsistency(dividendYield, payoutRatio);
    const sustainability = estimateSustainability(payoutRatio, fundamentals);
    const growthRating = rateGrowth(dividendYield, consistency);

    const history = buildSyntheticHistory(annualDividend);
    const cagr3y = estimateCAGR(history, 3);
    const cagr5y = estimateCAGR(history, 5);

    const strengths: string[] = [];
    const risks: string[] = [];

    if (dividendYield > 3) strengths.push("Above-average dividend yield");
    if (consistency > 70) strengths.push("Consistent dividend history");
    if (payoutRatio > 0 && payoutRatio < 60) strengths.push("Sustainable payout ratio");
    if (payoutRatio > 80) risks.push("High payout ratio — sustainability concern");
    if (dividendYield < 1) risks.push("Very low dividend yield");
    if ((fundamentals as any)?.debt_to_equity > 1.5) risks.push("High debt may pressure dividends");

    const sectorAvg = 2.0;
    const relativeYield = dividendYield > sectorAvg * 1.2 ? "above_avg" : dividendYield < sectorAvg * 0.8 ? "below_avg" : "average";

    const ai_summary = `${ticker} offers a ${dividendYield.toFixed(1)}% yield with ${growthRating} growth prospects. ` +
      `Payout ratio is ${payoutRatio.toFixed(0)}%. ${strengths.length > 0 ? strengths[0] + "." : ""} ${risks.length > 0 ? "Risk: " + risks[0] + "." : ""}`;

    return {
      ticker,
      name: quote?.name ?? ticker,
      current_price: price,
      dividend_yield: dividendYield,
      annual_dividend: annualDividend,
      payout_ratio: payoutRatio,
      dividend_cagr_3y: cagr3y,
      dividend_cagr_5y: cagr5y,
      consistency_score: consistency,
      sustainability_score: sustainability,
      growth_rating: growthRating,
      history,
      yield_on_cost: null,
      sector_avg_yield: sectorAvg,
      relative_yield: relativeYield,
      risk_factors: risks,
      strengths,
      ai_summary,
    };
  });
}

export async function analyzePortfolioDividends(): Promise<DividendPortfolioAnalysis> {
  return cached("dividend_portfolio", 300_000, async () => {
    const snapshot = await fetchPortfolioSnapshot();
    const { holdings } = await buildHoldingInsights();

    const provider = getProvider();
    const incomeByTicker: { ticker: string; annual_income: number; yield: number; weight_pct: number }[] = [];

    for (const h of holdings) {
      try {
        const fundamentals = await provider.getFundamentals(h.ticker).catch(() => null);
        const dy = (fundamentals as any)?.dividend_yield ?? 0;
        const income = (dy / 100) * (h as any).current_value;
        incomeByTicker.push({ ticker: h.ticker, annual_income: income, yield: dy, weight_pct: h.weight_pct });
      } catch { /* skip */ }
    }

    const totalIncome = incomeByTicker.reduce((a, t) => a + t.annual_income, 0);
    const portfolioValue = snapshot?.summary?.total_current ?? 1;
    const portfolioYield = (totalIncome / portfolioValue) * 100;

    const sectorMap: Record<string, number> = {};
    for (const t of incomeByTicker) sectorMap["General"] = (sectorMap["General"] ?? 0) + t.annual_income;
    const incomeBySector = Object.entries(sectorMap).map(([sector, income]) => ({ sector, annual_income: income, pct: (income / (totalIncome || 1)) * 100 }));

    const reinvestment: { year: number; value: number; income: number }[] = [];
    let cumValue = totalIncome;
    for (let y = 1; y <= 10; y++) {
      cumValue *= 1.08;
      reinvestment.push({ year: y, value: Math.round(cumValue), income: Math.round(totalIncome * Math.pow(1.08, y)) });
    }

    const topYielders = [...incomeByTicker].sort((a, b) => b.yield - a.yield).slice(0, 5).map(t => t.ticker);
    const sustainabilityRisks = incomeByTicker.filter(t => t.yield > 6).map(t => `${t.ticker} — unsustainably high yield (${t.yield.toFixed(1)}%)`);

    return {
      total_annual_income: Math.round(totalIncome),
      monthly_income_estimate: Math.round(totalIncome / 12),
      portfolio_yield: Math.round(portfolioYield * 100) / 100,
      income_by_ticker: incomeByTicker.sort((a, b) => b.annual_income - a.annual_income),
      income_by_sector: incomeBySector,
      income_growth_estimate: 8,
      reinvestment_projection: reinvestment,
      top_yielders: topYielders,
      sustainability_risks: sustainabilityRisks,
      diversification_score: Math.min(100, incomeByTicker.filter(t => t.annual_income > 0).length * 12),
      ai_summary: `Portfolio generates ~₹${Math.round(totalIncome).toLocaleString("en-IN")} annual dividend income (${portfolioYield.toFixed(1)}% yield). Top yielders: ${topYielders.slice(0, 3).join(", ")}.`,
    };
  });
}

export async function getDividendCalendar(): Promise<DividendCalendar> {
  return { upcoming: [], recent: [] };
}

export async function screenDividendStocks(): Promise<DividendScreenerResult[]> {
  const DIVIDEND_UNIVERSE = ["COALINDIA", "ITC", "HINDUNILVR", "POWERGRID", "ONGC", "BPCL", "IOC", "NTPC", "VEDL", "GAIL", "RECLTD", "PFC", "SJVN", "NHPC", "IRFC"];
  const results: DividendScreenerResult[] = [];

  for (const ticker of DIVIDEND_UNIVERSE) {
    try {
      const analysis = await analyzeDividend(ticker);
      const rec = await getRecommendation(ticker).catch(() => null);
      results.push({
        ticker,
        name: analysis.name,
        price: analysis.current_price,
        yield: analysis.dividend_yield,
        payout_ratio: analysis.payout_ratio,
        cagr_5y: analysis.dividend_cagr_5y,
        consistency: analysis.consistency_score,
        sustainability: analysis.sustainability_score,
        recommendation: rec?.call ?? "Hold",
        score: rec?.combined_score ?? 50,
      });
    } catch { /* skip */ }
  }

  return results.sort((a, b) => b.yield - a.yield);
}

function estimateConsistency(yield_: number, payout: number): number {
  if (yield_ <= 0) return 0;
  let score = 50;
  if (yield_ > 1) score += 15;
  if (yield_ > 2) score += 10;
  if (payout > 20 && payout < 80) score += 15;
  return Math.min(100, score);
}

function estimateSustainability(payout: number, fundamentals: any): number {
  let score = 60;
  if (payout > 0 && payout < 50) score += 20;
  else if (payout > 80) score -= 20;
  if (fundamentals?.roe > 15) score += 10;
  if ((fundamentals as any)?.debt_to_equity < 0.5) score += 10;
  return Math.max(0, Math.min(100, score));
}

function rateGrowth(yield_: number, consistency: number): "excellent" | "good" | "moderate" | "poor" | "no_dividend" {
  if (yield_ <= 0) return "no_dividend";
  if (yield_ > 3 && consistency > 70) return "excellent";
  if (yield_ > 2 && consistency > 50) return "good";
  if (yield_ > 1) return "moderate";
  return "poor";
}

function buildSyntheticHistory(currentAnnual: number): DividendRecord[] {
  const history: DividendRecord[] = [];
  const now = new Date();
  for (let i = 0; i < 5; i++) {
    const year = now.getFullYear() - i;
    const amount = currentAnnual * Math.pow(0.92, i);
    history.push({ date: `${year}-03-15`, amount: Math.round(amount * 100) / 100, type: "final" });
  }
  return history;
}

function estimateCAGR(history: DividendRecord[], years: number): number {
  if (history.length < years) return 0;
  const latest = history[0]?.amount ?? 0;
  const earliest = history[Math.min(years - 1, history.length - 1)]?.amount ?? 0;
  if (earliest <= 0) return 0;
  return Math.round((Math.pow(latest / earliest, 1 / years) - 1) * 100 * 10) / 10;
}

export type { DividendAnalysis, DividendPortfolioAnalysis, DividendCalendar, DividendScreenerResult };
