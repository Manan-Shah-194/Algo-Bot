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
  user_id TEXT NOT NULL DEFAULT '',
  UNIQUE(symbol, kind, user_id)
)`;

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const action = req.nextUrl.searchParams.get("action") ?? "all";

  if (action === "health") {
    const ticker = req.nextUrl.searchParams.get("ticker");
    if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
    const score = await computeHealthScore(ticker);
    return NextResponse.json({ ticker: ticker.toUpperCase(), health_score: score });
  }

  const data = await getTrackedStocks(auth.userId);
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await run(ENSURE_TABLE);
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  try {
    await run("INSERT OR IGNORE INTO fin_watchlist (symbol, kind, user_id) VALUES (?, 'stock', ?)", [ticker, auth.userId]);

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
  const auth = await requireApproved(); if (auth.error) return auth.error;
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
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await run(ENSURE_TABLE);
  const ticker = req.nextUrl.searchParams.get("ticker")?.toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  await run("DELETE FROM fin_watchlist WHERE symbol = ? AND kind = 'stock' AND user_id = ?", [ticker, auth.userId]);
  return NextResponse.json({ ok: true });
}
