import { NextResponse } from "next/server";
import { analyzeInsiderActivity } from "../../../lib/insider-activity";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker");

  if (!ticker) return NextResponse.json({ error: "ticker is required" }, { status: 400 });

  try {
    const result = await analyzeInsiderActivity(ticker);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
