import type { Horizon } from "../scoring";
import type { EvaluatedRecommendation, CallType } from "./types";
import { round, avg, capitalize } from "./utils";

export interface RegimePerformance {
  regime: string;
  count: number;
  success_rate: number;
  avg_return: number;
  best_call: CallType | null;
  worst_call: CallType | null;
  avg_combined_score: number;
}

export interface CalibrationSuggestion {
  id: string;
  category: "weight" | "threshold" | "confidence" | "data_quality" | "regime" | "factor";
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  evidence: string;
  current_behavior: string;
  suggested_direction: string;
  affected_horizon: Horizon | "all";
  sample_size: number;
}

export interface ScoreThresholdAnalysis {
  buy_threshold: number;
  sell_threshold: number;
  optimal_buy_threshold: number;
  optimal_sell_threshold: number;
  buy_threshold_gap: number;
  sell_threshold_gap: number;
  analysis: string;
}

export interface WorstMiss {
  ticker: string;
  call: CallType;
  combined_score: number;
  confidence: number | null;
  return_pct: number;
  recorded_at: string;
  factor_scores: Record<string, number | null>;
  likely_cause: string;
}

export interface DiagnosticsSummary {
  strongest_factors: string[];
  weakest_factors: string[];
  calibration_suggestions: CalibrationSuggestion[];
  regime_performance: RegimePerformance[];
  threshold_analysis: ScoreThresholdAnalysis;
  worst_misses: WorstMiss[];
  recommendation_summary: string;
}

export function generateDiagnostics(
  recs: EvaluatedRecommendation[],
  factorReliability: { factor: string; reliability_score: number; false_positive_rate: number; false_negative_rate: number; score_spread: number; correlation_with_return: number }[],
  confidencePredictive: boolean,
  overallCalibrationError: number
): DiagnosticsSummary {
  const resolved = recs.filter(r => r.outcome !== "pending" && r.return_pct != null);

  const sorted = [...factorReliability].sort((a, b) => b.reliability_score - a.reliability_score);
  const strongest = sorted.filter(f => f.reliability_score >= 40).map(f => f.factor);
  const weakest = sorted.filter(f => f.reliability_score < 25).map(f => f.factor);

  const suggestions = generateCalibrationSuggestions(
    resolved, factorReliability, confidencePredictive, overallCalibrationError
  );
  const regimePerf = analyzeRegimePerformance(resolved);
  const thresholds = analyzeScoreThresholds(resolved);
  const worstMisses = findWorstMisses(resolved);

  const summary = buildRecommendationSummary(
    resolved, strongest, weakest, suggestions.length
  );

  return {
    strongest_factors: strongest,
    weakest_factors: weakest,
    calibration_suggestions: suggestions,
    regime_performance: regimePerf,
    threshold_analysis: thresholds,
    worst_misses: worstMisses,
    recommendation_summary: summary,
  };
}

function generateCalibrationSuggestions(
  recs: EvaluatedRecommendation[],
  factors: { factor: string; reliability_score: number; false_positive_rate: number; false_negative_rate: number; score_spread: number; correlation_with_return: number }[],
  confidencePredictive: boolean,
  calibrationError: number
): CalibrationSuggestion[] {
  const suggestions: CalibrationSuggestion[] = [];

  for (const f of factors) {
    if (f.reliability_score < 20 && recs.length >= 10) {
      suggestions.push({
        id: `weak_factor_${f.factor}`,
        category: "weight",
        severity: "high",
        title: `${capitalize(f.factor)} factor has very low predictive value`,
        description: `The ${f.factor} score shows minimal correlation with actual outcomes (reliability: ${f.reliability_score}/100). Its current weight may be diluting stronger signals.`,
        evidence: `Correlation with returns: ${f.correlation_with_return}, score spread between success/failure: ${f.score_spread}`,
        current_behavior: `${capitalize(f.factor)} contributes to combined score at current weight`,
        suggested_direction: `Consider reducing ${f.factor} weight and redistributing to higher-performing factors`,
        affected_horizon: "all",
        sample_size: recs.length,
      });
    }

    if (f.false_positive_rate > 40) {
      suggestions.push({
        id: `high_fp_${f.factor}`,
        category: "factor",
        severity: "medium",
        title: `${capitalize(f.factor)} generates frequent false positives`,
        description: `When ${f.factor} scores high (≥65), the recommendation still fails ${f.false_positive_rate}% of the time. The factor may be overweighting certain signals.`,
        evidence: `False positive rate: ${f.false_positive_rate}%`,
        current_behavior: `High ${f.factor} score boosts combined score and confidence`,
        suggested_direction: `Review ${f.factor} scoring criteria — some sub-signals may need dampening`,
        affected_horizon: "all",
        sample_size: recs.length,
      });
    }

    if (f.false_negative_rate > 40) {
      suggestions.push({
        id: `high_fn_${f.factor}`,
        category: "factor",
        severity: "low",
        title: `${capitalize(f.factor)} may be too conservative`,
        description: `When ${f.factor} scores low (<35), the recommendation still succeeds ${f.false_negative_rate}% of the time. The factor may be penalizing certain valid patterns.`,
        evidence: `False negative rate: ${f.false_negative_rate}%`,
        current_behavior: `Low ${f.factor} score drags down combined score`,
        suggested_direction: `Review whether ${f.factor} is too harsh on specific sub-criteria`,
        affected_horizon: "all",
        sample_size: recs.length,
      });
    }
  }

  if (!confidencePredictive && recs.length >= 15) {
    suggestions.push({
      id: "confidence_not_predictive",
      category: "confidence",
      severity: "medium",
      title: "Confidence score does not predict outcomes",
      description: "High-confidence recommendations are not meaningfully more likely to succeed than low-confidence ones. The confidence calculation may need recalibration.",
      evidence: `Confidence-return correlation is below 0.15`,
      current_behavior: "Confidence is reported but does not reliably distinguish likely outcomes",
      suggested_direction: "Review confidence formula — consider weighting factor agreement and data quality more heavily",
      affected_horizon: "all",
      sample_size: recs.length,
    });
  }

  if (calibrationError > 20 && recs.length >= 15) {
    suggestions.push({
      id: "poor_calibration",
      category: "confidence",
      severity: "high",
      title: "Confidence scores are poorly calibrated",
      description: `Average calibration error is ${calibrationError}% — confidence levels do not match actual success rates.`,
      evidence: `Mean absolute calibration error: ${calibrationError}%`,
      current_behavior: "Confidence numbers create misleading expectations",
      suggested_direction: "Apply post-hoc calibration curve or adjust confidence scaling formula",
      affected_horizon: "all",
      sample_size: recs.length,
    });
  }

  const horizons: Horizon[] = ["short", "medium", "long"];
  for (const hz of horizons) {
    const subset = recs.filter(r => r.horizon === hz);
    if (subset.length < 5) continue;
    const successRate = (subset.filter(r => r.outcome === "success").length / subset.length) * 100;

    if (successRate < 35) {
      suggestions.push({
        id: `weak_horizon_${hz}`,
        category: "weight",
        severity: "high",
        title: `${capitalize(hz)}-term recommendations underperforming`,
        description: `Only ${round(successRate)}% success rate for ${hz}-term horizon. The factor weights for this horizon may not suit the evaluation window.`,
        evidence: `${subset.length} ${hz}-term recs, ${round(successRate)}% success`,
        current_behavior: `${hz}-term uses current weight distribution`,
        suggested_direction: `Review ${hz}-term horizon weights — may need to emphasize different factors`,
        affected_horizon: hz,
        sample_size: subset.length,
      });
    }
  }

  const lowQuality = recs.filter(r => r.data_quality != null && r.data_quality < 40);
  if (lowQuality.length >= 5) {
    const lqFailRate = (lowQuality.filter(r => r.outcome === "failure").length / lowQuality.length) * 100;
    if (lqFailRate > 50) {
      suggestions.push({
        id: "low_quality_high_failure",
        category: "data_quality",
        severity: "medium",
        title: "Low data quality correlates with high failure rate",
        description: `Recommendations with data quality below 40 fail ${round(lqFailRate)}% of the time. Consider suppressing low-quality recommendations or flagging them.`,
        evidence: `${lowQuality.length} low-quality recs, ${round(lqFailRate)}% failure rate`,
        current_behavior: "Low-quality recommendations are generated and displayed equally",
        suggested_direction: "Add data quality gate — suppress or downgrade recommendations below quality threshold",
        affected_horizon: "all",
        sample_size: lowQuality.length,
      });
    }
  }

  return suggestions.sort((a, b) => {
    const severityOrder = { high: 0, medium: 1, low: 2 };
    return severityOrder[a.severity] - severityOrder[b.severity];
  });
}

function analyzeRegimePerformance(recs: EvaluatedRecommendation[]): RegimePerformance[] {
  const regimeMap = new Map<string, EvaluatedRecommendation[]>();

  for (const r of recs) {
    const regime = extractRegime(r);
    const arr = regimeMap.get(regime) ?? [];
    arr.push(r);
    regimeMap.set(regime, arr);
  }

  const results: RegimePerformance[] = [];

  for (const [regime, subset] of regimeMap) {
    if (subset.length < 3) continue;

    const successes = subset.filter(r => r.outcome === "success").length;
    const returns = subset.map(r => r.return_pct!);

    const callPerf: { call: CallType; rate: number }[] = [];
    for (const call of ["Buy", "Hold", "Sell"] as CallType[]) {
      const callSubset = subset.filter(r => r.call === call);
      if (callSubset.length >= 2) {
        const rate = (callSubset.filter(r => r.outcome === "success").length / callSubset.length) * 100;
        callPerf.push({ call, rate });
      }
    }

    callPerf.sort((a, b) => b.rate - a.rate);

    results.push({
      regime,
      count: subset.length,
      success_rate: round((successes / subset.length) * 100),
      avg_return: round(avg(returns)),
      best_call: callPerf.length > 0 ? callPerf[0].call : null,
      worst_call: callPerf.length > 1 ? callPerf[callPerf.length - 1].call : null,
      avg_combined_score: round(avg(subset.map(r => r.combined_score))),
    });
  }

  return results.sort((a, b) => b.success_rate - a.success_rate);
}

function extractRegime(rec: EvaluatedRecommendation): string {
  const score = rec.combined_score;
  if (score >= 70) return "HIGH_CONVICTION";
  if (score >= 50) return "MODERATE";
  if (score >= 35) return "LOW_CONVICTION";
  return "BEARISH";
}

function analyzeScoreThresholds(recs: EvaluatedRecommendation[]): ScoreThresholdAnalysis {
  const currentBuy = 65;
  const currentSell = 35;

  const buyRecs = recs.filter(r => r.call === "Buy");
  const sellRecs = recs.filter(r => r.call === "Sell");

  let optimalBuy = currentBuy;
  let bestBuyRate = 0;

  for (let threshold = 50; threshold <= 85; threshold += 5) {
    const above = recs.filter(r => r.combined_score >= threshold);
    if (above.length < 3) continue;
    const rate = above.filter(r => r.outcome === "success").length / above.length;
    if (rate > bestBuyRate) {
      bestBuyRate = rate;
      optimalBuy = threshold;
    }
  }

  let optimalSell = currentSell;
  let bestSellRate = 0;

  for (let threshold = 20; threshold <= 50; threshold += 5) {
    const below = recs.filter(r => r.combined_score <= threshold);
    if (below.length < 3) continue;
    const rate = below.filter(r => r.outcome === "success" || r.outcome === "neutral").length / below.length;
    if (rate > bestSellRate) {
      bestSellRate = rate;
      optimalSell = threshold;
    }
  }

  const buyGap = optimalBuy - currentBuy;
  const sellGap = optimalSell - currentSell;

  let analysis: string;
  if (Math.abs(buyGap) <= 5 && Math.abs(sellGap) <= 5) {
    analysis = "Current thresholds are well-calibrated — no significant adjustment needed";
  } else if (buyGap > 0) {
    analysis = `Buy threshold may be too loose — raising to ${optimalBuy} would improve success rate. ${sellGap !== 0 ? `Sell threshold could shift to ${optimalSell}.` : ""}`;
  } else if (buyGap < 0) {
    analysis = `Buy threshold may be too strict — lowering to ${optimalBuy} could capture more opportunities. ${sellGap !== 0 ? `Sell threshold could shift to ${optimalSell}.` : ""}`;
  } else {
    analysis = `Buy threshold is well-set. Sell threshold could be adjusted to ${optimalSell} for better accuracy.`;
  }

  return {
    buy_threshold: currentBuy,
    sell_threshold: currentSell,
    optimal_buy_threshold: optimalBuy,
    optimal_sell_threshold: optimalSell,
    buy_threshold_gap: buyGap,
    sell_threshold_gap: sellGap,
    analysis,
  };
}

function findWorstMisses(recs: EvaluatedRecommendation[]): WorstMiss[] {
  const failures = recs.filter(r => r.outcome === "failure" && r.return_pct != null);

  const scored = failures.map(r => {
    const severity = Math.abs(r.return_pct!);
    const confidencePenalty = r.confidence != null && r.confidence >= 60 ? 1.5 : 1;
    return { rec: r, impact: severity * confidencePenalty };
  });

  scored.sort((a, b) => b.impact - a.impact);

  return scored.slice(0, 10).map(({ rec }) => ({
    ticker: rec.ticker,
    call: rec.call,
    combined_score: rec.combined_score,
    confidence: rec.confidence,
    return_pct: rec.return_pct!,
    recorded_at: rec.recorded_at,
    factor_scores: { ...rec.factor_scores },
    likely_cause: diagnoseMiss(rec),
  }));
}

function diagnoseMiss(rec: EvaluatedRecommendation): string {
  const causes: string[] = [];
  const fs = rec.factor_scores;

  if (rec.call === "Buy") {
    if (fs.technical != null && fs.technical < 40) {
      causes.push("weak technical setup");
    }
    if (fs.fundamental != null && fs.fundamental < 40) {
      causes.push("poor fundamentals");
    }
    if (fs.sentiment != null && fs.sentiment < 30) {
      causes.push("negative sentiment");
    }
    if (fs.risk != null && fs.risk < 30) {
      causes.push("high risk profile");
    }
    if (rec.data_quality != null && rec.data_quality < 40) {
      causes.push("low data quality");
    }
    if (rec.confidence != null && rec.confidence >= 70) {
      causes.push("overconfident despite mixed signals");
    }
  } else if (rec.call === "Sell") {
    if (fs.technical != null && fs.technical > 60) {
      causes.push("technical recovery missed");
    }
    if (fs.fundamental != null && fs.fundamental > 60) {
      causes.push("strong fundamentals ignored");
    }
  }

  if (causes.length === 0) {
    if (rec.data_quality != null && rec.data_quality < 50) {
      causes.push("insufficient data for reliable scoring");
    } else {
      causes.push("no single dominant factor — likely market-driven");
    }
  }

  return causes.join("; ");
}

function buildRecommendationSummary(
  recs: EvaluatedRecommendation[],
  strongest: string[],
  weakest: string[],
  suggestionCount: number
): string {
  if (recs.length === 0) {
    return "No evaluated recommendations available for analysis.";
  }

  const successRate = recs.length > 0
    ? round((recs.filter(r => r.outcome === "success").length / recs.length) * 100)
    : 0;
  const avgReturn = recs.filter(r => r.return_pct != null).length > 0
    ? round(avg(recs.filter(r => r.return_pct != null).map(r => r.return_pct!)))
    : 0;

  const parts: string[] = [];
  parts.push(`Analyzed ${recs.length} recommendations: ${successRate}% success rate, ${avgReturn}% avg return.`);

  if (strongest.length > 0) {
    parts.push(`Strongest factors: ${strongest.map(capitalize).join(", ")}.`);
  }
  if (weakest.length > 0) {
    parts.push(`Weakest factors: ${weakest.map(capitalize).join(", ")}.`);
  }
  if (suggestionCount > 0) {
    parts.push(`${suggestionCount} calibration suggestion${suggestionCount > 1 ? "s" : ""} generated.`);
  }

  return parts.join(" ");
}
