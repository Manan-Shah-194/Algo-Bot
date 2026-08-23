import { NextRequest, NextResponse } from "next/server";
import { analyzeAllPositions, analyzePosition } from "@/lib/exit-intelligence";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const { searchParams } = new URL(req.url);
    const ticker = searchParams.get("ticker");
    const tolerance = parseFloat(searchParams.get("tolerance") || "15") || 15;

    if (ticker) {
      const analysis = await analyzePosition(ticker, tolerance);
      return NextResponse.json(analysis);
    }

    const analyses = await analyzeAllPositions(tolerance);
    return NextResponse.json({
      positions: analyses,
      meta: {
        count: analyses.length,
        tolerance,
        generated_at: new Date().toISOString(),
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
