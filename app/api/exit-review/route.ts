import { NextRequest, NextResponse } from "next/server";
import { all } from "@/lib/db";
import { computeScoring } from "@/lib/scoring";
import { assessExitReview, type ExitReviewResult } from "@/lib/exit-review";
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

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const holdings = await all<{ ticker: string }>(
      "SELECT DISTINCT ticker FROM holdings WHERE quantity > 0 AND user_id = ? ORDER BY ticker",
      [auth.userId]
    );

    if (!holdings.length) {
      return NextResponse.json({ error: "No holdings found." }, { status: 400 });
    }

    const tickers = holdings.map(h => h.ticker);
    const regime = await detectMarketRegime().catch(() => ({
      regime: "SIDEWAYS" as const,
      confidence: 20,
      trend_direction: "flat" as const,
      trend_strength: "weak" as const,
      volatility_state: "normal" as const,
      evidence: ["Regime detection unavailable"],
    }));

    const reviews: ExitReviewResult[] = [];
    const failed: string[] = [];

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
        return assessExitReview(ticker, scoring);
      },
      CONCURRENCY
    );

    for (let i = 0; i < results.length; i++) {
      const r = results[i]!;
      if (r.status === "fulfilled") {
        reviews.push(r.value);
      } else {
        failed.push(tickers[i]!);
      }
    }

    // Sort by severity: EXIT_REVIEW first, then REDUCE, WATCH, HOLD
    const ORDER: Record<string, number> = {
      EXIT_REVIEW: 0, REDUCE_REVIEW: 1, WATCH_CLOSELY: 2, HOLD: 3,
    };
    reviews.sort((a, b) => (ORDER[a.classification] ?? 4) - (ORDER[b.classification] ?? 4));

    return NextResponse.json({
      reviews,
      meta: {
        scanned: tickers.length,
        successful: reviews.length,
        failed_tickers: failed,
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
