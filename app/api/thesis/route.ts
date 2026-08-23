import { NextRequest, NextResponse } from "next/server";
import { all, one, run } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import type { Thesis } from "@/lib/types";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await ensureTables();
  const ticker = new URL(req.url).searchParams.get("ticker")?.toUpperCase().trim();
  if (ticker) {
    const thesis = await one<Thesis>("SELECT * FROM thesis WHERE ticker = ?", [ticker]);
    return NextResponse.json(thesis);
  }
  const all_ = await all<Thesis>("SELECT * FROM thesis ORDER BY updated_at DESC");
  return NextResponse.json(all_);
}

export async function POST(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await ensureTables();
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  await run(
    `INSERT INTO thesis (ticker, thesis, target_price, invalidation_price, holding_period, expected_cagr, risk_level, review_date, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(ticker) DO UPDATE SET
       thesis = excluded.thesis,
       target_price = excluded.target_price,
       invalidation_price = excluded.invalidation_price,
       holding_period = excluded.holding_period,
       expected_cagr = excluded.expected_cagr,
       risk_level = excluded.risk_level,
       review_date = excluded.review_date,
       notes = excluded.notes,
       updated_at = CURRENT_TIMESTAMP`,
    [
      ticker,
      body.thesis || "",
      body.target_price ?? null,
      body.invalidation_price ?? null,
      body.holding_period ?? null,
      body.expected_cagr ?? null,
      body.risk_level ?? null,
      body.review_date ?? null,
      body.notes ?? null,
    ]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  await ensureTables();
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
  await run("DELETE FROM thesis WHERE ticker = ?", [ticker]);
  return NextResponse.json({ ok: true });
}
