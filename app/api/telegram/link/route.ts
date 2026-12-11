import { NextRequest, NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import {
  createTelegramLinkCode,
  ensureTelegramWebhookForOrigin,
  getTelegramStatusForUser,
  pollAndVerifyTelegramLink,
  sendTelegramAlertToUser,
  unlinkTelegramForUser,
  updateTelegramPreferences,
  escapeTelegramHtml,
} from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolvePublicOrigin(req: NextRequest): string {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host || "")
    .split(",")[0]!
    .trim();
  const proto = (req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "") || "https")
    .split(",")[0]!
    .trim();
  if (host) return `${proto}://${host}`;
  return req.nextUrl.origin;
}

export async function GET(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;
  try {
    await ensureTelegramWebhookForOrigin(resolvePublicOrigin(req));
    const status = await getTelegramStatusForUser(auth.userId);
    return NextResponse.json(status);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to load Telegram status" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;
  try {
    await ensureTelegramWebhookForOrigin(resolvePublicOrigin(req));
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "generate") {
      const status = await createTelegramLinkCode(auth.userId);
      return NextResponse.json(status);
    }

    if (action === "verify") {
      const res = await pollAndVerifyTelegramLink(auth.userId);
      return NextResponse.json(res);
    }

    if (action === "test") {
      const testKey = `manual_test:${Date.now()}`;
      const ok = await sendTelegramAlertToUser(
        auth.userId,
        "portfolio",
        testKey,
        `🔔 <b>Test Alert — Stock Advisor</b>\nAccount: <b>${escapeTelegramHtml(auth.userId)}</b>\nYour personal Telegram notifications are working properly!`
      );
      if (!ok) {
        return NextResponse.json(
          { error: "Could not send test message — make sure Telegram is linked and alerts are enabled." },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Telegram action failed" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApproved();
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const status = await updateTelegramPreferences(auth.userId, {
      enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      notifyPortfolio: typeof body.notifyPortfolio === "boolean" ? body.notifyPortfolio : undefined,
      notifyNextDay: typeof body.notifyNextDay === "boolean" ? body.notifyNextDay : undefined,
    });
    return NextResponse.json(status);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to update preferences" }, { status: 500 });
  }
}

export async function DELETE() {
  const auth = await requireApproved();
  if (auth.error) return auth.error;
  try {
    await unlinkTelegramForUser(auth.userId);
    const status = await getTelegramStatusForUser(auth.userId);
    return NextResponse.json(status);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to unlink Telegram" }, { status: 500 });
  }
}
