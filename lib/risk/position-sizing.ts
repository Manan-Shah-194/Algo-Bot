import { getProvider } from "@/lib/data-providers";
import { getAllPositions } from "@/lib/transactions";

export interface PositionSizingResult {
  ticker: string;
  accountValue: number;
  riskPerTradePct: number;
  riskBudget: number;
  entryPrice: number;
  stopLoss: number;
  perShareRisk: number;
  recommendedQuantity: number;
  positionValue: number;
  allocationPct: number;
  maxLoss: number;
  dataQuality: "user_inputs" | "assumption_based";
  assumptions: string[];
  kellySize: number;
  halfKellySize: number;
  volatilityBasedSize: number;
  riskParitySize: number;
  recommended: number;
}

const MAX_SIZE = 0.05;
const MIN_SIZE = 0.01;

function clamp(size: number): number {
  return Math.max(0, Math.min(size, MAX_SIZE));
}

export function kellyCriterion(
  winRate: number,
  avgWin: number,
  avgLoss: number
): number {
  if (avgWin <= 0 || avgLoss <= 0) return 0;
  const kelly = (winRate * avgWin - (1 - winRate) * avgLoss) / avgWin;
  return Math.max(0, kelly);
}

export function halfKelly(winRate: number, avgWin: number, avgLoss: number): number {
  return kellyCriterion(winRate, avgWin, avgLoss) * 0.5;
}

function estimateVolatility(quote: { week52_high: number; week52_low: number; ltp: number }): number {
  if (quote.week52_high <= 0) return 0.3;
  const range = (quote.week52_high - quote.week52_low) / quote.ltp;
  return Math.max(0.1, range / 3.46);
}

export async function calculatePositionSize(
  ticker: string,
  winRate = 0.55,
  avgWin = 0.08,
  avgLoss = 0.04,
  config: {
    accountValue?: number;
    riskPerTradePct?: number;
    entryPrice?: number;
    stopLoss?: number;
  } = {},
): Promise<PositionSizingResult> {
  const kellyRaw = kellyCriterion(winRate, avgWin, avgLoss);
  const halfKellyRaw = kellyRaw * 0.5;

  const provider = getProvider();
  let volBasedSize = 0.02;
  let quotePrice = 0;
  const assumptions: string[] = [];

  try {
    const quote = await provider.getQuote(ticker);
    quotePrice = Number(quote.ltp) || 0;
    const vol = estimateVolatility(quote);
    volBasedSize = clamp(0.02 / vol);
  } catch {
    assumptions.push("Live quote unavailable; volatility sizing uses a neutral fallback.");
  }

  const positions = await getAllPositions();
  const active = positions.filter((p) => p.quantity > 0);
  const riskParitySize = active.length > 0 ? 1 / active.length : MAX_SIZE;

  const hasTradeInputs =
    Number(config.accountValue) > 0 &&
    Number(config.riskPerTradePct) > 0 &&
    Number(config.entryPrice) > 0 &&
    Number(config.stopLoss) > 0 &&
    Number(config.entryPrice) > Number(config.stopLoss);
  const accountValue = Number(config.accountValue) > 0 ? Number(config.accountValue) : 0;
  const riskPerTradePct = Number(config.riskPerTradePct) > 0 ? Number(config.riskPerTradePct) : 1;
  const entryPrice = Number(config.entryPrice) > 0 ? Number(config.entryPrice) : quotePrice;
  const stopLoss = Number(config.stopLoss) > 0 ? Number(config.stopLoss) : entryPrice > 0 ? entryPrice * 0.95 : 0;
  const perShareRisk = entryPrice > 0 && stopLoss > 0 ? Math.max(0, entryPrice - stopLoss) : 0;
  const riskBudget = accountValue > 0 ? accountValue * riskPerTradePct / 100 : 0;
  const riskBasedQuantity = hasTradeInputs && perShareRisk > 0 ? Math.floor(riskBudget / perShareRisk) : 0;
  const maxAllocationQuantity = hasTradeInputs && entryPrice > 0 ? Math.floor((accountValue * MAX_SIZE) / entryPrice) : 0;
  const recommendedQuantity = hasTradeInputs ? Math.min(riskBasedQuantity, maxAllocationQuantity) : 0;
  const positionValue = recommendedQuantity * entryPrice;
  const allocationPct = accountValue > 0 ? positionValue / accountValue : 0;
  const maxLoss = recommendedQuantity * perShareRisk;
  if (!hasTradeInputs) {
    assumptions.push("Enter account value, risk %, entry and stop-loss for an actionable quantity.");
    if (!config.entryPrice && quotePrice > 0) assumptions.push("Entry defaults to the latest available quote.");
  }
  const recommended = hasTradeInputs
    ? Math.min(MAX_SIZE, allocationPct)
    : clamp(halfKellyRaw);

  return {
    ticker: ticker.toUpperCase(),
    accountValue,
    riskPerTradePct,
    riskBudget,
    entryPrice,
    stopLoss,
    perShareRisk,
    recommendedQuantity,
    positionValue,
    allocationPct,
    maxLoss,
    dataQuality: hasTradeInputs ? "user_inputs" : "assumption_based",
    assumptions,
    kellySize: clamp(kellyRaw),
    halfKellySize: clamp(halfKellyRaw),
    volatilityBasedSize: clamp(volBasedSize),
    riskParitySize: clamp(riskParitySize),
    recommended,
  };
}
