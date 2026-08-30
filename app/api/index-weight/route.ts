import { NextRequest, NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { getIndexWeights, getTomorrowPrediction } from "@/lib/index-weight";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const p = req.nextUrl.searchParams;
  const index = (p.get("index") || "NIFTY").toUpperCase();
  const predict = p.get("predict") === "1";

  try {
    const data = await getIndexWeights(index);

    if (predict) {
      const prediction = await getTomorrowPrediction(data);
      return NextResponse.json({ ...data, prediction });
    }

    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to fetch index weights" }, { status: 500 });
  }
}
