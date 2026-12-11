import { generateAINextDayPicks } from "./ai-picks";
import { getTargetDate, isTradingDateISO } from "./nse-data";
import { currentISTClock, getLockedReport, isFinalizedAfter7PM } from "./tracker";
import { broadcastNextDayPicksToTelegram } from "../telegram";

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let lastAttemptDate: string | null = null;

/**
 * Local/VPS scheduler: checks every 5 minutes and automatically runs + locks
 * Tomorrow's Picks (All ~2,000+ NSE stocks) at 7:00 PM IST (19:00) on trading days.
 */
export function startNextDayScheduler(): void {
  if (schedulerTimer) return;

  const checkAndRun = async () => {
    try {
      const { iso: today, hours } = currentISTClock();
      if (!isTradingDateISO(today)) return;
      if (hours < 19) return; // wait until 7:00 PM IST

      const targetDate = getTargetDate();
      if (lastAttemptDate === targetDate) return;

      const existing = await getLockedReport(targetDate, "all_nse");
      if (existing?.locked && isFinalizedAfter7PM(existing.locked_at, today)) {
        lastAttemptDate = targetDate;
        return;
      }

      lastAttemptDate = targetDate;
      console.log(`[next-day-scheduler] 7 PM IST All-NSE (2000+) auto-scan starting for ${targetDate}...`);
      const report = await generateAINextDayPicks("all_nse", { force: true, lock: true });
      const tgSent = await broadcastNextDayPicksToTelegram(report).catch(() => 0);
      console.log(
        `[next-day-scheduler] Locked ${report.top_bullish.length} bullish + ${report.top_bearish.length} bearish picks (all_nse, ${report.total_scanned} scanned) for ${report.target_date} · Telegram notified: ${tgSent}`
      );
    } catch (err) {
      lastAttemptDate = null;
      console.warn("[next-day-scheduler] Auto-scan failed:", (err as Error).message);
    }
  };

  // Run a check 20s after boot, then every 5 minutes
  setTimeout(checkAndRun, 20_000);
  schedulerTimer = setInterval(checkAndRun, 5 * 60 * 1000);
}
