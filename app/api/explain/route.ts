import { NextRequest, NextResponse } from "next/server";
import { explainRecommendation } from "@/lib/explainability";
import { requireApproved } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const ticker = req.nextUrl.searchParams.get("ticker");
    if (!ticker) {
      return NextResponse.json({ error: "Missing ticker parameter" }, { status: 400 });
    }
    const report = await explainRecommendation(ticker.toUpperCase());
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Explainability failed" },
      { status: 500 }
    );
  }
}
