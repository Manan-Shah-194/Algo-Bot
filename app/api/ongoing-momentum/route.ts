import { NextRequest, NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { scanOngoingMomentum, type OngoingUniverse } from "@/lib/ongoing-momentum";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_UNIVERSES = new Set<OngoingUniverse>([
  "live_movers",
  "all_nse_bse",
  "bse_sensex",
  "bse100",
  "all_bse",
  "nifty50",
  "midcap100",
  "smallcap100",
  "fno",
  "watchlist",
  "holdings",
]);

export async function GET(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;

  try {
    const rawUniverse = (req.nextUrl.searchParams.get("universe") || "live_movers") as OngoingUniverse;
    const universe: OngoingUniverse = ALLOWED_UNIVERSES.has(rawUniverse) ? rawUniverse : "live_movers";
    const minPriceParam = Number(req.nextUrl.searchParams.get("minPrice"));
    const minPrice = Number.isFinite(minPriceParam) && minPriceParam >= 1 ? minPriceParam : 2;
    const forceRefresh = req.nextUrl.searchParams.get("refresh") === "1";

    const report = await scanOngoingMomentum({ universe, minPrice, forceRefresh, userId: auth.userId });
    return NextResponse.json(report);
  } catch (e: any) {
    console.error("[api/ongoing-momentum] Error:", e);
    return NextResponse.json({ error: e?.message || "Failed to scan live momentum" }, { status: 500 });
  }
}
