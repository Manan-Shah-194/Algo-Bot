import { getProvider } from "../data-providers";
import { buildHoldingInsights } from "../portfolio-ai";
import { cached } from "../cache";
import type {
  CorrelationReport, CorrelationMatrix, CorrelationPair,
  SectorCorrelation, DiversificationInsight, RollingCorrelation,
} from "./types";

export type { CorrelationReport, CorrelationPair, CorrelationMatrix, DiversificationInsight } from "./types";

const CORRELATION_TTL = 60 * 60 * 1000;

export async function generateCorrelationReport(): Promise<CorrelationReport> {
  return cached("correlation_report", CORRELATION_TTL, async () => {
    const { holdings } = await buildHoldingInsights();
    const tickers = holdings.map(h => h.ticker);
    if (tickers.length < 2) throw new Error("Need at least 2 holdings for correlation analysis");

    const provider = getProvider();
    const priceMap = new Map<string, number[]>();
    const sectorMap = new Map<string, string>();

    await Promise.all(tickers.map(async (ticker) => {
      try {
        const history = await provider.getHistory(ticker);
        if (history.length >= 20) priceMap.set(ticker, history);
        const fund = await provider.getFundamentals(ticker).catch(() => null);
        sectorMap.set(ticker, fund?.sector ?? "Unknown");
      } catch { /* skip */ }
    }));

    const validTickers = tickers.filter(t => priceMap.has(t));
    if (validTickers.length < 2) throw new Error("Insufficient price data for correlation");

    const returnsMap = new Map<string, number[]>();
    for (const [ticker, prices] of priceMap) {
      const returns = dailyReturns(prices);
      returnsMap.set(ticker, returns);
    }

    const matrix = buildMatrix(validTickers, returnsMap);
    const pairs = extractPairs(validTickers, matrix.matrix);
    const topCorrelated = pairs.filter(p => p.correlation > 0).sort((a, b) => b.correlation - a.correlation).slice(0, 10);
    const leastCorrelated = pairs.sort((a, b) => a.correlation - b.correlation).slice(0, 10);
    const sectorCorrelations = buildSectorCorrelations(validTickers, returnsMap, sectorMap);
    const diversification = assessDiversification(pairs, validTickers.length);
    const rolling = buildRollingCorrelations(validTickers, priceMap);
    const riskClusters = findClusters(validTickers, matrix.matrix);

    return {
      matrix,
      top_correlated: topCorrelated,
      least_correlated: leastCorrelated,
      sector_correlations: sectorCorrelations,
      diversification,
      rolling,
      risk_clusters: riskClusters,
      generated_at: new Date().toISOString(),
    };
  });
}

function dailyReturns(prices: number[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1]!;
    if (prev !== 0) returns.push((prices[i]! - prev) / prev);
    else returns.push(0);
  }
  return returns;
}

function pearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 10) return 0;

  let sumA = 0, sumB = 0, sumAB = 0, sumA2 = 0, sumB2 = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i]!;
    sumB += b[i]!;
    sumAB += a[i]! * b[i]!;
    sumA2 += a[i]! * a[i]!;
    sumB2 += b[i]! * b[i]!;
  }

  const denom = Math.sqrt((n * sumA2 - sumA * sumA) * (n * sumB2 - sumB * sumB));
  if (denom === 0) return 0;
  return (n * sumAB - sumA * sumB) / denom;
}

function correlationStrength(c: number): CorrelationPair["strength"] {
  if (c >= 0.7) return "strong_positive";
  if (c >= 0.3) return "moderate_positive";
  if (c > -0.3) return "weak";
  if (c > -0.7) return "moderate_negative";
  return "strong_negative";
}

function buildMatrix(tickers: string[], returnsMap: Map<string, number[]>): CorrelationMatrix {
  const n = tickers.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    matrix[i]![i] = 1;
    for (let j = i + 1; j < n; j++) {
      const a = returnsMap.get(tickers[i]!)!;
      const b = returnsMap.get(tickers[j]!)!;
      const corr = Math.round(pearsonCorrelation(a, b) * 1000) / 1000;
      matrix[i]![j] = corr;
      matrix[j]![i] = corr;
    }
  }

  return { tickers, matrix, period_days: 90 };
}

function extractPairs(tickers: string[], matrix: number[][]): CorrelationPair[] {
  const pairs: CorrelationPair[] = [];
  for (let i = 0; i < tickers.length; i++) {
    for (let j = i + 1; j < tickers.length; j++) {
      const corr = matrix[i]![j]!;
      pairs.push({
        ticker_a: tickers[i]!,
        ticker_b: tickers[j]!,
        correlation: corr,
        strength: correlationStrength(corr),
        period_days: 90,
      });
    }
  }
  return pairs;
}

function buildSectorCorrelations(
  tickers: string[],
  returnsMap: Map<string, number[]>,
  sectorMap: Map<string, string>,
): SectorCorrelation[] {
  const sectorReturns = new Map<string, number[][]>();

  for (const t of tickers) {
    const sector = sectorMap.get(t) ?? "Unknown";
    if (!sectorReturns.has(sector)) sectorReturns.set(sector, []);
    const r = returnsMap.get(t);
    if (r) sectorReturns.get(sector)!.push(r);
  }

  const sectors = [...sectorReturns.keys()];
  const sectorAvg = new Map<string, number[]>();
  for (const [sector, allReturns] of sectorReturns) {
    if (allReturns.length === 0) continue;
    const minLen = Math.min(...allReturns.map(r => r.length));
    const avg: number[] = [];
    for (let i = 0; i < minLen; i++) {
      avg.push(allReturns.reduce((s, r) => s + (r[i] ?? 0), 0) / allReturns.length);
    }
    sectorAvg.set(sector, avg);
  }

  const results: SectorCorrelation[] = [];
  const sectorKeys = [...sectorAvg.keys()];
  for (let i = 0; i < sectorKeys.length; i++) {
    for (let j = i + 1; j < sectorKeys.length; j++) {
      const a = sectorAvg.get(sectorKeys[i]!)!;
      const b = sectorAvg.get(sectorKeys[j]!)!;
      const corr = Math.round(pearsonCorrelation(a, b) * 1000) / 1000;
      results.push({
        sector_a: sectorKeys[i]!,
        sector_b: sectorKeys[j]!,
        correlation: corr,
        strength: correlationStrength(corr),
      });
    }
  }

  return results.sort((a, b) => b.correlation - a.correlation);
}

function assessDiversification(pairs: CorrelationPair[], tickerCount: number): DiversificationInsight {
  const avgCorr = pairs.length > 0
    ? pairs.reduce((s, p) => s + p.correlation, 0) / pairs.length
    : 0;

  const highlyCorrelated = pairs.filter(p => p.correlation > 0.7);
  const lowCorrelation = pairs.filter(p => Math.abs(p.correlation) < 0.3);

  const highPct = pairs.length > 0 ? highlyCorrelated.length / pairs.length : 0;
  let score = 100 - Math.round(avgCorr * 50) - Math.round(highPct * 30);
  if (tickerCount < 5) score -= 15;
  score = Math.max(0, Math.min(100, score));

  const rating: DiversificationInsight["rating"] =
    score >= 75 ? "EXCELLENT" : score >= 55 ? "GOOD" : score >= 35 ? "FAIR" : "POOR";

  const explanation = highlyCorrelated.length > 3
    ? `${highlyCorrelated.length} pairs are highly correlated (>0.7) — consider diversifying`
    : avgCorr > 0.5
    ? "Portfolio holdings tend to move together — limited diversification benefit"
    : "Portfolio shows good diversification across holdings";

  return {
    score,
    rating,
    avg_correlation: Math.round(avgCorr * 1000) / 1000,
    highly_correlated_pairs: highlyCorrelated.slice(0, 5),
    low_correlation_opportunities: lowCorrelation.sort((a, b) => a.correlation - b.correlation).slice(0, 5),
    explanation,
  };
}

function buildRollingCorrelations(tickers: string[], priceMap: Map<string, number[]>): RollingCorrelation[] {
  if (tickers.length < 2) return [];
  const results: RollingCorrelation[] = [];
  const pairs = tickers.length <= 5
    ? allPairs(tickers)
    : allPairs(tickers).slice(0, 10);

  for (const [a, b] of pairs) {
    const pricesA = priceMap.get(a);
    const pricesB = priceMap.get(b);
    if (!pricesA || !pricesB) continue;

    const windows: { period: string; correlation: number }[] = [];
    for (const { label, days } of [{ label: "30d", days: 30 }, { label: "60d", days: 60 }, { label: "90d", days: 90 }]) {
      const sliceA = pricesA.slice(-days);
      const sliceB = pricesB.slice(-days);
      const retA = dailyReturns(sliceA);
      const retB = dailyReturns(sliceB);
      const corr = Math.round(pearsonCorrelation(retA, retB) * 1000) / 1000;
      windows.push({ period: label, correlation: corr });
    }

    const trend: RollingCorrelation["trend"] =
      windows.length >= 2 && windows[0]!.correlation - windows[windows.length - 1]!.correlation > 0.1
        ? "increasing"
        : windows.length >= 2 && windows[0]!.correlation - windows[windows.length - 1]!.correlation < -0.1
        ? "decreasing"
        : "stable";

    results.push({ ticker_a: a, ticker_b: b, windows, trend });
  }

  return results;
}

function findClusters(tickers: string[], matrix: number[][]): string[][] {
  const threshold = 0.6;
  const visited = new Set<number>();
  const clusters: string[][] = [];

  for (let i = 0; i < tickers.length; i++) {
    if (visited.has(i)) continue;
    const cluster = [i];
    visited.add(i);

    for (let j = i + 1; j < tickers.length; j++) {
      if (visited.has(j)) continue;
      if (matrix[i]![j]! >= threshold) {
        cluster.push(j);
        visited.add(j);
      }
    }

    if (cluster.length >= 2) {
      clusters.push(cluster.map(idx => tickers[idx]!));
    }
  }

  return clusters;
}

function allPairs(arr: string[]): [string, string][] {
  const pairs: [string, string][] = [];
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      pairs.push([arr[i]!, arr[j]!]);
    }
  }
  return pairs;
}
