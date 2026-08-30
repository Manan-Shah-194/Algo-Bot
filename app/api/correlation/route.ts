import { NextResponse } from "next/server";
import { generateCorrelationReport } from "../../../lib/correlation";
import { requireApproved } from "@/lib/api-auth";

export async function GET() {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const report = await generateCorrelationReport();
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate correlation report" }, { status: 500 });
  }
}
