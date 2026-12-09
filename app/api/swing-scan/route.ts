import { NextRequest, NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { scanSwingTicker, scanSwingUniverse } from "@/lib/patterns/swing-scanner";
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
      const result = await scanSwingTicker(ticker);
      return result
        ? NextResponse.json({ result })
        : NextResponse.json({ error: "Not enough price history for this ticker" }, { status: 404 });
    } catch (error: any) {
      return NextResponse.json({ error: String(error?.message || error) }, { status: 500 });
    }
  }
  const requestedUniverse = (params.get("universe") || "all_nse") as UniverseSource;
  const universe = ALLOWED_UNIVERSES.has(requestedUniverse) ? requestedUniverse : "all_nse";
  const offset = Number(params.get("offset") || 0);
  const limit = Number(params.get("limit") || 50);

  try {
    const result = await scanSwingUniverse(universe, offset, limit, req.signal);
    return NextResponse.json(result);
  } catch (error: any) {
    if (error?.name === "AbortError") return new NextResponse(null, { status: 499 });
    return NextResponse.json({ error: String(error?.message || error) }, { status: 500 });
  }
}
