import { NextRequest, NextResponse } from "next/server";
import { getRecommendation } from "@/lib/recommend";
import { recordSignal } from "@/lib/alerts";
import { recordRecHistory } from "@/lib/rec-history";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const params = new URL(req.url).searchParams;
  const ticker = params.get("ticker")?.toUpperCase().trim();
  const universe = params.get("universe");

  if (ticker) {
    try {
      const rec = await getRecommendation(ticker);
      // Await both writes so they are not dropped when the serverless runtime
      // terminates after the response is sent (fire-and-forget is unreliable in Vercel).
      await Promise.allSettled([recordSignal(rec), recordRecHistory(rec)]);
      return NextResponse.json(rec);
    } catch (e: any) {
      return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
    }
  }

  const { getUniverse } = await import("@/lib/universe");
  type US = Parameters<typeof getUniverse>[0];
  const validSources = new Set(["watchlist", "holdings", "nifty50", "nifty_next50", "midcap", "nse_liquid", "all"]);
  const source = validSources.has(universe || "") ? (universe as US) : "watchlist";

  const tickers = await getUniverse(source);
  if (!tickers.length) {
    return NextResponse.json({ error: `No stocks found for universe "${source}".` }, { status: 400 });
  }

  const results = await Promise.allSettled(tickers.map((t) => getRecommendation(t)));

  const recommendations = results.map((r, i) =>
    r.status === "fulfilled"
      ? r.value
      : { ticker: tickers[i], error: String((r as PromiseRejectedResult).reason?.message || r.reason) }
  );

  const validRecs = recommendations.filter((r) => !("error" in r) || !(r as any).error);
  await Promise.allSettled(
    validRecs.flatMap((r) => [recordSignal(r as any), recordRecHistory(r as any)])
  );

  return NextResponse.json(recommendations);
}
