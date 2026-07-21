import { NextRequest, NextResponse } from "next/server";
import { getProvider } from "@/lib/data-providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sym = new URL(req.url).searchParams.get("sym") || "";
  if (!sym) return NextResponse.json({ error: "?sym= required" }, { status: 400 });
  try {
    return NextResponse.json(await getProvider().getFundamentals(sym));
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
