import { NextRequest, NextResponse } from "next/server";
import { fetchGeneralMarketNews, fetchTickerNews } from "@/lib/news";
import { scoreSentiment } from "@/lib/sentiment";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const ticker = new URL(req.url).searchParams.get("ticker")?.toUpperCase().trim();

  if (ticker) {
    const [tickerNews, general] = await Promise.all([
      fetchTickerNews(ticker),
      fetchGeneralMarketNews(),
    ]);

    let sentiment = null;
    try {
      sentiment = await scoreSentiment(tickerNews.slice(0, 20));
    } catch (e: any) {
      sentiment = { error: String(e?.message || e) };
    }

    return NextResponse.json({ ticker, tickerNews, sentiment, general });
  }

  return NextResponse.json(await fetchGeneralMarketNews());
}
