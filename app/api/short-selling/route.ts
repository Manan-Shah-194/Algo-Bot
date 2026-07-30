import { NextRequest, NextResponse } from "next/server";
import { scanShortCandidates } from "@/lib/short-selling";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const candidates = await scanShortCandidates();
    return NextResponse.json({ candidates, scanned_at: new Date().toISOString() });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
