import { NextRequest, NextResponse } from "next/server";
import { generateForecast } from "@/lib/forecast";
import { requireApproved } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const sp = req.nextUrl.searchParams;
    const horizon = Number(sp.get("horizon") || 12);
    const simulations = Number(sp.get("simulations") || 5000);

    const forecast = await generateForecast(
      Math.min(Math.max(horizon, 1), 60),
      Math.min(Math.max(simulations, 1000), 10000)
    );

    return NextResponse.json(forecast);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Forecast failed" },
      { status: 500 }
    );
  }
}
