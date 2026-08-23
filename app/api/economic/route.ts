import { NextResponse } from "next/server";
import { generateEconomicDashboard } from "@/lib/economic";
import { requireApproved } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const dashboard = await generateEconomicDashboard();
    return NextResponse.json(dashboard);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Economic dashboard failed" },
      { status: 500 }
    );
  }
}
