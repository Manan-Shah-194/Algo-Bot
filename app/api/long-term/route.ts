import { NextRequest, NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { scanLongTermTicker, scanLongTermUniverse } from "@/lib/long-term/radar";
import type { UniverseSource } from "@/lib/universe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_UNIVERSES = new Set<UniverseSource>([
  "fno",
  "nifty50",
  "nifty_next50",
  "midcap",
  "midcap100",
  "smallcap100",
  "banknifty",
  "bse_sensex",
  "bse100",
  "all_bse",
  "watchlist",
  "holdings",
  "all_nse",
  "all",
]);

export async function GET(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;

  const params = req.nextUrl.searchParams;
  const ticker = params.get("ticker")?.trim();

  if (ticker) {
    try {
      const result = await scanLongTermTicker(ticker);
      return result
        ? NextResponse.json({ result })
        : NextResponse.json(
            { error: "Not enough price history or invalid equity symbol" },
            { status: 404 }
          );
    } catch (error: any) {
      return NextResponse.json({ error: String(error?.message || error) }, { status: 500 });
    }
  }

  const requestedUniverse = (params.get("universe") || "midcap100") as UniverseSource;
  const universe = ALLOWED_UNIVERSES.has(requestedUniverse) ? requestedUniverse : "midcap100";
  const offset = Number(params.get("offset") || 0);
  const limit = Number(params.get("limit") || 15);

  try {
    const data = await scanLongTermUniverse(universe, offset, limit, req.signal);
    return NextResponse.json(data);
  } catch (error: any) {
    if (error?.name === "AbortError") return new NextResponse(null, { status: 499 });
    return NextResponse.json({ error: String(error?.message || error) }, { status: 500 });
  }
}
