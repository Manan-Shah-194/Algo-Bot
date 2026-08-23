import { NextRequest, NextResponse } from "next/server";
import { computeExitPlan } from "@/lib/exit-plan";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker")?.toUpperCase().trim();
  const entryStr = searchParams.get("entry");
  const qtyStr = searchParams.get("qty");
  const toleranceStr = searchParams.get("tolerance");

  if (!ticker) {
    return NextResponse.json({ error: "ticker param required" }, { status: 400 });
  }

  const entry = entryStr ? Number(entryStr) : undefined;
  const qty = qtyStr ? Number(qtyStr) : undefined;
  const tolerance = toleranceStr ? Number(toleranceStr) : 15;

  try {
    const plan = await computeExitPlan(ticker, entry, qty, tolerance);
    return NextResponse.json(plan);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to compute exit plan" }, { status: 500 });
  }
}
