import { NextRequest, NextResponse } from "next/server";
import { all, one, run } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import type { Thesis } from "@/lib/types";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const ticker = new URL(req.url).searchParams.get("ticker")?.toUpperCase().trim();
  if (ticker) {
    const thesis = await one<Thesis>("SELECT * FROM thesis WHERE ticker = ? AND user_id = ?", [ticker, auth.userId]);
    return NextResponse.json(thesis);
  }
  const all_ = await all<Thesis>("SELECT * FROM thesis WHERE user_id = ? ORDER BY updated_at DESC", [auth.userId]);
  return NextResponse.json(all_);
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  const existing = await one<{ id: number }>("SELECT id FROM thesis WHERE ticker = ? AND user_id = ?", [ticker, auth.userId]);
  if (existing) {
    await run(
      `UPDATE thesis SET thesis = ?, target_price = ?, invalidation_price = ?, holding_period = ?,
       expected_cagr = ?, risk_level = ?, review_date = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE ticker = ? AND user_id = ?`,
      [
        body.thesis || "", body.target_price ?? null, body.invalidation_price ?? null,
        body.holding_period ?? null, body.expected_cagr ?? null, body.risk_level ?? null,
        body.review_date ?? null, body.notes ?? null, ticker, auth.userId,
      ]
    );
  } else {
    await run(
      `INSERT INTO thesis (ticker, thesis, target_price, invalidation_price, holding_period, expected_cagr, risk_level, review_date, notes, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ticker, body.thesis || "", body.target_price ?? null, body.invalidation_price ?? null,
        body.holding_period ?? null, body.expected_cagr ?? null, body.risk_level ?? null,
        body.review_date ?? null, body.notes ?? null, auth.userId,
      ]
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
  await run("DELETE FROM thesis WHERE ticker = ? AND user_id = ?", [ticker, auth.userId]);
  return NextResponse.json({ ok: true });
}
