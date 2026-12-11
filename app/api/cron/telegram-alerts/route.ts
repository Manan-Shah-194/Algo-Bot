import { NextRequest, NextResponse } from "next/server";
import { gradePendingPredictions } from "@/lib/next-day-picks";
import { currentISTClock } from "@/lib/next-day-picks/tracker";
import { isTradingDateISO } from "@/lib/next-day-picks/nse-data";
import { getActiveTelegramSubscribers } from "@/lib/telegram";
import { evaluateUserNotifications } from "@/lib/notify-evaluator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Evaluates alerts & pushes personal Telegram messages for every subscriber
 * independently (each user receives only their own holdings/watchlist & subscribed picks).
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const { iso: today } = currentISTClock();
  const force = req.nextUrl.searchParams.get("force") === "1";
  if (!isTradingDateISO(today) && !force) {
    return NextResponse.json({ ok: true, skipped: true, reason: "Non-trading day", today });
  }

  try {
    await gradePendingPredictions().catch(() => {});
    const subscribers = await getActiveTelegramSubscribers();
    let totalSent = 0;

    for (const sub of subscribers) {
      const res = await evaluateUserNotifications(sub.user_id, {
        skipGrade: true,
        pushTelegram: true,
      }).catch(() => null);
      if (res) totalSent += res.telegram_sent;
    }

    return NextResponse.json({
      ok: true,
      subscribers: subscribers.length,
      telegram_sent: totalSent,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Telegram alerts cron failed" }, { status: 500 });
  }
}
