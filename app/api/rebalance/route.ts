import { NextRequest, NextResponse } from "next/server";
import { generateRebalancePlan } from "@/lib/rebalancing";
import { requireApproved } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const cash = Number(sp.get("cash") || 0);
    const maxPosition = sp.get("max_position") ? Number(sp.get("max_position")) : undefined;
    const maxSector = sp.get("max_sector") ? Number(sp.get("max_sector")) : undefined;
    const maxTurnover = sp.get("max_turnover") ? Number(sp.get("max_turnover")) : undefined;

    const overrides: Record<string, number> = {};
    if (maxPosition) overrides.max_position_pct = maxPosition;
    if (maxSector) overrides.max_sector_pct = maxSector;
    if (maxTurnover) overrides.max_turnover_pct = maxTurnover;

    const plan = await generateRebalancePlan(
      Object.keys(overrides).length > 0 ? overrides : undefined,
      cash,
      auth.userId
    );

    return NextResponse.json(plan);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Rebalancing failed" },
      { status: 500 }
    );
  }
}
