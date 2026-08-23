import { NextRequest, NextResponse } from "next/server";
import { generateAINextDayPicks, scanNextDayPicks, fetchFIIDIIActivity, fetchBulkDeals, fetchBlockDeals, fetchBhavcopy } from "@/lib/next-day-picks";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "ai"; // "ai" | "raw" | "deals" | "fii" | "test"

  try {
    if (mode === "test") {
      try {
        const data = await fetchBhavcopy();
        return NextResponse.json({ ok: true, count: data.length, sample: data.slice(0, 3) });
      } catch (e: any) {
        return NextResponse.json({ ok: false, error: e.message });
      }
    }

    if (mode === "fii") {
      const data = await fetchFIIDIIActivity();
      return NextResponse.json(data || { error: "FII/DII data not available" });
    }

    if (mode === "deals") {
      const [bulk, block] = await Promise.all([fetchBulkDeals(), fetchBlockDeals()]);
      return NextResponse.json({ bulk, block });
    }

    if (mode === "raw") {
      const scan = await scanNextDayPicks();
      return NextResponse.json(scan);
    }

    // Default: AI-powered picks
    const report = await generateAINextDayPicks();
    return NextResponse.json(report);
  } catch (e: any) {
    console.error("Next-day picks error:", e);
    return NextResponse.json({ error: e.message || "Failed to generate picks" }, { status: 500 });
  }
}
