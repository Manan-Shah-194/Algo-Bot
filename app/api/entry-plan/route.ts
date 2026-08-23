import { NextRequest, NextResponse } from "next/server";
import { computeEntryPlan } from "@/lib/entry-plan";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker")?.toUpperCase().trim();

  if (!ticker) {
    return NextResponse.json({ error: "ticker param required" }, { status: 400 });
  }

  try {
    const plan = await computeEntryPlan(ticker);
    return NextResponse.json(plan);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to compute entry plan" }, { status: 500 });
  }
}
