import { computeScoring, type ScoringResult, type Horizon } from "./scoring";
import type { Recommendation } from "./types";

export type { ScoringResult, Horizon, Recommendation };
export { computeScoring };

export async function getRecommendation(ticker: string): Promise<Recommendation> {
  const result = await computeScoring(ticker);
  const medium = result.horizons.medium;

  return {
    ticker: result.ticker,
    call: medium.call,
    confidence: medium.confidence,
    combined_score: medium.combined_score,
    technical_score: result.factors.technical.score,
    sentiment_score: result.factors.sentiment.score,
    reasoning: result.reasoning,
    details: result.details,
    factors: result.factors,
    horizons: result.horizons,
    data_quality: result.data_quality,
    technical_details: result.technical_details,
    market_context: result.market_context,
    relative_strength: result.relative_strength,
  };
}
