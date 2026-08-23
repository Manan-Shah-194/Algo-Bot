import { NextRequest, NextResponse } from "next/server";
import { discoverStocks, type DiscoveryFilters } from "@/lib/discovery";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const params = new URL(req.url).searchParams;

  const filters: DiscoveryFilters = {
    universe: params.get("universe") || "nifty50",
    score_min: params.has("score_min") ? parseInt(params.get("score_min")!, 10) : undefined,
    score_max: params.has("score_max") ? parseInt(params.get("score_max")!, 10) : undefined,
    call: params.has("call") ? params.get("call")!.split(",").map(s => s.trim()) : undefined,
    opportunity_type: params.has("opportunity_type")
      ? params.get("opportunity_type")!.split(",").map(s => s.trim())
      : undefined,
    entry_readiness: params.has("entry_readiness")
      ? params.get("entry_readiness")!.split(",").map(s => s.trim())
      : undefined,
    rr_min: params.has("rr_min") ? parseFloat(params.get("rr_min")!) : undefined,
    sector: params.has("sector") ? params.get("sector")!.split(",").map(s => s.trim()) : undefined,
  };

  try {
    const results = await discoverStocks(filters);
    return NextResponse.json({ results, count: results.length });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
