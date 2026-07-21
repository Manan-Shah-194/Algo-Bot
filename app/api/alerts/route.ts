import { NextRequest, NextResponse } from "next/server";
import { getAlerts, markAllRead } from "@/lib/alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getAlerts());
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (body.all) {
      await markAllRead();
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "pass {all: true}" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
