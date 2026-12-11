import { NextRequest, NextResponse } from "next/server";
import {
  generateAINextDayPicks,
  getLockedAINextDayPicks,
  scanNextDayPicks,
  fetchFIIDIIActivity,
  fetchBulkDeals,
  fetchBlockDeals,
  fetchBhavcopy,
  gradePendingPredictions,
  getAccuracyStats,
} from "@/lib/next-day-picks";
import { requireApproved } from "@/lib/api-auth";
import { startNextDayScheduler } from "@/lib/next-day-picks/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  startNextDayScheduler();
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "ai"; // "ai" | "raw" | "deals" | "fii" | "test" | "accuracy" | "locked"
  const scope = searchParams.get("scope") === "liquid" ? "liquid" : "all_nse";
  const force = searchParams.get("force") === "1";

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

    if (mode === "accuracy") {
      await gradePendingPredictions();
      const stats = await getAccuracyStats();
      return NextResponse.json(stats);
    }

    if (mode === "locked") {
      const data = await getLockedAINextDayPicks(scope);
      return NextResponse.json(data);
    }

    if (mode === "raw") {
      const scan = await scanNextDayPicks(scope);
      return NextResponse.json(scan);
    }

    // Default: AI-powered picks (returns locked daily report unless force=1)
    const report = await generateAINextDayPicks(scope, { force, lock: true });
    return NextResponse.json(report);
  } catch (e: any) {
    console.error("Next-day picks error:", e);
    return NextResponse.json({ error: e.message || "Failed to generate picks" }, { status: 500 });
  }
}
