import { NextRequest, NextResponse } from "next/server";
import { getAlerts, markAllRead } from "@/lib/alerts";
import { requireApproved } from "@/lib/api-auth";
import {
  ensureAlertTables,
  createRule, listRules, updateRule, deleteRule,
  getAlertFeed, acknowledgeAlert, markRead, generateAlerts,
} from "@/lib/alert-system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

export async function GET(req: NextRequest) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const action = req.nextUrl.searchParams.get("action");

    // Legacy: no action param returns old alerts format
    if (!action) {
      return NextResponse.json(await getAlerts(50, auth.userId));
    }

    await ensureAlertTables();

    if (action === "rules") {
      return json({ rules: await listRules() });
    }

    // feed
    const category = req.nextUrl.searchParams.get("category") || undefined;
    const priority = req.nextUrl.searchParams.get("priority") || undefined;
    const unread = req.nextUrl.searchParams.get("unread") === "true";
    return json({ events: await getAlertFeed({ category, priority, unread_only: unread }) });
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
      await acknowledgeAlert(id);
      return json({ ok: true });
    }

    if (action === "read") {
      const id = req.nextUrl.searchParams.get("id");
      if (!id) return json({ error: "Missing id" }, 400);
      await markRead(id);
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
