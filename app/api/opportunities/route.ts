import { NextRequest, NextResponse } from "next/server";
import { computeScoring, type ScoringResult } from "@/lib/scoring";
import {
  assessOpportunityWithEligibility,
  checkEligibility,
  type OpportunityResult,
  type EligibilityFilter,
  DEFAULT_ELIGIBILITY,
} from "@/lib/opportunities";
import { getUniverse, type UniverseSource } from "@/lib/universe";
import { detectMarketRegime } from "@/lib/regime";
import { recordRecHistory } from "@/lib/rec-history";
import { recordSignal } from "@/lib/alerts";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONCURRENCY = 4;

async function runWithConcurrency<T>(
  items: string[],
  fn: (item: string) => Promise<T>,
  limit: number
): Promise<PromiseSettledResult<T>[]> {
  const results: PromiseSettledResult<T>[] = new Array(items.length);
  let idx = 0;

  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = { status: "fulfilled", value: await fn(items[i]!) };
      } catch (e: any) {
        results[i] = { status: "rejected", reason: e };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

function parseEligibilityFilter(params: URLSearchParams): EligibilityFilter {
  return {
    min_data_quality: parseInt(params.get("minDataQuality") || String(DEFAULT_ELIGIBILITY.min_data_quality), 10),
    require_fundamentals: params.get("requireFundamentals") === "true",
    require_financials: params.get("requireFinancials") === "true",
    min_market_cap: params.has("minMarketCap") ? parseInt(params.get("minMarketCap")!, 10) : null,
    min_avg_volume: params.has("minAvgVolume") ? parseInt(params.get("minAvgVolume")!, 10) : null,
  };
}

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const params = new URL(req.url).searchParams;
  const universeParam = (params.get("universe") || "all") as UniverseSource;
  const sector = params.get("sector")?.toLowerCase();
  const minScore = parseInt(params.get("minScore") || "0", 10);
  const classFilter = params.get("classification");
  const limit = Math.min(parseInt(params.get("limit") || "50", 10), 100);
  const eligibilityFilter = parseEligibilityFilter(params);

  try {
    const [tickers, regime] = await Promise.all([
      getUniverse(universeParam),
      detectMarketRegime().catch(() => ({
        regime: "SIDEWAYS" as const,
        confidence: 20,
        trend_direction: "flat" as const,
        trend_strength: "weak" as const,
        volatility_state: "normal" as const,
        evidence: ["Regime detection unavailable"],
      })),
    ]);

    if (!tickers.length) {
      return NextResponse.json({ error: "No stocks found in selected universe." }, { status: 400 });
    }

    const failed: string[] = [];
    const opportunities: OpportunityResult[] = [];
    let filteredOut = 0;

    const results = await runWithConcurrency(
      tickers,
      async (ticker) => {
        const scoring = await computeScoring(ticker);
        const rec = {
          ticker: scoring.ticker,
          call: scoring.horizons.medium.call,
          confidence: scoring.horizons.medium.confidence,
          combined_score: scoring.horizons.medium.combined_score,
          technical_score: scoring.factors.technical.score,
          sentiment_score: scoring.factors.sentiment.score,
          reasoning: scoring.reasoning,
          details: scoring.details,
          factors: scoring.factors,
          horizons: scoring.horizons,
          data_quality: scoring.data_quality,
        };
        await Promise.allSettled([recordSignal(rec as any), recordRecHistory(rec as any)]);
        return { scoring };
      },
      CONCURRENCY
    );

    for (let i = 0; i < results.length; i++) {
      const r = results[i]!;
      if (r.status === "fulfilled") {
        const { opportunity, eligibility } = assessOpportunityWithEligibility(
          r.value.scoring,
          eligibilityFilter
        );
        if (eligibility.eligible) {
          opportunities.push(opportunity);
        } else {
          filteredOut++;
        }
      } else {
        failed.push(tickers[i]!);
      }
    }

    // Apply additional response filters
    let filtered = opportunities;

    if (minScore > 0) {
      filtered = filtered.filter(o => o.opportunity_score >= minScore);
    }

    if (classFilter) {
      filtered = filtered.filter(o => o.classification === classFilter.toUpperCase());
    }

    // Sort by opportunity score descending
    filtered.sort((a, b) => b.opportunity_score - a.opportunity_score);
    filtered = filtered.slice(0, limit);

    return NextResponse.json({
      opportunities: filtered,
      meta: {
        scanned: tickers.length,
        successful: opportunities.length + filteredOut,
        eligible: opportunities.length,
        filtered_out: filteredOut,
        failed_tickers: failed,
        eligibility_filter: eligibilityFilter,
        market_regime: {
          regime: regime.regime,
          confidence: regime.confidence,
          evidence: regime.evidence,
        },
        generated_at: new Date().toISOString(),
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
