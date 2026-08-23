import { NextRequest, NextResponse } from "next/server";
import { getProvider } from "@/lib/data-providers";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const url = new URL(req.url);
  const sym = url.searchParams.get("sym") || "";
  const event = url.searchParams.get("event") === "1";
  if (!sym) return NextResponse.json({ error: "?sym= required" }, { status: 400 });
  try {
    const provider = getProvider();
    const closes = await provider.getHistory(sym);
    return NextResponse.json(provider.analyzeScenario(closes, event));
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
