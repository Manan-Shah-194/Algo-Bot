import { NextRequest, NextResponse } from "next/server";
import { runScreener } from "@/lib/screener";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const query = sp.get("q");
    if (!query) {
      return NextResponse.json({ error: "Missing query parameter 'q'" }, { status: 400 });
    }
    const enrich = sp.get("enrich") === "true";
    const result = await runScreener(query, enrich);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Screener failed" },
      { status: 500 }
    );
  }
}
