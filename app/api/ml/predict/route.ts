import { NextResponse } from "next/server";
import { predictPrice } from "@/lib/ml/price-predictor";
import { trainModel } from "@/lib/ml/training-pipeline";
import { predictSignalAccuracy } from "@/lib/ml/signal-strength";
import { detectAnomalies } from "@/lib/ml/anomaly-detector";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker");
  const tab = searchParams.get("tab") || "forecast";

  if (!ticker) {
    return NextResponse.json({ error: "ticker required" }, { status: 400 });
  }

  try {
    if (tab === "forecast") {
      const result = await predictPrice(ticker);
      return NextResponse.json(result);
    }

    if (tab === "train") {
      const result = await trainModel(ticker);
      return NextResponse.json(result);
    }

    if (tab === "signal") {
      const horizon = searchParams.get("horizon") || "medium";
      const result = await predictSignalAccuracy(ticker, horizon);
      return NextResponse.json(result);
    }

    if (tab === "anomalies") {
      const result = await detectAnomalies(ticker);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Invalid tab" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}
