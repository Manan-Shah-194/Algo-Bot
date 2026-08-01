// Consolidation 2: Unified Stock Discovery Engine
// Merges Recommendations + Opportunities Scanner into a single discovery pipeline.

import { computeScoring, type ScoringResult } from "@/lib/scoring";
import { assessOpportunity, type OpportunityResult } from "@/lib/opportunities";
import { getUniverse, type UniverseSource } from "@/lib/universe";
import { getProvider } from "@/lib/data-providers";
import { cached } from "@/lib/cache";

// ── Types ───────────────────────────────────────────────────────────────────

export interface DiscoveryResult {
  ticker: string;
  exchange: string;
  ltp: number;
  change_pct: number;
  // Scores
  recommendation_score: number; // 0-100
  opportunity_score: number; // 0-100
  entry_readiness_score: number; // 0-100
  unified_score: number; // weighted blend
  // Classifications
  call: "Buy" | "Hold" | "Sell";
  confidence: number;
  opportunity_type: string | null; // STRONG_BUY_CANDIDATE, BREAKOUT_CONFIRMED, etc.
  entry_readiness: string | null; // STRONG_ENTRY, FAVORABLE, NEUTRAL, etc.
  // Factors
  factors: {
    technical: number;
    fundamental: number;
    valuation: number;
    sentiment: number;
    risk: number;
  };
  // Trade info
  best_entry_low: number | null;
  best_entry_high: number | null;
  stop_loss: number | null;
  target: number | null;
  risk_reward: number | null;
  sector: string | null;
}

export interface DiscoveryFilters {
  universe: string; // nifty50, nifty_next50, midcap, all, etc.
  score_min?: number;
  score_max?: number;
  call?: string[]; // ["Buy", "Hold", "Sell"]
  opportunity_type?: string[];
  entry_readiness?: string[];
  rr_min?: number;
  sector?: string[];
}

// ── Constants ───────────────────────────────────────────────────────────────

const DISCOVERY_TTL = 15 * 60 * 1000; // 15 minutes
const BATCH_SIZE = 10;

const UNIFIED_WEIGHTS = {
  recommendation: 0.40,
  opportunity: 0.30,
  entry_readiness: 0.30,
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function buildDiscoveryResult(
  scoring: ScoringResult,
  opportunity: OpportunityResult,
  ltp: number,
  changePct: number,
): DiscoveryResult {
  const medium = scoring.horizons.medium;
  const entryScore = scoring.entry_readiness?.entry_score ?? 50;
  const entryBias = scoring.entry_readiness?.entry_bias ?? null;

  const unified = clamp(
    medium.combined_score * UNIFIED_WEIGHTS.recommendation +
    opportunity.opportunity_score * UNIFIED_WEIGHTS.opportunity +
    entryScore * UNIFIED_WEIGHTS.entry_readiness
  );

  const tradePlan = opportunity.trade_plan;

  return {
    ticker: scoring.ticker,
    exchange: "NSE",
    ltp,
    change_pct: changePct,

    recommendation_score: medium.combined_score,
    opportunity_score: opportunity.opportunity_score,
    entry_readiness_score: entryScore,
    unified_score: unified,

    call: medium.call,
    confidence: medium.confidence,
    opportunity_type: opportunity.classification,
    entry_readiness: entryBias,

    factors: {
      technical: scoring.factors.technical.score,
      fundamental: scoring.factors.fundamental.score,
      valuation: scoring.factors.valuation.score,
      sentiment: scoring.factors.sentiment.score,
      risk: scoring.factors.risk.score,
    },

    best_entry_low: tradePlan?.entry_zone?.low ?? null,
    best_entry_high: tradePlan?.entry_zone?.high ?? null,
    stop_loss: tradePlan?.stop_loss?.price ?? null,
    target: tradePlan?.targets?.[0]?.price ?? null,
    risk_reward: tradePlan?.risk_reward_ratio ?? null,
    sector: opportunity.sector ?? null,
  };
}

// ── Process a single ticker ─────────────────────────────────────────────────

async function processTicker(ticker: string): Promise<DiscoveryResult> {
  const provider = getProvider();

  const [scoring, quote] = await Promise.all([
    computeScoring(ticker),
    provider.getQuote(ticker).catch(() => null),
  ]);

  const opportunity = assessOpportunity(scoring);
  const ltp = quote?.ltp ?? 0;
  const changePct = quote?.change_pct ?? 0;

  return buildDiscoveryResult(scoring, opportunity, ltp, changePct);
}

// ── Apply filters ───────────────────────────────────────────────────────────

function applyFilters(results: DiscoveryResult[], filters: DiscoveryFilters): DiscoveryResult[] {
  let filtered = results;

  if (filters.score_min != null) {
    filtered = filtered.filter(r => r.unified_score >= filters.score_min!);
  }
  if (filters.score_max != null) {
    filtered = filtered.filter(r => r.unified_score <= filters.score_max!);
  }
  if (filters.call && filters.call.length > 0) {
    const callSet = new Set(filters.call.map(c => c.trim()));
    filtered = filtered.filter(r => callSet.has(r.call));
  }
  if (filters.opportunity_type && filters.opportunity_type.length > 0) {
    const typeSet = new Set(filters.opportunity_type);
    filtered = filtered.filter(r => r.opportunity_type != null && typeSet.has(r.opportunity_type));
  }
  if (filters.entry_readiness && filters.entry_readiness.length > 0) {
    const erSet = new Set(filters.entry_readiness);
    filtered = filtered.filter(r => r.entry_readiness != null && erSet.has(r.entry_readiness));
  }
  if (filters.rr_min != null) {
    filtered = filtered.filter(r => r.risk_reward != null && r.risk_reward >= filters.rr_min!);
  }
  if (filters.sector && filters.sector.length > 0) {
    const sectorSet = new Set(filters.sector.map(s => s.toLowerCase()));
    filtered = filtered.filter(r => r.sector != null && sectorSet.has(r.sector.toLowerCase()));
  }

  return filtered;
}

// ── Main Discovery Function ─────────────────────────────────────────────────

export async function discoverStocks(filters: DiscoveryFilters): Promise<DiscoveryResult[]> {
  const cacheKey = `discovery:${filters.universe}`;

  // Cache the raw (unfiltered) results per universe
  const allResults = await cached<DiscoveryResult[]>(cacheKey, DISCOVERY_TTL, async () => {
    const source = filters.universe as UniverseSource;
    const tickers = await getUniverse(source);

    if (!tickers.length) return [];

    const results: DiscoveryResult[] = [];

    // Process in batches of BATCH_SIZE with Promise.allSettled
    for (let i = 0; i < tickers.length; i += BATCH_SIZE) {
      const batch = tickers.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(
        batch.map(ticker => processTicker(ticker))
      );

      for (const result of settled) {
        if (result.status === "fulfilled") {
          results.push(result.value);
        }
        // Skip rejected — stock simply won't appear in results
      }
    }

    // Sort by unified_score descending
    results.sort((a, b) => b.unified_score - a.unified_score);
    return results;
  });

  // Apply user filters on top of cached results
  return applyFilters(allResults, filters);
}
