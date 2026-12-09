import { NextRequest, NextResponse } from "next/server";
import { scanShortMarket, scanShortTicker, scanShortUniverse } from "@/lib/short-selling";
import { requireApproved } from "@/lib/api-auth";
import type { UniverseSource } from "@/lib/universe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_UNIVERSES = new Set<UniverseSource>([
  "fno", "nifty50", "nifty_next50", "midcap", "midcap100", "smallcap100",
  "banknifty", "bse_sensex", "bse100", "all_bse", "watchlist", "holdings", "all_nse", "all",
]);

export async function GET(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;

  const params = req.nextUrl.searchParams;
  const ticker = params.get("ticker")?.trim();
  if (ticker) {
    try {
      const candidate = await scanShortTicker(ticker);
      return candidate
        ? NextResponse.json({ candidate })
        : NextResponse.json({ error: "Not enough price history for this ticker" }, { status: 404 });
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
  }

  const fnoOnly = params.get("fno") === "true";
  const requestedUniverse = params.get("universe") as UniverseSource | null;
  if (requestedUniverse || params.has("offset") || params.has("limit")) {
    const universe = requestedUniverse && ALLOWED_UNIVERSES.has(requestedUniverse) ? requestedUniverse : "fno";
    const offset = Number(params.get("offset") || 0);
    const limit = Number(params.get("limit") || 20);
    try {
      const page = await scanShortUniverse(universe, offset, limit, fnoOnly, req.signal);
      return NextResponse.json(page);
    } catch (e: any) {
      if (e?.name === "AbortError") return new NextResponse(null, { status: 499 });
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
  }

  // Legacy full-scan path
  try {
    const report = await scanShortMarket(params.get("fno") !== "false");
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
