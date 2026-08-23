import { NextRequest, NextResponse } from "next/server";
import { getProvider, OHLC_RANGES } from "@/lib/data-providers";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const params = new URL(req.url).searchParams;
  const sym = params.get("sym") || "";
  const range = params.get("range") || "1y";
  if (!sym) return NextResponse.json({ error: "?sym= required" }, { status: 400 });
  if (!OHLC_RANGES[range]) {
    return NextResponse.json(
      { error: `Invalid range. Use: ${Object.keys(OHLC_RANGES).join(", ")}` },
      { status: 400 }
    );
  }
  try {
    return NextResponse.json(await getProvider().getOHLC(sym, range));
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
