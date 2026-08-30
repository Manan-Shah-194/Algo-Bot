import { NextRequest, NextResponse } from "next/server";
import { all, one, run } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import type { AlertRule } from "@/lib/types";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const ticker = new URL(req.url).searchParams.get("ticker")?.toUpperCase().trim();
  if (ticker) {
    const rules = await all<AlertRule>(
      "SELECT * FROM alert_rules WHERE ticker = ? AND user_id = ? ORDER BY id DESC",
      [ticker, auth.userId]
    );
    return NextResponse.json(rules);
  }
  const rules = await all<AlertRule>("SELECT * FROM alert_rules WHERE user_id = ? ORDER BY id DESC", [auth.userId]);
  return NextResponse.json(rules);
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const body = await req.json();
  const ticker = (body.ticker as string || "").toUpperCase().trim();
  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  const ruleType = body.rule_type;
  const validTypes = ["price_above", "price_below", "rsi_above", "rsi_below", "score_above", "score_below", "call_change", "daily_pct_above", "daily_pct_below"];
  if (!validTypes.includes(ruleType)) {
    return NextResponse.json({ error: `Invalid rule_type. Must be one of: ${validTypes.join(", ")}` }, { status: 400 });
  }

  const rs = await run(
    `INSERT INTO alert_rules (ticker, rule_type, threshold, cooldown_minutes, user_id)
     VALUES (?, ?, ?, ?, ?)`,
    [ticker, ruleType, Number(body.threshold) || 0, Number(body.cooldown_minutes) || 60, auth.userId]
  );
  return NextResponse.json({ ok: true, id: Number(rs.lastInsertRowid ?? 0) });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const updates: string[] = [];
  const params: (string | number)[] = [];

  if (body.enabled !== undefined) { updates.push("enabled = ?"); params.push(body.enabled ? 1 : 0); }
  if (body.threshold !== undefined) { updates.push("threshold = ?"); params.push(Number(body.threshold)); }
  if (body.cooldown_minutes !== undefined) { updates.push("cooldown_minutes = ?"); params.push(Number(body.cooldown_minutes)); }

  if (!updates.length) return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  params.push(auth.userId, id);
  await run(`UPDATE alert_rules SET ${updates.join(", ")} WHERE user_id = ? AND id = ?`, params);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  await ensureTables();
  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await run("DELETE FROM alert_rules WHERE id = ? AND user_id = ?", [id, auth.userId]);
  return NextResponse.json({ ok: true });
}
