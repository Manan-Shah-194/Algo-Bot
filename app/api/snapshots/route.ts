import { NextResponse } from "next/server";
import { captureDailySnapshot, getSnapshots } from "@/lib/snapshots";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    await captureDailySnapshot(auth.userId);
    return NextResponse.json(await getSnapshots(auth.userId));
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
