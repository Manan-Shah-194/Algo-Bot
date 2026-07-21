// Research Workspace — section builders. Each function extracts a section
// from a ScoringResult + supplementary data. No recalculation.

import type { ScoringResult } from "../scoring";
import type { Fundamentals } from "../data-providers";
import type { TradePlan } from "../trade-types";
import type {
  BusinessOverview,
  CompetitivePosition,
  FundamentalAnalysis,
  TechnicalAnalysis,
  ValuationAnalysis,
  RiskAnalysis,
  OpportunityAnalysis,
  TradePlanSection,
  ExitStrategy,
  NewsSummary,
  InvestmentSummary,
} from "./types";

export function buildBusinessOverview(
  fund: Fundamentals | null
): BusinessOverview {
  return {
    name: fund?.name ?? "Unknown",
    sector: fund?.sector ?? null,
    industry: fund?.industry ?? null,
    summary: fund?.summary ?? null,
    country: null,
    employees: fund?.employees ?? null,
    market_cap: fund?.market_cap ?? null,
    website: fund?.website ?? null,
  };
}

export function buildCompetitivePosition(r: ScoringResult): CompetitivePosition {
  const fd = r.fundamental_details;
  return {
    strengths: r.factors.fundamental.strengths,
    weaknesses: r.factors.fundamental.weaknesses,
    rs_classification: r.relative_strength.classification,
    rs_score: r.relative_strength.score,
    business_quality_score: fd?.business_quality.score ?? 0,
    business_quality_available: fd?.business_quality.available ?? false,
  };
}

export function buildFundamentalAnalysis(r: ScoringResult): FundamentalAnalysis {
  const fd = r.fundamental_details;
  if (!fd) {
    return {
      overall_score: 0,
      available: false,
      sub_scores: {
        business_growth: { score: 0, available: false, strengths: [], weaknesses: [] },
        profitability: { score: 0, available: false, strengths: [], weaknesses: [] },
        balance_sheet: { score: 0, available: false, strengths: [], weaknesses: [] },
        earnings_quality: { score: 0, available: false, strengths: [], weaknesses: [] },
        consistency: { score: 0, available: false, strengths: [], weaknesses: [] },
        business_quality: { score: 0, available: false, strengths: [], weaknesses: [] },
      },
    };
  }

  return {
    overall_score: fd.overall.score,
    available: fd.overall.available,
    sub_scores: {
      business_growth: { score: fd.business_growth.score, available: fd.business_growth.available, strengths: fd.business_growth.strengths, weaknesses: fd.business_growth.weaknesses },
      profitability: { score: fd.profitability.score, available: fd.profitability.available, strengths: fd.profitability.strengths, weaknesses: fd.profitability.weaknesses },
      balance_sheet: { score: fd.balance_sheet.score, available: fd.balance_sheet.available, strengths: fd.balance_sheet.strengths, weaknesses: fd.balance_sheet.weaknesses },
      earnings_quality: { score: fd.earnings_quality.score, available: fd.earnings_quality.available, strengths: fd.earnings_quality.strengths, weaknesses: fd.earnings_quality.weaknesses },
      consistency: { score: fd.consistency.score, available: fd.consistency.available, strengths: fd.consistency.strengths, weaknesses: fd.consistency.weaknesses },
      business_quality: { score: fd.business_quality.score, available: fd.business_quality.available, strengths: fd.business_quality.strengths, weaknesses: fd.business_quality.weaknesses },
    },
  };
}

export function buildTechnicalAnalysis(r: ScoringResult): TechnicalAnalysis {
  const td = r.technical_details;
  const er = r.entry_readiness;

  return {
    trend_score: td.trend_score,
    momentum_score: td.momentum_score,
    trend_strength_score: td.trend_strength_score,
    volume_score: td.volume_score,
    volatility_score: td.volatility_score,
    support_resistance_score: td.support_resistance_score,
    overall_score: r.factors.technical.score,
    rs_score: r.relative_strength.score,
    rs_classification: r.relative_strength.classification,
    regime: r.market_context.regime,
    regime_confidence: r.market_context.regime_confidence,
    entry_readiness: er ? {
      entry_score: er.entry_score,
      entry_bias: er.entry_bias,
      confidence: er.confidence,
      explanation: er.explanation,
      strengths: er.strengths,
      concerns: er.concerns,
    } : null,
    strengths: r.factors.technical.strengths,
    weaknesses: r.factors.technical.weaknesses,
  };
}

export function buildValuationAnalysis(
  r: ScoringResult,
  fund: Fundamentals | null
): ValuationAnalysis {
  const pe = fund?.pe_trailing ?? null;
  const earnings_yield = pe != null && pe > 0 ? Math.round((1 / pe) * 10000) / 100 : null;

  return {
    score: r.factors.valuation.score,
    available: r.factors.valuation.available,
    pe_trailing: fund?.pe_trailing ?? null,
    pe_forward: fund?.pe_forward ?? null,
    price_to_book: fund?.price_to_book ?? null,
    peg_ratio: null,
    earnings_yield,
    dividend_yield: fund?.dividend_yield ?? null,
    strengths: r.factors.valuation.strengths,
    weaknesses: r.factors.valuation.weaknesses,
  };
}

export function buildRiskAnalysis(r: ScoringResult): RiskAnalysis {
  return {
    score: r.factors.risk.score,
    available: r.factors.risk.available,
    beta: null, // beta from fundamentals if available
    volatility_score: r.technical_details.volatility_score,
    max_drawdown_pct: null,
    strengths: r.factors.risk.strengths,
    weaknesses: r.factors.risk.weaknesses,
  };
}

export function buildOpportunityAnalysis(
  opportunityResult: { opportunity_score: number; classification: string; categories: { type: string; confidence: number }[]; strengths: string[]; concerns: string[] }
): OpportunityAnalysis {
  return {
    opportunity_score: opportunityResult.opportunity_score,
    classification: opportunityResult.classification,
    categories: opportunityResult.categories,
    strengths: opportunityResult.strengths,
    concerns: opportunityResult.concerns,
  };
}

export function buildTradePlanSection(tp: TradePlan | null): TradePlanSection {
  if (!tp) {
    return {
      available: false,
      entry_zone: null,
      stop_loss: null,
      targets: [],
      risk_reward_ratio: null,
      holding_horizon: null,
      confidence: null,
      strengths: [],
      concerns: [],
    };
  }

  return {
    available: true,
    entry_zone: tp.entry_zone,
    stop_loss: tp.stop_loss,
    targets: tp.targets,
    risk_reward_ratio: tp.risk_reward_ratio,
    holding_horizon: tp.holding_horizon,
    confidence: tp.confidence,
    strengths: tp.strengths,
    concerns: tp.concerns,
  };
}

export function buildExitStrategy(
  exitReview: { classification: string; trend: string; reasons: string[]; risks: string[]; what_changed: string[]; what_would_improve: string[]; thesis_invalidated: boolean } | null
): ExitStrategy {
  if (!exitReview) {
    return {
      available: false,
      classification: null,
      trend: null,
      reasons: [],
      risks: [],
      what_changed: [],
      what_would_improve: [],
      thesis_invalidated: false,
    };
  }

  return {
    available: true,
    classification: exitReview.classification,
    trend: exitReview.trend,
    reasons: exitReview.reasons,
    risks: exitReview.risks,
    what_changed: exitReview.what_changed,
    what_would_improve: exitReview.what_would_improve,
    thesis_invalidated: exitReview.thesis_invalidated,
  };
}

export function buildNewsSummary(r: ScoringResult): NewsSummary {
  const d = r.details;
  const total = d.positive + d.negative + d.neutral;
  return {
    headline_count: d.news_count,
    sentiment_label: d.sentiment_label,
    positive_pct: total > 0 ? Math.round((d.positive / total) * 100) : 0,
    negative_pct: total > 0 ? Math.round((d.negative / total) * 100) : 0,
    neutral_pct: total > 0 ? Math.round((d.neutral / total) * 100) : 0,
    news_count: d.news_count,
  };
}

export function buildInvestmentSummary(r: ScoringResult): InvestmentSummary {
  const allStrengths: string[] = [];
  const allRisks: string[] = [];

  for (const key of Object.keys(r.factors) as (keyof typeof r.factors)[]) {
    const f = r.factors[key];
    if (f.available) {
      allStrengths.push(...f.strengths);
      allRisks.push(...f.weaknesses);
    }
  }

  const mediumScore = r.horizons.medium.combined_score;
  const conviction: "HIGH" | "MODERATE" | "LOW" =
    mediumScore >= 70 && r.horizons.medium.confidence >= 60 ? "HIGH" :
    mediumScore >= 50 && r.horizons.medium.confidence >= 40 ? "MODERATE" :
    "LOW";

  return {
    ticker: r.ticker,
    short_term: { call: r.horizons.short.call, score: r.horizons.short.combined_score, confidence: r.horizons.short.confidence },
    medium_term: { call: r.horizons.medium.call, score: r.horizons.medium.combined_score, confidence: r.horizons.medium.confidence },
    long_term: { call: r.horizons.long.call, score: r.horizons.long.combined_score, confidence: r.horizons.long.confidence },
    overall_conviction: conviction,
    key_strengths: allStrengths.slice(0, 6),
    key_risks: allRisks.slice(0, 6),
    data_quality: r.data_quality,
  };
}
