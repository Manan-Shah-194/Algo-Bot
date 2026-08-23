import { NextResponse } from "next/server";
import { generateReport, REPORT_TYPES } from "../../../lib/report-generator";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");

  if (!type) {
    return NextResponse.json({ report_types: REPORT_TYPES });
  }

  const ticker = searchParams.get("ticker") ?? undefined;

  try {
    const report = await generateReport(type as any, ticker);
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Report generation failed" }, { status: 500 });
  }
}
