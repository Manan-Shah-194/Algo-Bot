import { NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import {
  getVolatilityCones,
  getDirectionalAccuracy,
  detectAnomalies,
  getForecastForTicker,
} from "@/lib/forecasting";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const tab = searchParams.get("tab") || "forecast";
  const ticker = searchParams.get("ticker");

  try {
    if (tab === "accuracy") {
      const result = await getDirectionalAccuracy();
      return NextResponse.json(result);
    }

    if (!ticker) {
      return NextResponse.json({ error: "ticker required" }, { status: 400 });
    }

    if (tab === "cones") {
      const result = await getVolatilityCones(ticker);
      return NextResponse.json(result);
    }

    if (tab === "anomalies") {
      const result = await detectAnomalies(ticker);
      return NextResponse.json(result);
    }

    if (tab === "forecast") {
      const result = await getForecastForTicker(ticker);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Invalid tab" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}
