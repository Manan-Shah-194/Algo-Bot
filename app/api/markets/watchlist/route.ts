import { NextRequest, NextResponse } from "next/server";
import { run, all } from "@/lib/db";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CREATE = `CREATE TABLE IF NOT EXISTS fin_watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'stock',
  added_at TEXT DEFAULT (datetime('now')),
  user_id TEXT NOT NULL DEFAULT '',
  UNIQUE(symbol, kind, user_id)
)`;

const DEFAULTS = [
  { symbol: "RELIANCE", kind: "stock" },
  { symbol: "TCS", kind: "stock" },
  { symbol: "INFY", kind: "stock" },
  { symbol: "HDFCBANK", kind: "stock" },
  { symbol: "NIFTY", kind: "stock" },
  { symbol: "BANKNIFTY", kind: "stock" },
  { symbol: "BTC", kind: "crypto" },
  { symbol: "ETH", kind: "crypto" },
  { symbol: "SOL", kind: "crypto" },
];

export async function GET() {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await run(CREATE);
  let rows = await all<{ symbol: string; kind: string }>(
    "SELECT symbol, kind FROM fin_watchlist WHERE user_id = ? ORDER BY kind, added_at",
    [auth.userId]
  );
  if (!rows.length) {
    for (const d of DEFAULTS) {
      try { await run("INSERT OR IGNORE INTO fin_watchlist (symbol,kind,user_id) VALUES (?,?,?)", [d.symbol, d.kind, auth.userId]); }
      catch { /* ignore */ }
    }
    rows = await all("SELECT symbol, kind FROM fin_watchlist WHERE user_id = ? ORDER BY kind, added_at", [auth.userId]);
  }
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await run(CREATE);
  const body = await req.json();
  const symbol = (body.symbol as string || "").toUpperCase().trim();
  const kind = (body.kind as string) === "crypto" ? "crypto" : "stock";
  if (!symbol) return NextResponse.json({ error: "symbol required" }, { status: 400 });
  try {
    await run("INSERT OR IGNORE INTO fin_watchlist (symbol,kind,user_id) VALUES (?,?,?)", [symbol, kind, auth.userId]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await run(CREATE);
  const body = await req.json();
  const symbol = (body.symbol as string || "").toUpperCase().trim();
  const kind = (body.kind as string) === "crypto" ? "crypto" : "stock";
  await run("DELETE FROM fin_watchlist WHERE symbol=? AND kind=? AND user_id=?", [symbol, kind, auth.userId]);
  return NextResponse.json({ ok: true });
}
