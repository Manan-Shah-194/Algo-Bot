import { NextRequest, NextResponse } from "next/server";
import { getTrackedStocks, computeHealthScore } from "@/lib/portfolio-tracking";
import { run } from "@/lib/db";
import { updateMetadata } from "@/lib/watchlist-manager";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENSURE_TABLE = `CREATE TABLE IF NOT EXISTS fin_watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'stock',
  added_at TEXT DEFAULT (datetime('now')),
  UNIQUE(symbol, kind)
)`;

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const action = req.nextUrl.searchParams.get("action") ?? "all";

  if (action === "health") {
    const ticker = req.nextUrl.searchParams.get("ticker");
    if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
    const score = await computeHealthScore(ticker);
    return NextResponse.json({ ticker: ticker.toUpperCase(), health_score: score });
  }

  // action=all
  const data = await getTrackedStocks();
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await run(ENSURE_TABLE);
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  try {
    await run("INSERT OR IGNORE INTO fin_watchlist (symbol, kind) VALUES (?, 'stock')", [ticker]);

    // Update metadata if folder/tags/priority provided
    if (body.folder || body.tags || body.priority) {
      await updateMetadata(ticker, {
        tags: body.tags ?? [],
        priority: body.priority === "high" ? 2 : body.priority === "low" ? 0 : 1,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  try {
    await updateMetadata(ticker, {
      tags: body.tags,
      priority: body.priority === "high" ? 2 : body.priority === "low" ? 0 : 1,
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await run(ENSURE_TABLE);
  const ticker = req.nextUrl.searchParams.get("ticker")?.toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  await run("DELETE FROM fin_watchlist WHERE symbol = ? AND kind = 'stock'", [ticker]);
  return NextResponse.json({ ok: true });
}
