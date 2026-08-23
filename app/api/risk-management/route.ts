import { NextResponse } from "next/server";
import { computeAdvancedMetrics } from "@/lib/risk/advanced-metrics";
import { calculatePositionSize } from "@/lib/risk/position-sizing";
import { computeDrawdownRecovery } from "@/lib/risk/recovery";
import { runSimulation, PRESET_SCENARIOS } from "@/lib/risk-simulator";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const tab = searchParams.get("tab") || "metrics";

  try {
    if (tab === "metrics") {
      const metrics = await computeAdvancedMetrics();
      return NextResponse.json(metrics);
    }

    if (tab === "sizing") {
      const ticker = searchParams.get("ticker");
      if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
      const result = await calculatePositionSize(ticker);
      return NextResponse.json(result);
    }

    if (tab === "recovery") {
      const result = await computeDrawdownRecovery();
      return NextResponse.json(result);
    }

    if (tab === "stress") {
      const scenarioId = searchParams.get("scenario");
      if (scenarioId) {
        const result = await runSimulation(scenarioId);
        return NextResponse.json(result);
      }
      return NextResponse.json({ scenarios: PRESET_SCENARIOS });
    }

    return NextResponse.json({ error: "Invalid tab" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}
