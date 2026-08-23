import { NextResponse } from "next/server";
import { generateEarningsReport } from "../../../lib/earnings";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker");
  if (!ticker) return NextResponse.json({ error: "ticker is required" }, { status: 400 });

  try {
    const report = await generateEarningsReport(ticker.toUpperCase());
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate earnings report" }, { status: 500 });
  }
}
