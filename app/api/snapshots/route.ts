import { NextResponse } from "next/server";
import { captureDailySnapshot, getSnapshots } from "@/lib/snapshots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await captureDailySnapshot();
    return NextResponse.json(await getSnapshots());
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
