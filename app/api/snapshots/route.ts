import { NextResponse } from "next/server";
import { captureDailySnapshot, getSnapshots } from "@/lib/snapshots";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    await captureDailySnapshot();
    return NextResponse.json(await getSnapshots());
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
