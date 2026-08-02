import { getProvider } from "@/lib/data-providers";
import { getAllPositions } from "@/lib/transactions";

export interface PositionSizingResult {
  ticker: string;
  kellySize: number;
  halfKellySize: number;
  volatilityBasedSize: number;
  riskParitySize: number;
  recommended: number;
}

const MAX_SIZE = 0.05;
const MIN_SIZE = 0.01;

function clamp(size: number): number {
  return Math.max(MIN_SIZE, Math.min(size, MAX_SIZE));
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
  avgLoss = 0.04
): Promise<PositionSizingResult> {
  const kellyRaw = kellyCriterion(winRate, avgWin, avgLoss);
  const halfKellyRaw = kellyRaw * 0.5;

  const provider = getProvider();
  let volBasedSize = 0.02;

  try {
    const quote = await provider.getQuote(ticker);
    const vol = estimateVolatility(quote);
    volBasedSize = clamp(0.02 / vol);
  } catch {}

  const positions = await getAllPositions();
  const active = positions.filter((p) => p.quantity > 0);
  const riskParitySize = active.length > 0 ? 1 / active.length : MAX_SIZE;

  const recommended = clamp(halfKellyRaw);

  return {
    ticker: ticker.toUpperCase(),
    kellySize: clamp(kellyRaw),
    halfKellySize: clamp(halfKellyRaw),
    volatilityBasedSize: clamp(volBasedSize),
    riskParitySize: clamp(riskParitySize),
    recommended,
  };
}
