import { NextRequest, NextResponse } from "next/server";
import { detectPatterns, patternStats, getPatternDetails } from "@/lib/patterns/pattern-detector";
import { getIchimokuStatus } from "@/lib/indicators/ichimoku";
import { getCurrentWaveStatus } from "@/lib/patterns/elliott-waves";
import { getVolumeProfileForTicker } from "@/lib/patterns/volume-profile";
import { getPatternAccuracyStats, riskRewardAnalysis } from "@/lib/patterns/pattern-backtest";
import { getSwingAnalysis } from "@/lib/patterns/swing-analysis";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const tab = req.nextUrl.searchParams.get("tab") || "patterns";
  const ticker = req.nextUrl.searchParams.get("ticker") || "";

  if (!ticker && tab !== "stats" && tab !== "accuracy") {
    return NextResponse.json({ error: "ticker required" }, { status: 400 });
  }

  try {
    switch (tab) {
      case "patterns":
        return NextResponse.json(await detectPatterns(ticker));

      case "ichimoku":
        return NextResponse.json(await getIchimokuStatus(ticker));

      case "elliott":
        return NextResponse.json(await getCurrentWaveStatus(ticker));

      case "volume":
        return NextResponse.json(await getVolumeProfileForTicker(ticker));

      case "swing":
        return NextResponse.json(await getSwingAnalysis(ticker));

      case "stats":
        return NextResponse.json(await patternStats());

      case "accuracy":
        return NextResponse.json(await getPatternAccuracyStats());

      case "detail": {
        const id = parseInt(req.nextUrl.searchParams.get("id") || "0");
        if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
        return NextResponse.json(await getPatternDetails(id));
      }

      case "rr": {
        const type = req.nextUrl.searchParams.get("type") || "";
        if (!type) return NextResponse.json({ error: "type required" }, { status: 400 });
        return NextResponse.json(await riskRewardAnalysis(type));
      }

      case "all": {
        const [patterns, ichimoku, elliott, volume] = await Promise.all([
          detectPatterns(ticker),
          getIchimokuStatus(ticker).catch(() => null),
          getCurrentWaveStatus(ticker).catch(() => null),
          getVolumeProfileForTicker(ticker).catch(() => null),
        ]);
        return NextResponse.json({ patterns, ichimoku, elliott, volume });
      }

      default:
        return NextResponse.json({ error: "unknown tab" }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
