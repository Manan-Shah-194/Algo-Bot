import { NextResponse } from "next/server";
import { analyzeInsiderActivity, getInstitutionalCompanyActivity, getInstitutionalMarketActivity, getQuarterlyInstitutionalActivity } from "../../../lib/insider-activity";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker");
  const mode = searchParams.get("mode") || "market";

  try {
    if (ticker) {
      const result = await analyzeInsiderActivity(ticker);
      return NextResponse.json(result);
    }
    if (mode === "market") return NextResponse.json(await getInstitutionalMarketActivity());
    if (mode === "companies") return NextResponse.json(await getInstitutionalCompanyActivity());
    if (mode === "quarterly") return NextResponse.json(await getQuarterlyInstitutionalActivity(req.signal));
    return NextResponse.json({ error: "ticker or valid mode is required" }, { status: 400 });
  } catch (e: any) {
    if (e?.name === "AbortError") return new NextResponse(null, { status: 499 });
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
