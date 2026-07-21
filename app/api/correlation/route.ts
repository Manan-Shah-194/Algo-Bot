import { NextResponse } from "next/server";
import { generateCorrelationReport } from "../../../lib/correlation";

export async function GET() {
  try {
    const report = await generateCorrelationReport();
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate correlation report" }, { status: 500 });
  }
}
