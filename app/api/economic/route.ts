import { NextResponse } from "next/server";
import { generateEconomicDashboard } from "@/lib/economic";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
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
