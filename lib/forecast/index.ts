// Portfolio Forecast Engine — main entry point.
// Uses historical returns, volatility, correlation, allocation, and risk metrics.
// Completely independent from recommendation logic. Does NOT predict stock prices.

import { fetchPortfolioSnapshot } from "../portfolio-ai/summary";
import { runMonteCarlo, generateProjections, generateConfidenceIntervals } from "./monte-carlo";
import type { PortfolioForecast, ForecastScenario } from "./types";

export type { PortfolioForecast, ForecastScenario, MonteCarloResult, PerformanceProjection, ConfidenceInterval } from "./types";

export async function generateForecast(
  horizonMonths = 12,
  simulations = 5000
): Promise<PortfolioForecast> {
  const snapshot = await fetchPortfolioSnapshot();

  const currentValue = snapshot.summary?.total_current ?? 0;
  if (currentValue === 0) {
    return emptyForecast();
  }

  // Extract metrics from existing engines
  const portfolioReturnPct = snapshot.risk?.portfolio_return_pct ?? 12;
  const volatilityPct = snapshot.risk?.annualized_volatility ?? 20;
  const maxDrawdown = snapshot.risk?.max_drawdown ?? 10;
  const sharpe = snapshot.risk?.sharpe_ratio ?? null;
  const beta = snapshot.risk?.portfolio_beta ?? null;
  const niftyReturn = snapshot.risk?.nifty_return_pct ?? 12;

  // Use historical return if available, otherwise estimate
  const annualReturn = portfolioReturnPct !== 0 ? portfolioReturnPct : 12;
  const annualVol = volatilityPct !== 0 ? volatilityPct : 20;

  // Scenarios
  const scenarios = buildScenarios(currentValue, annualReturn, annualVol, horizonMonths);

  // Monte Carlo
  const monteCarlo = runMonteCarlo(
    currentValue, annualReturn, annualVol, horizonMonths, simulations, niftyReturn
  );

  // Projections (month-by-month)
  const projections = generateProjections(currentValue, annualReturn, annualVol, horizonMonths);

  // Confidence intervals
  const confidenceIntervals = generateConfidenceIntervals(currentValue, annualReturn, annualVol);

  // VaR and CVaR (from Monte Carlo)
  const sortedReturns = monteCarlo.distribution
    .flatMap(b => Array(b.count).fill((b.bucket_min + b.bucket_max) / 2 / currentValue - 1));
  sortedReturns.sort((a, b) => (a as number) - (b as number));
  const var95Idx = Math.floor(sortedReturns.length * 0.05);
  const var95 = -(sortedReturns[var95Idx] as number) * currentValue;
  const cvar95 = -(sortedReturns.slice(0, var95Idx).reduce((s, v) => s + (v as number), 0) / Math.max(var95Idx, 1)) * currentValue;

  // Max drawdown estimation from volatility
  const maxDrawdownEstimate = Math.min(
    maxDrawdown > 0 ? maxDrawdown : annualVol * 1.5,
    annualVol * 2
  );

  const explanation = buildExplanation(annualReturn, annualVol, maxDrawdownEstimate, monteCarlo.probability_of_loss, horizonMonths);

  return {
    current_value: Math.round(currentValue),
    expected_annual_return_pct: round2(annualReturn),
    expected_volatility_pct: round2(annualVol),
    max_drawdown_estimate_pct: round2(maxDrawdownEstimate),
    scenarios,
    monte_carlo: monteCarlo,
    confidence_intervals: confidenceIntervals,
    projections,
    risk_metrics: {
      sharpe_ratio: sharpe,
      beta,
      var_95: Math.round(var95),
      cvar_95: Math.round(cvar95),
    },
    explanation,
    generated_at: new Date().toISOString(),
  };
}

function buildScenarios(
  currentValue: number,
  annualReturn: number,
  annualVol: number,
  months: number
): ForecastScenario[] {
  const t = months / 12;
  return [
    {
      label: "Best Case",
      annual_return_pct: round2(annualReturn + 1.5 * annualVol),
      projected_value: Math.round(currentValue * Math.pow(1 + (annualReturn + 1.5 * annualVol) / 100, t)),
      probability_pct: 10,
    },
    {
      label: "Optimistic",
      annual_return_pct: round2(annualReturn + 0.5 * annualVol),
      projected_value: Math.round(currentValue * Math.pow(1 + (annualReturn + 0.5 * annualVol) / 100, t)),
      probability_pct: 25,
    },
    {
      label: "Base Case",
      annual_return_pct: round2(annualReturn),
      projected_value: Math.round(currentValue * Math.pow(1 + annualReturn / 100, t)),
      probability_pct: 40,
    },
    {
      label: "Pessimistic",
      annual_return_pct: round2(annualReturn - 0.5 * annualVol),
      projected_value: Math.round(currentValue * Math.pow(1 + (annualReturn - 0.5 * annualVol) / 100, t)),
      probability_pct: 20,
    },
    {
      label: "Worst Case",
      annual_return_pct: round2(annualReturn - 2 * annualVol),
      projected_value: Math.round(currentValue * Math.pow(1 + (annualReturn - 2 * annualVol) / 100, t)),
      probability_pct: 5,
    },
  ];
}

function buildExplanation(
  annualReturn: number,
  annualVol: number,
  maxDD: number,
  probLoss: number,
  months: number
): string[] {
  const lines: string[] = [];
  lines.push(`Based on portfolio historical return of ${annualReturn.toFixed(1)}% p.a. and volatility of ${annualVol.toFixed(1)}%.`);
  lines.push(`Over ${months} months, the estimated max drawdown is ${maxDD.toFixed(1)}%.`);
  lines.push(`Probability of ending below current value: ${probLoss}%.`);

  if (annualVol > 30) {
    lines.push("Portfolio volatility is high — consider diversifying to reduce concentration risk.");
  }
  if (probLoss > 40) {
    lines.push("Significant probability of loss — review high-risk positions.");
  }
  return lines;
}

function emptyForecast(): PortfolioForecast {
  return {
    current_value: 0,
    expected_annual_return_pct: 0,
    expected_volatility_pct: 0,
    max_drawdown_estimate_pct: 0,
    scenarios: [],
    monte_carlo: {
      simulations: 0, horizon_months: 0,
      percentiles: { p5: 0, p10: 0, p25: 0, p50: 0, p75: 0, p90: 0, p95: 0 },
      expected_value: 0, probability_of_loss: 0, probability_of_beating_nifty: 0, distribution: [],
    },
    confidence_intervals: [],
    projections: [],
    risk_metrics: { sharpe_ratio: null, beta: null, var_95: 0, cvar_95: 0 },
    explanation: ["No holdings found. Add stocks to your portfolio to see forecasts."],
    generated_at: new Date().toISOString(),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
