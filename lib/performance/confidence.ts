import type { Horizon } from "../scoring";
import type { EvaluatedRecommendation, CallType } from "./types";
import { computeCorrelation } from "./metrics";
import { round, avg, stdDev } from "./utils";

export interface ConfidenceBucket {
  range: string;
  min: number;
  max: number;
  count: number;
  success_rate: number;
  failure_rate: number;
  avg_return: number;
  avg_combined_score: number;
}

export interface ConfidenceCalibration {
  confidence_level: number;
  expected_success_rate: number;
  actual_success_rate: number;
  gap: number;
  sample_size: number;
}

export interface DataQualityImpact {
  quality_bucket: string;
  min: number;
  max: number;
  count: number;
  success_rate: number;
  avg_return: number;
  avg_confidence: number;
}

export interface ConfidenceByContext {
  context: string;
  high_confidence_success: number;
  low_confidence_success: number;
  high_confidence_count: number;
  low_confidence_count: number;
  confidence_adds_value: boolean;
}

export interface ConsistencyMetrics {
  ticker: string;
  total_recs: number;
  call_changes: number;
  stability_score: number;
  avg_score_volatility: number;
  dominant_call: CallType;
  dominant_call_pct: number;
}

export interface ConfidenceAnalysisResult {
  distribution: ConfidenceBucket[];
  calibration: ConfidenceCalibration[];
  data_quality_impact: DataQualityImpact[];
  confidence_by_horizon: ConfidenceByContext[];
  confidence_by_call: ConfidenceByContext[];
  consistency: ConsistencyMetrics[];
  confidence_correlation: number;
  confidence_predictive: boolean;
  overall_calibration_error: number;
}

const CONFIDENCE_BUCKETS: { range: string; min: number; max: number }[] = [
  { range: "0-20", min: 0, max: 20 },
  { range: "20-40", min: 20, max: 40 },
  { range: "40-60", min: 40, max: 60 },
  { range: "60-80", min: 60, max: 80 },
  { range: "80-100", min: 80, max: 100 },
];

const QUALITY_BUCKETS: { quality_bucket: string; min: number; max: number }[] = [
  { quality_bucket: "Very Low (0-30)", min: 0, max: 30 },
  { quality_bucket: "Low (30-50)", min: 30, max: 50 },
  { quality_bucket: "Medium (50-70)", min: 50, max: 70 },
  { quality_bucket: "High (70-85)", min: 70, max: 85 },
  { quality_bucket: "Very High (85-100)", min: 85, max: 100 },
];

export function analyzeConfidence(
  recs: EvaluatedRecommendation[]
): ConfidenceAnalysisResult {
  const resolved = recs.filter(r => r.outcome !== "pending" && r.return_pct != null);

  const distribution = computeDistribution(resolved);
  const calibration = computeCalibration(resolved);
  const dataQuality = computeDataQualityImpact(resolved);
  const byHorizon = computeConfidenceByHorizon(resolved);
  const byCall = computeConfidenceByCall(resolved);
  const consistency = computeConsistency(recs);

  const withConf = resolved.filter(r => r.confidence != null);
  const confCorrelation = withConf.length >= 5
    ? computeCorrelation(
        withConf.map(r => r.confidence!),
        withConf.map(r => r.return_pct!)
      )
    : 0;

  const calErrors = calibration.filter(c => c.sample_size >= 3).map(c => Math.abs(c.gap));
  const overallCalError = calErrors.length > 0
    ? round(calErrors.reduce((s, v) => s + v, 0) / calErrors.length)
    : 0;

  return {
    distribution,
    calibration,
    data_quality_impact: dataQuality,
    confidence_by_horizon: byHorizon,
    confidence_by_call: byCall,
    consistency,
    confidence_correlation: confCorrelation,
    confidence_predictive: Math.abs(confCorrelation) > 0.15,
    overall_calibration_error: overallCalError,
  };
}

function computeDistribution(recs: EvaluatedRecommendation[]): ConfidenceBucket[] {
  return CONFIDENCE_BUCKETS.map(({ range, min, max }) => {
    const inBucket = recs.filter(
      r => r.confidence != null && r.confidence >= min && r.confidence < max
    );
    const total = inBucket.length;
    const successes = inBucket.filter(r => r.outcome === "success").length;
    const failures = inBucket.filter(r => r.outcome === "failure").length;
    const returns = inBucket.filter(r => r.return_pct != null).map(r => r.return_pct!);

    return {
      range, min, max, count: total,
      success_rate: total > 0 ? round((successes / total) * 100) : 0,
      failure_rate: total > 0 ? round((failures / total) * 100) : 0,
      avg_return: returns.length > 0 ? round(avg(returns)) : 0,
      avg_combined_score: total > 0 ? round(avg(inBucket.map(r => r.combined_score))) : 0,
    };
  });
}

function computeCalibration(recs: EvaluatedRecommendation[]): ConfidenceCalibration[] {
  const levels = [20, 40, 50, 60, 70, 80, 90];

  return levels.map(level => {
    const atLevel = recs.filter(
      r => r.confidence != null && r.confidence >= level - 5 && r.confidence < level + 5
    );

    const expectedRate = level;
    const actualRate = atLevel.length >= 3
      ? round((atLevel.filter(r => r.outcome === "success").length / atLevel.length) * 100)
      : 0;

    return {
      confidence_level: level,
      expected_success_rate: expectedRate,
      actual_success_rate: actualRate,
      gap: round(actualRate - expectedRate),
      sample_size: atLevel.length,
    };
  });
}

function computeDataQualityImpact(recs: EvaluatedRecommendation[]): DataQualityImpact[] {
  return QUALITY_BUCKETS.map(({ quality_bucket, min, max }) => {
    const inBucket = recs.filter(
      r => r.data_quality != null && r.data_quality >= min && r.data_quality < max
    );
    const total = inBucket.length;
    const successes = inBucket.filter(r => r.outcome === "success").length;
    const returns = inBucket.filter(r => r.return_pct != null).map(r => r.return_pct!);
    const confs = inBucket.filter(r => r.confidence != null).map(r => r.confidence!);

    return {
      quality_bucket, min, max, count: total,
      success_rate: total > 0 ? round((successes / total) * 100) : 0,
      avg_return: returns.length > 0 ? round(avg(returns)) : 0,
      avg_confidence: confs.length > 0 ? round(avg(confs)) : 0,
    };
  });
}

function computeConfidenceByHorizon(recs: EvaluatedRecommendation[]): ConfidenceByContext[] {
  const horizons: Horizon[] = ["short", "medium", "long"];
  const confThreshold = 60;

  return horizons.map(hz => {
    const subset = recs.filter(r => r.horizon === hz && r.confidence != null);
    const high = subset.filter(r => r.confidence! >= confThreshold);
    const low = subset.filter(r => r.confidence! < confThreshold);

    const highSuccess = high.length >= 3
      ? round((high.filter(r => r.outcome === "success").length / high.length) * 100)
      : 0;
    const lowSuccess = low.length >= 3
      ? round((low.filter(r => r.outcome === "success").length / low.length) * 100)
      : 0;

    return {
      context: `${hz}-term`,
      high_confidence_success: highSuccess,
      low_confidence_success: lowSuccess,
      high_confidence_count: high.length,
      low_confidence_count: low.length,
      confidence_adds_value: highSuccess > lowSuccess + 10,
    };
  });
}

function computeConfidenceByCall(recs: EvaluatedRecommendation[]): ConfidenceByContext[] {
  const calls: CallType[] = ["Buy", "Hold", "Sell"];
  const confThreshold = 60;

  return calls.map(call => {
    const subset = recs.filter(r => r.call === call && r.confidence != null);
    const high = subset.filter(r => r.confidence! >= confThreshold);
    const low = subset.filter(r => r.confidence! < confThreshold);

    const highSuccess = high.length >= 3
      ? round((high.filter(r => r.outcome === "success").length / high.length) * 100)
      : 0;
    const lowSuccess = low.length >= 3
      ? round((low.filter(r => r.outcome === "success").length / low.length) * 100)
      : 0;

    return {
      context: `${call} signals`,
      high_confidence_success: highSuccess,
      low_confidence_success: lowSuccess,
      high_confidence_count: high.length,
      low_confidence_count: low.length,
      confidence_adds_value: highSuccess > lowSuccess + 10,
    };
  });
}

function computeConsistency(recs: EvaluatedRecommendation[]): ConsistencyMetrics[] {
  const byTicker = new Map<string, EvaluatedRecommendation[]>();
  for (const r of recs) {
    const arr = byTicker.get(r.ticker) ?? [];
    arr.push(r);
    byTicker.set(r.ticker, arr);
  }

  const results: ConsistencyMetrics[] = [];

  for (const [ticker, tickerRecs] of byTicker) {
    if (tickerRecs.length < 3) continue;

    const sorted = [...tickerRecs].sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    );

    let callChanges = 0;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].call !== sorted[i - 1].call) callChanges++;
    }

    const scores = sorted.map(r => r.combined_score);
    const scoreVolatility = stdDev(scores);

    const callCounts: Record<string, number> = {};
    for (const r of sorted) {
      callCounts[r.call] = (callCounts[r.call] ?? 0) + 1;
    }
    const dominant = Object.entries(callCounts).sort((a, b) => b[1] - a[1])[0];

    const stability = round(
      Math.max(0, 100 - (callChanges / (sorted.length - 1)) * 100 - scoreVolatility)
    );

    results.push({
      ticker,
      total_recs: sorted.length,
      call_changes: callChanges,
      stability_score: stability,
      avg_score_volatility: round(scoreVolatility),
      dominant_call: dominant[0] as CallType,
      dominant_call_pct: round((dominant[1] / sorted.length) * 100),
    });
  }

  return results.sort((a, b) => a.stability_score - b.stability_score);
}

