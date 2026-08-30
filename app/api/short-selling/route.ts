import { NextRequest, NextResponse } from "next/server";
import { scanShortCandidates } from "@/lib/short-selling";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const candidates = await scanShortCandidates();
    return NextResponse.json({ candidates, scanned_at: new Date().toISOString() });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
