import { NextResponse } from "next/server";
import { computeCapitalGains } from "@/lib/compliance/capital-gains";
import { generateSchedule112A } from "@/lib/compliance/itr-annexure";
import { generateDividendReport } from "@/lib/compliance/dividend-report";
import { identifyLosses } from "@/lib/compliance/tax-harvesting";
import { requireApproved } from "@/lib/api-auth";

function currentFY(): number {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() + 1 : now.getFullYear();
}

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const tab = searchParams.get("tab") || "capital-gains";
  const fy = parseInt(searchParams.get("fy") || String(currentFY()), 10);

  try {
    if (tab === "itr-annexure") {
      const report = await computeCapitalGains(fy);
      const csv = generateSchedule112A(fy, report);
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="Schedule_112A_FY${fy - 1}-${String(fy).slice(2)}.csv"`,
        },
      });
    }

    if (tab === "capital-gains") {
      const report = await computeCapitalGains(fy);
      return NextResponse.json(report);
    }

    if (tab === "dividend-income") {
      const report = await generateDividendReport(fy);
      return NextResponse.json(report);
    }

    if (tab === "tax-optimization") {
      const result = await identifyLosses();
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Invalid tab" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}
