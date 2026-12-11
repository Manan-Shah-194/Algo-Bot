import { NextRequest, NextResponse } from "next/server";
import { getAlerts, markAllRead, markAlertReadById, type Alert } from "@/lib/alerts";
import { requireApproved } from "@/lib/api-auth";
import {
  ensureAlertTables,
  createRule, listRules, updateRule, deleteRule,
  getAlertFeed, acknowledgeAlert, markRead, generateAlerts,
  type AlertCategory, type AlertEvent, type AlertPriority,
} from "@/lib/alert-system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

function mapLegacyAlertToEvent(a: Alert): AlertEvent {
  const k = (a.kind || "").toLowerCase();
  let category: AlertCategory = "technical";
  let priority: AlertPriority = "info";
  let title = `${a.ticker} Market Alert`;
  let suggested = "Open stock detail page to inspect latest chart and signals.";

  if (k === "sl_hit") {
    category = "recommendation";
    priority = "critical";
    title = `${a.ticker} Stop-Loss Triggered`;
    suggested = "Review position risk and stop-loss execution.";
  } else if (k === "target_hit" || k === "partial_hit") {
    category = "recommendation";
    priority = "info";
    title = k === "target_hit" ? `${a.ticker} Target Hit` : `${a.ticker} Partial Target Reached`;
    suggested = "Consider trailing stop or booking partial profits.";
  } else if (k === "signal" || k === "recommendation") {
    category = "recommendation";
    priority = "warning";
    title = `${a.ticker} Signal Change`;
    suggested = "Verify volume & trend alignment before acting.";
  } else if (k.includes("portfolio") || k.includes("holding") || k.includes("risk")) {
    category = "portfolio";
    priority = "warning";
    title = `${a.ticker} Portfolio Alert`;
    suggested = "Inspect holding exposure in Portfolio.";
  } else {
    category = "technical";
    priority = "warning";
    title = `${a.ticker} ${k ? k.replaceAll("_", " ").toUpperCase() : "Alert"}`;
  }

  return {
    id: `bell_${a.id}`,
    rule_id: null,
    ticker: a.ticker,
    category,
    priority,
    title,
    description: a.message,
    triggered_value: null,
    threshold: null,
    suggested_action: suggested,
    timestamp: a.created_at,
    read: !!a.read,
    acknowledged: !!a.read,
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const action = req.nextUrl.searchParams.get("action");

    // Legacy: no action param returns old alerts format (used by Navbar Bell)
    if (!action) {
      return NextResponse.json(await getAlerts(50, auth.userId));
    }

    await ensureAlertTables();

    if (action === "rules") {
      return json({ rules: await listRules() });
    }

    // feed: merge unified rule/smart events + real-time Bell alerts so /alerts never looks empty
    const category = req.nextUrl.searchParams.get("category") || undefined;
    const priority = req.nextUrl.searchParams.get("priority") || undefined;
    const unread = req.nextUrl.searchParams.get("unread") === "true";

    const [unifiedEvents, legacyRes] = await Promise.all([
      getAlertFeed({ category, priority, unread_only: unread }),
      getAlerts(50, auth.userId).catch(() => ({ alerts: [] as Alert[], unread: 0 })),
    ]);

    const mappedLegacy = legacyRes.alerts
      .map(mapLegacyAlertToEvent)
      .filter((e) => (!category || e.category === category))
      .filter((e) => (!priority || e.priority === priority))
      .filter((e) => (!unread || !e.read));

    const merged = [...mappedLegacy, ...unifiedEvents].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return json({ events: merged.slice(0, 200) });
  } catch (e: any) {
    return json({ error: e.message }, 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    await ensureAlertTables();
    const action = req.nextUrl.searchParams.get("action") ?? "";

    if (action === "create-rule") {
      const body = await req.json();
      const id = await createRule(body);
      return json({ id });
    }

    if (action === "acknowledge") {
      const id = req.nextUrl.searchParams.get("id");
      if (!id) return json({ error: "Missing id" }, 400);
      if (id.startsWith("bell_")) {
        const numId = Number(id.slice(5));
        if (Number.isFinite(numId)) await markAlertReadById(numId, auth.userId);
      } else {
        await acknowledgeAlert(id);
      }
      return json({ ok: true });
    }

    if (action === "read") {
      const id = req.nextUrl.searchParams.get("id");
      if (!id) return json({ error: "Missing id" }, 400);
      if (id.startsWith("bell_")) {
        const numId = Number(id.slice(5));
        if (Number.isFinite(numId)) await markAlertReadById(numId, auth.userId);
      } else {
        await markRead(id);
      }
      return json({ ok: true });
    }

    if (action === "generate") {
      const events = await generateAlerts();
      return json({ events, count: events.length });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e: any) {
    return json({ error: e.message }, 500);
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const action = req.nextUrl.searchParams.get("action");

    // Legacy: mark all read
    if (!action) {
      const body = await req.json().catch(() => ({}));
      if (body.all) {
        await markAllRead(auth.userId);
        return NextResponse.json({ ok: true });
      }
      return NextResponse.json({ error: "pass {all: true}" }, { status: 400 });
    }

    await ensureAlertTables();
    if (action === "update-rule") {
      const id = req.nextUrl.searchParams.get("id");
      if (!id) return json({ error: "Missing id" }, 400);
      const body = await req.json();
      await updateRule(id, body);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e: any) {
    return json({ error: e.message }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    await ensureAlertTables();
    const action = req.nextUrl.searchParams.get("action");
    if (action !== "delete-rule") return json({ error: "Unknown action" }, 400);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return json({ error: "Missing id" }, 400);
    await deleteRule(id);
    return json({ ok: true });
  } catch (e: any) {
    return json({ error: e.message }, 500);
  }
}
