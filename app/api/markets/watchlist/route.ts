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
  UNIQUE(symbol, kind)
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
  const authError = await requireApproved(); if (authError) return authError;
  await run(CREATE);
  let rows = await all<{ symbol: string; kind: string }>(
    "SELECT symbol, kind FROM fin_watchlist ORDER BY kind, added_at"
  );
  if (!rows.length) {
    for (const d of DEFAULTS) {
      try { await run("INSERT OR IGNORE INTO fin_watchlist (symbol,kind) VALUES (?,?)", [d.symbol, d.kind]); }
      catch { /* ignore */ }
    }
    rows = await all("SELECT symbol, kind FROM fin_watchlist ORDER BY kind, added_at");
  }
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await run(CREATE);
  const body = await req.json();
  const symbol = (body.symbol as string || "").toUpperCase().trim();
  const kind = (body.kind as string) === "crypto" ? "crypto" : "stock";
  if (!symbol) return NextResponse.json({ error: "symbol required" }, { status: 400 });
  try {
    await run("INSERT OR IGNORE INTO fin_watchlist (symbol,kind) VALUES (?,?)", [symbol, kind]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await run(CREATE);
  const body = await req.json();
  const symbol = (body.symbol as string || "").toUpperCase().trim();
  const kind = (body.kind as string) === "crypto" ? "crypto" : "stock";
  await run("DELETE FROM fin_watchlist WHERE symbol=? AND kind=?", [symbol, kind]);
  return NextResponse.json({ ok: true });
}
