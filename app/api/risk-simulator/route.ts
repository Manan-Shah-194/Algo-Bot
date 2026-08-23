import { NextResponse } from "next/server";
import { runSimulation, PRESET_SCENARIOS } from "../../../lib/risk-simulator";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const scenarioId = searchParams.get("scenario");

  if (!scenarioId) {
    return NextResponse.json({ scenarios: PRESET_SCENARIOS });
  }

  const paramOverrides: Record<string, number> = {};
  for (const [key, val] of searchParams.entries()) {
    if (key !== "scenario" && !isNaN(Number(val))) {
      paramOverrides[key] = Number(val);
    }
  }

  try {
    const result = await runSimulation(scenarioId, paramOverrides);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Simulation failed" }, { status: 500 });
  }
}
