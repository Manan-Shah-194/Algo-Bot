// Recommendation Explainability Engine — main entry point.
// Explains WHY the recommendation engine produced its output.
// NEVER calculates new recommendations — only consumes existing scoring outputs.

import { computeScoring, type ScoringResult } from "../scoring";
import { getRecHistory, type RecHistoryEntry } from "../rec-history";
import type {
  ExplainabilityReport,
  FactorContribution,
  ScoreBreakdown,
  ReasoningNode,
  ChangeItem,
} from "./types";

export type { ExplainabilityReport, FactorContribution, ScoreBreakdown } from "./types";

const HORIZON_WEIGHTS: Record<string, Record<string, number>> = {
  short:  { technical: 0.55, fundamental: 0.05, valuation: 0.05, sentiment: 0.25, risk: 0.10 },
  medium: { technical: 0.35, fundamental: 0.25, valuation: 0.15, sentiment: 0.15, risk: 0.10 },
  long:   { technical: 0.15, fundamental: 0.40, valuation: 0.25, sentiment: 0.05, risk: 0.15 },
};

export async function explainRecommendation(ticker: string): Promise<ExplainabilityReport> {
  // Consume existing scoring output — do NOT calculate a new recommendation
  const scoring = await computeScoring(ticker);
  const history = await getRecHistory(ticker, "medium", 10);

  const medium = scoring.horizons.medium;
  const factors = scoring.factors;

  // Build factor contributions
  const factorNames = ["technical", "fundamental", "valuation", "sentiment", "risk"] as const;
  const contributions: Record<string, FactorContribution> = {};

  for (const name of factorNames) {
    const factor = factors[name];
    const weight = HORIZON_WEIGHTS.medium![name]!;
    const weighted = factor.score * weight;
    contributions[name] = {
      factor: name.charAt(0).toUpperCase() + name.slice(1),
      score: factor.score,
      weight: Math.round(weight * 100),
      weighted_contribution: Math.round(weighted * 100) / 100,
      available: factor.available,
      strengths: factor.strengths,
      weaknesses: factor.weaknesses,
      verdict: !factor.available ? "unavailable"
        : factor.score >= 65 ? "strong"
        : factor.score >= 45 ? "moderate"
        : "weak",
    };
  }

  // Score breakdowns per horizon
  const scoreBreakdowns: ScoreBreakdown[] = (["short", "medium", "long"] as const).map(h => {
    const horizon = scoring.horizons[h];
    const weights = HORIZON_WEIGHTS[h]!;
    return {
      horizon: h,
      call: horizon.call,
      total_score: horizon.combined_score,
      confidence: horizon.confidence,
      factors: factorNames.map(name => {
        const factor = factors[name];
        const w = weights[name]!;
        return {
          factor: name.charAt(0).toUpperCase() + name.slice(1),
          score: factor.score,
          weight: Math.round(w * 100),
          weighted_contribution: Math.round(factor.score * w * 100) / 100,
          available: factor.available,
          strengths: factor.strengths,
          weaknesses: factor.weaknesses,
          verdict: !factor.available ? "unavailable" as const
            : factor.score >= 65 ? "strong" as const
            : factor.score >= 45 ? "moderate" as const
            : "weak" as const,
        };
      }),
    };
  });

  // Build reasoning tree
  const reasoningTree = buildReasoningTree(scoring, contributions);

  // Top 5 reasons
  const topReasons = buildTopReasons(scoring, contributions);

  // What changed since last analysis
  const changes = buildChanges(scoring, history);

  // Strengths and weaknesses aggregation
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  for (const c of Object.values(contributions)) {
    if (c.available) {
      strengths.push(...c.strengths.slice(0, 2));
      weaknesses.push(...c.weaknesses.slice(0, 2));
    }
  }

  // Confidence explanation
  const confidenceExplanation = buildConfidenceExplanation(scoring, contributions);

  return {
    ticker,
    call: medium.call,
    score: medium.combined_score,
    confidence: medium.confidence,
    data_quality: scoring.data_quality,
    top_reasons: topReasons,
    score_breakdowns: scoreBreakdowns,
    reasoning_tree: reasoningTree,
    changes_since_last: changes,
    technical_contribution: contributions.technical!,
    fundamental_contribution: contributions.fundamental!,
    valuation_contribution: contributions.valuation!,
    sentiment_contribution: contributions.sentiment!,
    risk_contribution: contributions.risk!,
    strengths: strengths.slice(0, 8),
    weaknesses: weaknesses.slice(0, 8),
    confidence_explanation: confidenceExplanation,
    generated_at: new Date().toISOString(),
  };
}

function buildReasoningTree(
  scoring: ScoringResult,
  contributions: Record<string, FactorContribution>
): ReasoningNode {
  const medium = scoring.horizons.medium;
  return {
    label: `${medium.call} (${medium.combined_score}/100)`,
    score: medium.combined_score,
    evidence: [scoring.reasoning],
    children: Object.values(contributions).filter(c => c.available).map(c => ({
      label: `${c.factor}: ${c.score}/100`,
      score: c.score,
      evidence: [...c.strengths.map(s => `+ ${s}`), ...c.weaknesses.map(w => `- ${w}`)],
      children: [],
    })),
  };
}

function buildTopReasons(
  scoring: ScoringResult,
  contributions: Record<string, FactorContribution>
): string[] {
  const reasons: { text: string; weight: number }[] = [];
  const medium = scoring.horizons.medium;

  // Add the strongest factor
  const sorted = Object.values(contributions)
    .filter(c => c.available)
    .sort((a, b) => b.weighted_contribution - a.weighted_contribution);

  if (sorted[0]) {
    reasons.push({
      text: `${sorted[0].factor} analysis is ${sorted[0].verdict} (${sorted[0].score}/100, ${sorted[0].weight}% weight)`,
      weight: sorted[0].weighted_contribution,
    });
  }

  // Add key strengths
  for (const c of sorted) {
    for (const s of c.strengths.slice(0, 1)) {
      reasons.push({ text: `${c.factor}: ${s}`, weight: c.weighted_contribution });
    }
  }

  // Add key weaknesses
  for (const c of sorted.reverse()) {
    for (const w of c.weaknesses.slice(0, 1)) {
      reasons.push({ text: `${c.factor} concern: ${w}`, weight: 100 - c.weighted_contribution });
    }
  }

  // Add relative strength
  const rs = scoring.relative_strength;
  if (rs.classification !== "NEUTRAL") {
    reasons.push({
      text: `Relative strength: ${rs.classification.replace(/_/g, " ")} (score: ${rs.score})`,
      weight: 50,
    });
  }

  // Add market context
  reasons.push({
    text: `Market regime: ${scoring.market_context.regime.replace(/_/g, " ")} (${scoring.market_context.regime_confidence}% conf)`,
    weight: 30,
  });

  return reasons
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
    .map(r => r.text);
}

function buildChanges(scoring: ScoringResult, history: RecHistoryEntry[]): ChangeItem[] {
  if (history.length === 0) return [];
  const prev = history[0]!;
  const changes: ChangeItem[] = [];

  const medium = scoring.horizons.medium;

  if (prev.call !== medium.call) {
    changes.push({
      metric: "Recommendation",
      previous: prev.call,
      current: medium.call,
      direction: medium.combined_score > prev.combined_score ? "improved" : "worsened",
      significance: "high",
    });
  }

  const scoreDiff = medium.combined_score - prev.combined_score;
  if (Math.abs(scoreDiff) >= 3) {
    changes.push({
      metric: "Combined Score",
      previous: prev.combined_score,
      current: medium.combined_score,
      direction: scoreDiff > 0 ? "improved" : "worsened",
      significance: Math.abs(scoreDiff) > 10 ? "high" : "medium",
    });
  }

  const techDiff = scoring.factors.technical.score - (prev.technical_score ?? scoring.factors.technical.score);
  if (Math.abs(techDiff) >= 5) {
    changes.push({
      metric: "Technical Score",
      previous: prev.technical_score,
      current: scoring.factors.technical.score,
      direction: techDiff > 0 ? "improved" : "worsened",
      significance: Math.abs(techDiff) > 15 ? "high" : "medium",
    });
  }

  const fundDiff = scoring.factors.fundamental.score - (prev.fundamental_score ?? scoring.factors.fundamental.score);
  if (Math.abs(fundDiff) >= 5) {
    changes.push({
      metric: "Fundamental Score",
      previous: prev.fundamental_score,
      current: scoring.factors.fundamental.score,
      direction: fundDiff > 0 ? "improved" : "worsened",
      significance: Math.abs(fundDiff) > 15 ? "high" : "medium",
    });
  }

  return changes;
}

function buildConfidenceExplanation(
  scoring: ScoringResult,
  contributions: Record<string, FactorContribution>
): string {
  const parts: string[] = [];
  const dq = scoring.data_quality;
  const confidence = scoring.horizons.medium.confidence;

  if (dq >= 80) parts.push(`Data quality is high (${dq}%) — all factors available.`);
  else if (dq >= 60) parts.push(`Data quality is adequate (${dq}%).`);
  else parts.push(`Data quality is low (${dq}%) — some factors missing, reducing confidence.`);

  const unavailable = Object.values(contributions).filter(c => !c.available);
  if (unavailable.length > 0) {
    parts.push(`Missing data: ${unavailable.map(u => u.factor).join(", ")}.`);
  }

  const agreement = Object.values(contributions)
    .filter(c => c.available)
    .every(c => {
      const call = scoring.horizons.medium.call;
      return (call === "Buy" && c.score >= 55) || (call === "Sell" && c.score <= 45) || call === "Hold";
    });

  if (agreement) {
    parts.push("All available factors agree with the recommendation — high conviction.");
  } else {
    parts.push("Some factors disagree — conviction is tempered by mixed signals.");
  }

  parts.push(`Overall confidence: ${confidence}%.`);

  return parts.join(" ");
}
