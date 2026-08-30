import { NextRequest, NextResponse } from "next/server";
import { all, run } from "@/lib/db";
import { captureDailySnapshot } from "@/lib/snapshots";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const rows = await all(
    "SELECT id, ticker, exchange, quantity, avg_buy_price, date_added FROM holdings WHERE user_id = ? ORDER BY date_added DESC",
    [auth.userId]
  );
  captureDailySnapshot(auth.userId);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  const exchange = (body.exchange as string || "NSE").toUpperCase().trim();
  const quantity = Number(body.quantity);
  const avg_buy_price = Number(body.avg_buy_price);

  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
  if (!quantity || quantity <= 0) return NextResponse.json({ error: "quantity must be > 0" }, { status: 400 });
  if (!avg_buy_price || avg_buy_price <= 0) return NextResponse.json({ error: "avg_buy_price must be > 0" }, { status: 400 });

  const rs = await run(
    "INSERT INTO holdings (ticker, exchange, quantity, avg_buy_price, user_id) VALUES (?, ?, ?, ?, ?)",
    [ticker, exchange, quantity, avg_buy_price, auth.userId]
  );
  return NextResponse.json({ ok: true, id: Number(rs.lastInsertRowid ?? 0) });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const updates: string[] = [];
  const params: (string | number)[] = [];

  if (body.quantity !== undefined) {
    const quantity = Number(body.quantity);
    if (quantity <= 0) return NextResponse.json({ error: "quantity must be > 0" }, { status: 400 });
    updates.push("quantity = ?");
    params.push(quantity);
  }

  if (body.avg_buy_price !== undefined) {
    const avg_buy_price = Number(body.avg_buy_price);
    if (avg_buy_price <= 0) return NextResponse.json({ error: "avg_buy_price must be > 0" }, { status: 400 });
    updates.push("avg_buy_price = ?");
    params.push(avg_buy_price);
  }

  if (!updates.length) return NextResponse.json({ error: "nothing to update" }, { status: 400 });

  params.push(auth.userId, id);
  await run(`UPDATE holdings SET ${updates.join(", ")} WHERE user_id = ? AND id = ?`, params);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await run("DELETE FROM holdings WHERE user_id = ? AND id = ?", [auth.userId, id]);
  return NextResponse.json({ ok: true });
}
