import { getUniverse } from "@/lib/universe";
import { fetchHistoryOHLCV } from "@/lib/markets";
import { sma } from "@/lib/indicators";
import { fetchQuote } from "@/lib/markets";
import { requireApproved } from "@/lib/api-auth";

export const maxDuration = 300; // 5 min for large universes

export interface MACrossoverEntry {
  ticker: string;
  name: string;
  ltp: number;
  change_pct: number;
  sma20: number | null;
  sma50: number | null;
  sma100: number | null;
  sma200: number | null;
  dist_20: number | null;
  dist_50: number | null;
  dist_100: number | null;
  dist_200: number | null;
  crossed_20: "above" | "below" | null;
  crossed_50: "above" | "below" | null;
  crossed_100: "above" | "below" | null;
  crossed_200: "above" | "below" | null;
  recently_crossed_20: boolean;
  recently_crossed_50: boolean;
  recently_crossed_100: boolean;
  recently_crossed_200: boolean;
}

function detectRecentCross(closes: number[], period: number, lookback = 5): "above" | "below" | null {
  if (closes.length < period + lookback) return null;
  const current = closes[closes.length - 1]!;
  const smaArr: number[] = [];
  for (let i = lookback; i >= 0; i--) {
    const slice = closes.slice(0, closes.length - i);
    const val = sma(slice, period);
    if (val != null) smaArr.push(val);
  }
  if (smaArr.length < 2) return null;

  const pricesWindow = closes.slice(-(lookback + 1));
  const currentAbove = current > smaArr[smaArr.length - 1]!;

  for (let i = 0; i < Math.min(pricesWindow.length - 1, smaArr.length - 1); i++) {
    const wasAbove = pricesWindow[i]! > smaArr[i]!;
    if (currentAbove && !wasAbove) return "above";
    if (!currentAbove && wasAbove) return "below";
  }
  return null;
}

async function processOneTicker(ticker: string): Promise<MACrossoverEntry | null> {
  const [bars, quote] = await Promise.all([
    fetchHistoryOHLCV(ticker).catch(() => []),
    fetchQuote(ticker).catch(() => null),
  ]);
  if (bars.length < 20) return null;

  const closes = bars.map((b) => b.close);
  const price = closes[closes.length - 1]!;

  const sma20Val = sma(closes, 20);
  const sma50Val = sma(closes, 50);
  const sma100Val = sma(closes, 100);
  const sma200Val = sma(closes, 200);

  const dist = (maVal: number | null) =>
    maVal != null ? Math.round(((price - maVal) / maVal) * 10000) / 100 : null;

  const cross20 = detectRecentCross(closes, 20);
  const cross50 = detectRecentCross(closes, 50);
  const cross100 = detectRecentCross(closes, 100);
  const cross200 = detectRecentCross(closes, 200);

  return {
    ticker: ticker.toUpperCase(),
    name: quote?.name || ticker.toUpperCase(),
    ltp: quote?.ltp ?? price,
    change_pct: quote ? ((quote.ltp - quote.prev_close) / quote.prev_close) * 100 : 0,
    sma20: sma20Val ? Math.round(sma20Val * 100) / 100 : null,
    sma50: sma50Val ? Math.round(sma50Val * 100) / 100 : null,
    sma100: sma100Val ? Math.round(sma100Val * 100) / 100 : null,
    sma200: sma200Val ? Math.round(sma200Val * 100) / 100 : null,
    dist_20: dist(sma20Val),
    dist_50: dist(sma50Val),
    dist_100: dist(sma100Val),
    dist_200: dist(sma200Val),
    crossed_20: cross20,
    crossed_50: cross50,
    crossed_100: cross100,
    crossed_200: cross200,
    recently_crossed_20: cross20 != null,
    recently_crossed_50: cross50 != null,
    recently_crossed_100: cross100 != null,
    recently_crossed_200: cross200 != null,
  };
}

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const singleTicker = searchParams.get("ticker");
  const universe = searchParams.get("universe") || "nifty50";
  const stream = searchParams.get("stream") === "1";

  try {
    if (singleTicker) {
      const result = await processOneTicker(singleTicker.toUpperCase());
      if (!result) return Response.json({ error: "No data" }, { status: 404 });
      return Response.json(result);
    }

    const tickers = await getUniverse(universe as any);
    const isLarge = tickers.length > 100;
    const CONCURRENCY = isLarge ? 10 : 4;

    if (stream) {
      // Stream NDJSON for large universes — results arrive as they're processed
      const encoder = new TextEncoder();
      const readable = new ReadableStream({
        async start(controller) {
          // Send total count first
          controller.enqueue(
            encoder.encode(JSON.stringify({ type: "meta", total: tickers.length, universe }) + "\n")
          );

          let done = 0;
          for (let i = 0; i < tickers.length; i += CONCURRENCY) {
            const batch = tickers.slice(i, i + CONCURRENCY);
            const settled = await Promise.allSettled(
              batch.map((t) => processOneTicker(t))
            );
            for (const s of settled) {
              done++;
              if (s.status === "fulfilled" && s.value) {
                controller.enqueue(
                  encoder.encode(JSON.stringify({ type: "result", data: s.value, done, total: tickers.length }) + "\n")
                );
              } else {
                controller.enqueue(
                  encoder.encode(JSON.stringify({ type: "progress", done, total: tickers.length }) + "\n")
                );
              }
            }
          }

          controller.enqueue(
            encoder.encode(JSON.stringify({ type: "done", done, total: tickers.length }) + "\n")
          );
          controller.close();
        },
      });

      return new Response(readable, {
        headers: {
          "Content-Type": "application/x-ndjson",
          "Transfer-Encoding": "chunked",
          "Cache-Control": "no-cache",
        },
      });
    }

    // Non-streaming mode for smaller universes
    const results: MACrossoverEntry[] = [];
    for (let i = 0; i < tickers.length; i += CONCURRENCY) {
      const batch = tickers.slice(i, i + CONCURRENCY);
      const settled = await Promise.allSettled(
        batch.map((t) => processOneTicker(t))
      );
      for (const s of settled) {
        if (s.status === "fulfilled" && s.value) results.push(s.value);
      }
    }

    return Response.json({ results, universe, count: results.length });
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
