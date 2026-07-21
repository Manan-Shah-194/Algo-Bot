import type { Horizon } from "../scoring";
import type { EvaluatedRecommendation, CallType } from "./types";
import { computeCorrelation } from "./metrics";
import { round, avg, capitalize } from "./utils";

const FACTOR_NAMES = ["technical", "fundamental", "valuation", "sentiment", "risk"] as const;
type FactorName = typeof FACTOR_NAMES[number];

export interface FactorReliability {
  factor: FactorName;
  sample_size: number;
  avg_score: number;
  avg_score_when_correct: number;
  avg_score_when_wrong: number;
  score_spread: number;
  correlation_with_return: number;
  high_score_success_rate: number;
  low_score_failure_rate: number;
  false_positive_rate: number;
  false_negative_rate: number;
  reliability_grade: "A" | "B" | "C" | "D" | "F";
  reliability_score: number;
}

export interface FactorInteraction {
  factor_a: FactorName;
  factor_b: FactorName;
  agreement_rate: number;
  both_high_success_rate: number;
  both_low_failure_rate: number;
  disagreement_success_rate: number;
  synergy_score: number;
}

export interface FactorByHorizon {
  factor: FactorName;
  short: { correlation: number; avg_return: number; sample: number };
  medium: { correlation: number; avg_return: number; sample: number };
  long: { correlation: number; avg_return: number; sample: number };
  best_horizon: Horizon;
}

export interface FactorByCallType {
  factor: FactorName;
  buy: { avg_score_success: number; avg_score_failure: number; spread: number };
  hold: { avg_score_success: number; avg_score_failure: number; spread: number };
  sell: { avg_score_success: number; avg_score_failure: number; spread: number };
  best_call: CallType;
}

export interface FalseSignal {
  factor: FactorName;
  signal_type: "false_positive" | "false_negative";
  count: number;
  avg_score: number;
  avg_return: number;
  common_tickers: string[];
  description: string;
}

export interface FactorAnalysisResult {
  reliability: FactorReliability[];
  interactions: FactorInteraction[];
  by_horizon: FactorByHorizon[];
  by_call_type: FactorByCallType[];
  false_signals: FalseSignal[];
  strongest_factors: string[];
  weakest_factors: string[];
}

export function analyzeFactors(
  recs: EvaluatedRecommendation[]
): FactorAnalysisResult {
  const resolved = recs.filter(r => r.outcome !== "pending" && r.return_pct != null);

  const reliability = FACTOR_NAMES.map(f => computeFactorReliability(resolved, f));
  const interactions = computeFactorInteractions(resolved);
  const byHorizon = FACTOR_NAMES.map(f => computeFactorByHorizon(resolved, f));
  const byCallType = FACTOR_NAMES.map(f => computeFactorByCallType(resolved, f));
  const falseSignals = detectFalseSignals(resolved);

  const sorted = [...reliability].sort((a, b) => b.reliability_score - a.reliability_score);
  const strongest = sorted.filter(f => f.reliability_grade <= "B").map(f => f.factor);
  const weakest = sorted.filter(f => f.reliability_grade >= "D").map(f => f.factor);

  return {
    reliability,
    interactions,
    by_horizon: byHorizon,
    by_call_type: byCallType,
    false_signals: falseSignals,
    strongest_factors: strongest,
    weakest_factors: weakest,
  };
}

function computeFactorReliability(
  recs: EvaluatedRecommendation[],
  factor: FactorName
): FactorReliability {
  const withScore = recs.filter(r => r.factor_scores[factor] != null);

  if (withScore.length < 5) {
    return {
      factor, sample_size: withScore.length,
      avg_score: 0, avg_score_when_correct: 0, avg_score_when_wrong: 0,
      score_spread: 0, correlation_with_return: 0,
      high_score_success_rate: 0, low_score_failure_rate: 0,
      false_positive_rate: 0, false_negative_rate: 0,
      reliability_grade: "F", reliability_score: 0,
    };
  }

  const scores = withScore.map(r => r.factor_scores[factor]!);
  const returns = withScore.map(r => r.return_pct!);
  const successes = withScore.filter(r => r.outcome === "success");
  const failures = withScore.filter(r => r.outcome === "failure");

  const avgScore = round(avg(scores));
  const avgCorrect = successes.length > 0
    ? round(avg(successes.map(r => r.factor_scores[factor]!)))
    : 0;
  const avgWrong = failures.length > 0
    ? round(avg(failures.map(r => r.factor_scores[factor]!)))
    : 0;
  const spread = round(avgCorrect - avgWrong);

  const correlation = computeCorrelation(scores, returns);

  const highThreshold = 65;
  const lowThreshold = 35;

  const highScore = withScore.filter(r => r.factor_scores[factor]! >= highThreshold);
  const lowScore = withScore.filter(r => r.factor_scores[factor]! < lowThreshold);

  const highSuccessRate = highScore.length >= 3
    ? round((highScore.filter(r => r.outcome === "success").length / highScore.length) * 100)
    : 0;
  const lowFailureRate = lowScore.length >= 3
    ? round((lowScore.filter(r => r.outcome === "failure").length / lowScore.length) * 100)
    : 0;

  const falsePositives = highScore.filter(r => r.outcome === "failure").length;
  const falseNegatives = lowScore.filter(r => r.outcome === "success").length;
  const fpRate = highScore.length > 0 ? round((falsePositives / highScore.length) * 100) : 0;
  const fnRate = lowScore.length > 0 ? round((falseNegatives / lowScore.length) * 100) : 0;

  const reliabilityScore = computeReliabilityScore(
    spread, correlation, highSuccessRate, fpRate, fnRate, withScore.length
  );

  return {
    factor,
    sample_size: withScore.length,
    avg_score: avgScore,
    avg_score_when_correct: avgCorrect,
    avg_score_when_wrong: avgWrong,
    score_spread: spread,
    correlation_with_return: correlation,
    high_score_success_rate: highSuccessRate,
    low_score_failure_rate: lowFailureRate,
    false_positive_rate: fpRate,
    false_negative_rate: fnRate,
    reliability_grade: gradeFromScore(reliabilityScore),
    reliability_score: reliabilityScore,
  };
}

function computeReliabilityScore(
  spread: number,
  correlation: number,
  highSuccessRate: number,
  fpRate: number,
  fnRate: number,
  sampleSize: number
): number {
  let score = 0;

  score += Math.min(spread, 20);
  score += Math.abs(correlation) * 30;
  score += (highSuccessRate / 100) * 25;
  score -= (fpRate / 100) * 15;
  score -= (fnRate / 100) * 10;

  if (sampleSize < 10) score *= 0.7;
  else if (sampleSize < 20) score *= 0.85;

  return round(Math.max(0, Math.min(100, score)));
}

function gradeFromScore(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 70) return "A";
  if (score >= 55) return "B";
  if (score >= 40) return "C";
  if (score >= 25) return "D";
  return "F";
}

function computeFactorInteractions(
  recs: EvaluatedRecommendation[]
): FactorInteraction[] {
  const interactions: FactorInteraction[] = [];
  const threshold = 60;

  for (let i = 0; i < FACTOR_NAMES.length; i++) {
    for (let j = i + 1; j < FACTOR_NAMES.length; j++) {
      const a = FACTOR_NAMES[i];
      const b = FACTOR_NAMES[j];

      const both = recs.filter(
        r => r.factor_scores[a] != null && r.factor_scores[b] != null
      );
      if (both.length < 5) continue;

      const bothHigh = both.filter(
        r => r.factor_scores[a]! >= threshold && r.factor_scores[b]! >= threshold
      );
      const bothLow = both.filter(
        r => r.factor_scores[a]! < (100 - threshold) && r.factor_scores[b]! < (100 - threshold)
      );
      const disagree = both.filter(
        r => (r.factor_scores[a]! >= threshold) !== (r.factor_scores[b]! >= threshold)
      );

      const agreementRate = round(
        ((bothHigh.length + bothLow.length) / both.length) * 100
      );
      const bhSuccess = bothHigh.length >= 3
        ? round((bothHigh.filter(r => r.outcome === "success").length / bothHigh.length) * 100)
        : 0;
      const blFailure = bothLow.length >= 3
        ? round((bothLow.filter(r => r.outcome === "failure").length / bothLow.length) * 100)
        : 0;
      const disagreeSuccess = disagree.length >= 3
        ? round((disagree.filter(r => r.outcome === "success").length / disagree.length) * 100)
        : 0;

      const synergy = round((bhSuccess + blFailure) / 2 - disagreeSuccess);

      interactions.push({
        factor_a: a,
        factor_b: b,
        agreement_rate: agreementRate,
        both_high_success_rate: bhSuccess,
        both_low_failure_rate: blFailure,
        disagreement_success_rate: disagreeSuccess,
        synergy_score: synergy,
      });
    }
  }

  return interactions.sort((a, b) => b.synergy_score - a.synergy_score);
}

function computeFactorByHorizon(
  recs: EvaluatedRecommendation[],
  factor: FactorName
): FactorByHorizon {
  const horizons: Horizon[] = ["short", "medium", "long"];
  const result: Record<string, { correlation: number; avg_return: number; sample: number }> = {};

  let bestCorr = -Infinity;
  let bestHz: Horizon = "medium";

  for (const hz of horizons) {
    const subset = recs.filter(
      r => r.horizon === hz && r.factor_scores[factor] != null
    );
    const scores = subset.map(r => r.factor_scores[factor]!);
    const returns = subset.map(r => r.return_pct!);

    const corr = scores.length >= 5 ? computeCorrelation(scores, returns) : 0;
    const avgRet = returns.length > 0 ? round(avg(returns)) : 0;

    result[hz] = { correlation: corr, avg_return: avgRet, sample: subset.length };

    if (Math.abs(corr) > bestCorr) {
      bestCorr = Math.abs(corr);
      bestHz = hz;
    }
  }

  return {
    factor,
    short: result.short,
    medium: result.medium,
    long: result.long,
    best_horizon: bestHz,
  };
}

function computeFactorByCallType(
  recs: EvaluatedRecommendation[],
  factor: FactorName
): FactorByCallType {
  const calls: CallType[] = ["Buy", "Hold", "Sell"];
  const result: Record<string, { avg_score_success: number; avg_score_failure: number; spread: number }> = {};

  let bestSpread = -Infinity;
  let bestCall: CallType = "Buy";

  for (const call of calls) {
    const subset = recs.filter(
      r => r.call === call && r.factor_scores[factor] != null
    );
    const successes = subset.filter(r => r.outcome === "success");
    const failures = subset.filter(r => r.outcome === "failure");

    const avgS = successes.length > 0
      ? round(avg(successes.map(r => r.factor_scores[factor]!)))
      : 0;
    const avgF = failures.length > 0
      ? round(avg(failures.map(r => r.factor_scores[factor]!)))
      : 0;
    const spread = round(avgS - avgF);

    result[call] = { avg_score_success: avgS, avg_score_failure: avgF, spread };

    if (spread > bestSpread) {
      bestSpread = spread;
      bestCall = call;
    }
  }

  return {
    factor,
    buy: result.Buy,
    hold: result.Hold,
    sell: result.Sell,
    best_call: bestCall,
  };
}

function detectFalseSignals(
  recs: EvaluatedRecommendation[]
): FalseSignal[] {
  const signals: FalseSignal[] = [];
  const highThreshold = 70;
  const lowThreshold = 30;

  for (const factor of FACTOR_NAMES) {
    const withScore = recs.filter(r => r.factor_scores[factor] != null);

    const falsePositives = withScore.filter(
      r => r.factor_scores[factor]! >= highThreshold && r.outcome === "failure"
    );

    if (falsePositives.length >= 2) {
      const tickers = countTickers(falsePositives);
      signals.push({
        factor,
        signal_type: "false_positive",
        count: falsePositives.length,
        avg_score: round(avg(falsePositives.map(r => r.factor_scores[factor]!))),
        avg_return: round(avg(falsePositives.map(r => r.return_pct!))),
        common_tickers: tickers.slice(0, 5),
        description: `${capitalize(factor)} scored high (≥${highThreshold}) but recommendation failed ${falsePositives.length} times`,
      });
    }

    const falseNegatives = withScore.filter(
      r => r.factor_scores[factor]! < lowThreshold && r.outcome === "success"
    );

    if (falseNegatives.length >= 2) {
      const tickers = countTickers(falseNegatives);
      signals.push({
        factor,
        signal_type: "false_negative",
        count: falseNegatives.length,
        avg_score: round(avg(falseNegatives.map(r => r.factor_scores[factor]!))),
        avg_return: round(avg(falseNegatives.map(r => r.return_pct!))),
        common_tickers: tickers.slice(0, 5),
        description: `${capitalize(factor)} scored low (<${lowThreshold}) but recommendation succeeded ${falseNegatives.length} times`,
      });
    }
  }

  return signals.sort((a, b) => b.count - a.count);
}

function countTickers(recs: EvaluatedRecommendation[]): string[] {
  const counts = new Map<string, number>();
  for (const r of recs) {
    counts.set(r.ticker, (counts.get(r.ticker) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([ticker]) => ticker);
}
