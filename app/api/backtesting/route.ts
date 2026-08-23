import { NextRequest, NextResponse } from "next/server";
import { getProvider, type OHLCVBar } from "@/lib/data-providers";
import { runFullBacktest, type BacktestResult } from "@/lib/backtesting";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONCURRENCY = 2;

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
  const authError = await requireApproved(); if (authError) return authError;
  const params = new URL(req.url).searchParams;
  const tickersParam = params.get("tickers");

  if (!tickersParam) {
    return NextResponse.json({ error: "tickers parameter required (comma-separated)" }, { status: 400 });
  }

  const tickers = tickersParam.split(",").map(t => t.trim().toUpperCase()).filter(Boolean).slice(0, 10);

  if (tickers.length === 0) {
    return NextResponse.json({ error: "No valid tickers provided" }, { status: 400 });
  }

  try {
    const provider = getProvider();
    const niftyBars = await provider.getHistoryOHLCV("NIFTY", "2y").catch(() => [] as OHLCVBar[]);

    const failed: string[] = [];
    const results: BacktestResult[] = [];

    const settled = await runWithConcurrency(
      tickers,
      async (ticker) => {
        const bars = await provider.getHistoryOHLCV(ticker, "2y");
        return runFullBacktest(ticker, bars, niftyBars.length > 0 ? niftyBars : null);
      },
      CONCURRENCY
    );

    for (let i = 0; i < settled.length; i++) {
      const r = settled[i]!;
      if (r.status === "fulfilled") {
        results.push(r.value);
      } else {
        failed.push(tickers[i]!);
      }
    }

    return NextResponse.json({
      results,
      meta: {
        requested: tickers.length,
        successful: results.length,
        failed_tickers: failed,
        nifty_available: niftyBars.length > 0,
        generated_at: new Date().toISOString(),
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
