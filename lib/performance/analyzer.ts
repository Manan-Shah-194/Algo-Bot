import type { Horizon } from "../scoring";
import type {
  PerformanceAnalysis,
  PerformanceOptions,
  PricePoint,
} from "./types";
import { getAllRecHistory, getDistinctTickers, fetchPriceHistory, fetchNiftyHistory } from "./history";
import { evaluateRecommendations } from "./evaluator";
import { computeCallAccuracy } from "./metrics";
import {
  computeHorizonPerformance,
  computeFactorContributions,
  computeScoreBucketPerformance,
  computeBenchmarkComparison,
  computeRecommendationStatistics,
  generatePerformanceSummary,
} from "./statistics";

const MAX_CONCURRENT = 3;

export async function analyzePerformance(
  options: PerformanceOptions = {}
): Promise<PerformanceAnalysis> {
  const { tickers, horizon, from, to, minDataQuality } = options;

  let history = await getAllRecHistory(tickers, horizon, from, to);

  if (minDataQuality != null && minDataQuality > 0) {
    history = history.filter(
      r => r.data_quality == null || r.data_quality >= minDataQuality
    );
  }

  if (history.length === 0) {
    return emptyAnalysis();
  }

  const uniqueTickers = [...new Set(history.map(r => r.ticker))];

  const priceMap = new Map<string, PricePoint[]>();
  await fetchInBatches(uniqueTickers, MAX_CONCURRENT, async (ticker) => {
    const prices = await fetchPriceHistory(ticker);
    if (prices.length > 0) {
      priceMap.set(ticker, prices);
    }
  });

  const benchmarkPrices = await fetchNiftyHistory();

  const evaluated = evaluateRecommendations(history, priceMap, benchmarkPrices);

  const overall = computeCallAccuracy(evaluated);
  const horizonPerf = computeHorizonPerformance(evaluated);
  const factors = computeFactorContributions(evaluated);
  const buckets = computeScoreBucketPerformance(evaluated);
  const benchmark = computeBenchmarkComparison(evaluated);
  const stats = computeRecommendationStatistics(evaluated);
  const summary = generatePerformanceSummary(overall, horizonPerf, factors, benchmark, stats);

  return {
    overall_accuracy: overall,
    horizon_performance: horizonPerf,
    recommendation_statistics: stats,
    factor_contributions: factors,
    score_bucket_performance: buckets,
    benchmark_comparison: benchmark,
    evaluated_recommendations: evaluated,
    summary,
    generated_at: new Date().toISOString(),
  };
}

export async function analyzeTickerPerformance(
  ticker: string,
  horizon: Horizon = "medium"
): Promise<PerformanceAnalysis> {
  return analyzePerformance({ tickers: [ticker], horizon });
}

async function fetchInBatches<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    await Promise.allSettled(batch.map(fn));
  }
}

function emptyAnalysis(): PerformanceAnalysis {
  return {
    overall_accuracy: {
      total: 0, success: 0, failure: 0, neutral: 0, pending: 0,
      success_rate: 0, failure_rate: 0, avg_return: 0, max_gain: 0, max_loss: 0,
    },
    horizon_performance: [],
    recommendation_statistics: {
      total_recommendations: 0, unique_tickers: 0, date_range: null,
      call_distribution: { buy: 0, hold: 0, sell: 0 },
      avg_confidence: 0, avg_data_quality: 0, avg_combined_score: 0,
    },
    factor_contributions: [],
    score_bucket_performance: [],
    benchmark_comparison: null,
    evaluated_recommendations: [],
    summary: {
      headline: "No recommendation history available for analysis",
      strengths: [], weaknesses: [], insights: [],
    },
    generated_at: new Date().toISOString(),
  };
}
