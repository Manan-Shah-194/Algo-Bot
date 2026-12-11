import { NextRequest, NextResponse } from "next/server";
import {
  generateAINextDayPicks,
  getTargetDate,
  getLockedReport,
  isFinalizedAfter7PM,
  currentISTClock,
} from "@/lib/next-day-picks";
import { isTradingDateISO } from "@/lib/next-day-picks/nse-data";
import { broadcastNextDayPicksToTelegram } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Scheduled job for 7:00 PM IST (13:30 UTC) Mon-Fri.
 * Scans post-market NSE/Yahoo data, locks tomorrow's picks in Turso so they remain
 * constant through the next trading day, and grades completed predictions.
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

  const targetDate = getTargetDate();
  if (!force) {
    const existing = await getLockedReport(targetDate, "all_nse");
    if (existing?.locked && isFinalizedAfter7PM(existing.locked_at, today)) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "Already locked for target date",
        target_date: targetDate,
        locked_at: existing.locked_at,
      });
    }
  }

  try {
    const report = await generateAINextDayPicks("all_nse", { force: true, lock: true });
    const telegramNotified = await broadcastNextDayPicksToTelegram(report).catch(() => 0);
    return NextResponse.json({
      ok: true,
      scope: "all_nse",
      total_scanned: report.total_scanned,
      target_date: report.target_date,
      data_from_date: report.data_from_date,
      bullish: report.top_bullish.length,
      bearish: report.top_bearish.length,
      locked_at: report.locked_at,
      telegram_notified: telegramNotified,
    });
  } catch (e: any) {
    console.error("[cron/next-day-picks] Failed:", e);
    return NextResponse.json({ error: e?.message || "Cron scan failed" }, { status: 500 });
  }
}
