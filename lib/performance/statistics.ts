import type { Horizon } from "../scoring";
import type {
  EvaluatedRecommendation,
  HorizonPerformance,
  FactorContribution,
  ScoreBucketPerformance,
  BenchmarkComparison,
  RecommendationStatistics,
  PerformanceSummary,
  CallType,
} from "./types";
import { computeCallAccuracy, computeCallAccuracyByType, computeCorrelation } from "./metrics";
import { round, avg, capitalize } from "./utils";

export function computeHorizonPerformance(
  recs: EvaluatedRecommendation[]
): HorizonPerformance[] {
  const horizons: Horizon[] = ["short", "medium", "long"];
  return horizons.map(hz => {
    const subset = recs.filter(r => r.horizon === hz);
    const resolved = subset.filter(r => r.return_pct != null);
    const returns = resolved.map(r => r.return_pct!);
    const days = resolved.filter(r => r.holding_days != null).map(r => r.holding_days!);

    return {
      horizon: hz,
      total: subset.length,
      accuracy: computeCallAccuracy(subset),
      buy_accuracy: computeCallAccuracyByType(subset, "Buy"),
      hold_accuracy: computeCallAccuracyByType(subset, "Hold"),
      sell_accuracy: computeCallAccuracyByType(subset, "Sell"),
      avg_return: returns.length > 0 ? round(avg(returns)) : 0,
      avg_holding_days: days.length > 0 ? Math.round(avg(days)) : 0,
    };
  });
}

export function computeFactorContributions(
  recs: EvaluatedRecommendation[]
): FactorContribution[] {
  const resolved = recs.filter(r => r.return_pct != null);
  if (resolved.length < 5) return [];

  const factors = ["technical", "fundamental", "valuation", "sentiment", "risk"] as const;
  const returns = resolved.map(r => r.return_pct!);
  const successes = resolved.filter(r => r.outcome === "success");
  const failures = resolved.filter(r => r.outcome === "failure");

  return factors.map(factor => {
    const scores = resolved
      .map(r => r.factor_scores[factor])
      .filter((v): v is number => v != null);

    const successScores = successes
      .map(r => r.factor_scores[factor])
      .filter((v): v is number => v != null);

    const failureScores = failures
      .map(r => r.factor_scores[factor])
      .filter((v): v is number => v != null);

    const validPairs = resolved
      .filter(r => r.factor_scores[factor] != null)
      .map(r => ({ score: r.factor_scores[factor]!, ret: r.return_pct! }));

    const correlation = validPairs.length >= 5
      ? computeCorrelation(validPairs.map(p => p.score), validPairs.map(p => p.ret))
      : 0;

    const avgSuccess = successScores.length > 0 ? round(avg(successScores)) : 0;
    const avgFailure = failureScores.length > 0 ? round(avg(failureScores)) : 0;
    const spread = avgSuccess - avgFailure;

    return {
      factor,
      avg_score_success: avgSuccess,
      avg_score_failure: avgFailure,
      correlation_with_return: correlation,
      predictive_value: round(Math.abs(correlation) * 50 + (spread > 0 ? Math.min(spread, 50) : 0)),
    };
  });
}

const SCORE_BUCKETS: { bucket: string; range: [number, number] }[] = [
  { bucket: "0-20",  range: [0, 20] },
  { bucket: "20-35", range: [20, 35] },
  { bucket: "35-50", range: [35, 50] },
  { bucket: "50-65", range: [50, 65] },
  { bucket: "65-80", range: [65, 80] },
  { bucket: "80-100", range: [80, 100] },
];

export function computeScoreBucketPerformance(
  recs: EvaluatedRecommendation[]
): ScoreBucketPerformance[] {
  const resolved = recs.filter(r => r.return_pct != null);

  return SCORE_BUCKETS.map(({ bucket, range }) => {
    const inBucket = resolved.filter(
      r => r.combined_score >= range[0] && r.combined_score < range[1]
    );

    const returns = inBucket.map(r => r.return_pct!);
    const successCount = inBucket.filter(r => r.outcome === "success").length;

    return {
      bucket,
      range,
      count: inBucket.length,
      avg_return: returns.length > 0 ? round(avg(returns)) : 0,
      success_rate: inBucket.length > 0 ? round((successCount / inBucket.length) * 100) : 0,
      avg_score: inBucket.length > 0 ? round(avg(inBucket.map(r => r.combined_score))) : 0,
    };
  });
}

export function computeBenchmarkComparison(
  recs: EvaluatedRecommendation[]
): BenchmarkComparison | null {
  const withBenchmark = recs.filter(
    r => r.return_pct != null && r.benchmark_return_pct != null
  );

  if (withBenchmark.length < 3) return null;

  const portfolioReturns = withBenchmark.map(r => r.return_pct!);
  const benchmarkReturns = withBenchmark.map(r => r.benchmark_return_pct!);

  const portfolioAvg = round(avg(portfolioReturns));
  const benchmarkAvg = round(avg(benchmarkReturns));

  const outperformed = withBenchmark.filter(
    r => r.return_pct! > r.benchmark_return_pct!
  ).length;

  return {
    portfolio_avg_return: portfolioAvg,
    benchmark_avg_return: benchmarkAvg,
    alpha: round(portfolioAvg - benchmarkAvg),
    outperformance_rate: round((outperformed / withBenchmark.length) * 100),
  };
}

export function computeRecommendationStatistics(
  recs: EvaluatedRecommendation[]
): RecommendationStatistics {
  if (recs.length === 0) {
    return {
      total_recommendations: 0,
      unique_tickers: 0,
      date_range: null,
      call_distribution: { buy: 0, hold: 0, sell: 0 },
      avg_confidence: 0,
      avg_data_quality: 0,
      avg_combined_score: 0,
    };
  }

  const tickers = new Set(recs.map(r => r.ticker));
  const dates = recs.map(r => r.recorded_at).sort();
  const confidences = recs.filter(r => r.confidence != null).map(r => r.confidence!);
  const qualities = recs.filter(r => r.data_quality != null).map(r => r.data_quality!);

  return {
    total_recommendations: recs.length,
    unique_tickers: tickers.size,
    date_range: { from: dates[0], to: dates[dates.length - 1] },
    call_distribution: {
      buy: recs.filter(r => r.call === "Buy").length,
      hold: recs.filter(r => r.call === "Hold").length,
      sell: recs.filter(r => r.call === "Sell").length,
    },
    avg_confidence: confidences.length > 0 ? round(avg(confidences)) : 0,
    avg_data_quality: qualities.length > 0 ? round(avg(qualities)) : 0,
    avg_combined_score: round(avg(recs.map(r => r.combined_score))),
  };
}

export function generatePerformanceSummary(
  overall: ReturnType<typeof computeCallAccuracy>,
  horizonPerf: HorizonPerformance[],
  factors: FactorContribution[],
  benchmark: BenchmarkComparison | null,
  stats: RecommendationStatistics
): PerformanceSummary {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const insights: string[] = [];

  if (overall.success_rate >= 60) {
    strengths.push(`Overall success rate of ${overall.success_rate}% across ${overall.total} evaluated recommendations`);
  } else if (overall.success_rate > 0 && overall.success_rate < 40) {
    weaknesses.push(`Low overall success rate of ${overall.success_rate}%`);
  }

  if (overall.avg_return > 0) {
    strengths.push(`Positive average return of ${overall.avg_return}%`);
  } else if (overall.avg_return < -2) {
    weaknesses.push(`Negative average return of ${overall.avg_return}%`);
  }

  for (const hp of horizonPerf) {
    if (hp.total < 3) continue;
    if (hp.accuracy.success_rate >= 65) {
      strengths.push(`Strong ${hp.horizon}-term accuracy: ${hp.accuracy.success_rate}%`);
    } else if (hp.accuracy.success_rate < 35) {
      weaknesses.push(`Weak ${hp.horizon}-term accuracy: ${hp.accuracy.success_rate}%`);
    }
  }

  const buyPerf = horizonPerf.find(h => h.horizon === "medium");
  if (buyPerf && buyPerf.buy_accuracy.total >= 3) {
    if (buyPerf.buy_accuracy.success_rate >= 60) {
      strengths.push(`Buy signals reliable: ${buyPerf.buy_accuracy.success_rate}% success rate`);
    } else if (buyPerf.buy_accuracy.success_rate < 40) {
      weaknesses.push(`Buy signals underperforming: ${buyPerf.buy_accuracy.success_rate}% success rate`);
    }
  }

  if (benchmark) {
    if (benchmark.alpha > 2) {
      strengths.push(`Generating alpha of ${benchmark.alpha}% vs NIFTY benchmark`);
    } else if (benchmark.alpha < -2) {
      weaknesses.push(`Underperforming NIFTY benchmark by ${Math.abs(benchmark.alpha)}%`);
    }
    insights.push(`Outperformed benchmark in ${benchmark.outperformance_rate}% of recommendations`);
  }

  const topFactor = factors.length > 0
    ? factors.reduce((best, f) => f.predictive_value > best.predictive_value ? f : best)
    : null;

  if (topFactor && topFactor.predictive_value > 30) {
    insights.push(`${capitalize(topFactor.factor)} factor is the strongest predictor of outcomes (predictive value: ${topFactor.predictive_value})`);
  }

  const weakFactor = factors.length > 0
    ? factors.reduce((worst, f) => f.predictive_value < worst.predictive_value ? f : worst)
    : null;

  if (weakFactor && weakFactor.predictive_value < 15) {
    insights.push(`${capitalize(weakFactor.factor)} factor has low predictive value (${weakFactor.predictive_value}) — may need recalibration`);
  }

  if (stats.avg_data_quality > 0 && stats.avg_data_quality < 50) {
    weaknesses.push(`Low average data quality (${stats.avg_data_quality}) may affect recommendation reliability`);
  }

  let headline: string;
  if (stats.total_recommendations === 0) {
    headline = "No recommendation history available for analysis";
  } else if (overall.total === 0) {
    headline = `${stats.total_recommendations} recommendations recorded — insufficient price data to evaluate outcomes`;
  } else if (overall.success_rate >= 60) {
    headline = `Recommendations performing well: ${overall.success_rate}% success rate with ${overall.avg_return}% average return`;
  } else if (overall.success_rate >= 45) {
    headline = `Mixed recommendation performance: ${overall.success_rate}% success rate, room for improvement`;
  } else {
    headline = `Recommendation performance needs attention: ${overall.success_rate}% success rate`;
  }

  return { headline, strengths, weaknesses, insights };
}

