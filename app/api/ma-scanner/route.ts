import { NextRequest } from "next/server";
import { getUniverse, type UniverseSource } from "@/lib/universe";
import { requireApproved } from "@/lib/api-auth";
import {
  processMATicker,
  scanMAUniverseChunk,
  type MACrossoverEntry,
} from "@/lib/ma-scanner";

export type { MACrossoverEntry };
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const singleTicker = searchParams.get("ticker");
  const universe = (searchParams.get("universe") || "nifty50") as UniverseSource;
  const stream = searchParams.get("stream") === "1";
  const hasOffset = searchParams.has("offset");
  const offset = Number(searchParams.get("offset") || 0);
  const limit = Number(searchParams.get("limit") || 25);

  try {
    if (singleTicker) {
      const result = await processMATicker(singleTicker, true);
      if (!result) return Response.json({ error: "Not enough price history for MA analysis" }, { status: 404 });
      return Response.json(result);
    }

    if (hasOffset) {
      const chunk = await scanMAUniverseChunk(universe, offset, limit, req.signal);
      return Response.json(chunk);
    }

    const tickers = await getUniverse(universe);
    const isLarge = tickers.length > 100;
    const CONCURRENCY = isLarge ? 10 : 5;

    if (stream) {
      const encoder = new TextEncoder();
      const readable = new ReadableStream({
        async start(controller) {
          controller.enqueue(
            encoder.encode(JSON.stringify({ type: "meta", total: tickers.length, universe }) + "\n")
          );

          let done = 0;
          for (let i = 0; i < tickers.length; i += CONCURRENCY) {
            const batch = tickers.slice(i, i + CONCURRENCY);
            const settled = await Promise.allSettled(
              batch.map((t) => processMATicker(t, false))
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

    const results: MACrossoverEntry[] = [];
    for (let i = 0; i < tickers.length; i += CONCURRENCY) {
      const batch = tickers.slice(i, i + CONCURRENCY);
      const settled = await Promise.allSettled(
        batch.map((t) => processMATicker(t, false))
      );
      for (const s of settled) {
        if (s.status === "fulfilled" && s.value) results.push(s.value);
      }
    }

    return Response.json({ results, universe, count: results.length });
  } catch (e: any) {
    if (e?.name === "AbortError") return new Response(null, { status: 499 });
    return Response.json({ error: e.message }, { status: 500 });
  }
}
