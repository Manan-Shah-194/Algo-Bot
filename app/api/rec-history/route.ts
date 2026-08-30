import { NextRequest, NextResponse } from "next/server";
import { getRecHistory, explainChange } from "@/lib/rec-history";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const params = new URL(req.url).searchParams;
  const ticker = params.get("ticker")?.toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  const horizon = params.get("horizon") || "medium";
  const entries = await getRecHistory(ticker, horizon);

  const withExplanations = entries.map((entry, i) => {
    const prev = entries[i + 1];
    return {
      ...entry,
      changes: prev ? explainChange(prev, entry) : [],
    };
  });

  return NextResponse.json(withExplanations);
}
