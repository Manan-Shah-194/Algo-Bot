import { NextRequest, NextResponse } from "next/server";
import { getTransactions, addTransaction, deleteTransaction, migrateHoldingsToTransactions } from "@/lib/transactions";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const ticker = new URL(req.url).searchParams.get("ticker")?.toUpperCase().trim();
  const txs = await getTransactions(ticker || undefined, 200, auth.userId);
  return NextResponse.json(txs);
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const body = await req.json();

  if (body.action === "migrate") {
    const count = await migrateHoldingsToTransactions(auth.userId);
    return NextResponse.json({ ok: true, migrated: count });
  }

  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  const type = (body.type as string || "").toUpperCase().trim();
  if (!["BUY", "SELL", "DIVIDEND"].includes(type)) {
    return NextResponse.json({ error: "type must be BUY, SELL, or DIVIDEND" }, { status: 400 });
  }

  const quantity = Number(body.quantity);
  const price = Number(body.price);
  if (!quantity || quantity <= 0) return NextResponse.json({ error: "quantity must be > 0" }, { status: 400 });
  if (!price || price <= 0) return NextResponse.json({ error: "price must be > 0" }, { status: 400 });

  const result = await addTransaction({
    ticker,
    exchange: body.exchange,
    type: type as "BUY" | "SELL" | "DIVIDEND",
    quantity,
    price,
    fees: Number(body.fees) || 0,
    date: body.date || new Date().toISOString().slice(0, 10),
    notes: body.notes,
  }, auth.userId);

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const result = await deleteTransaction(id, auth.userId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}
