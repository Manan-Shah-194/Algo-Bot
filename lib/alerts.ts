import { all, one, run } from "./db";
import { ensureTables } from "./schema";
import { sendTelegram } from "./telegram";
import type { Recommendation } from "./types";

export interface Alert {
  id: number;
  ticker: string;
  kind: string;
  message: string;
  created_at: string;
  read: number;
}

/**
 * Track the latest Buy/Hold/Sell call per ticker; raise an alert when it
 * flips. The very first observation of a ticker seeds state silently so a
 * fresh install doesn't flood the feed. Never throws — alerting must not
 * break the recommendation response.
 */
export async function recordSignal(rec: Recommendation): Promise<void> {
  try {
    if (!rec?.ticker || !rec.call || rec.error) return;
    await ensureTables();

    const prev = await one<{ call: string }>(
      "SELECT call FROM signal_state WHERE ticker = ?",
      [rec.ticker]
    );

    if (prev && prev.call !== rec.call) {
      const message = `${rec.ticker}: ${prev.call} → ${rec.call} (${rec.confidence}% confidence, score ${rec.combined_score}/100)`;
      await run(
        "INSERT INTO alerts (ticker, kind, message) VALUES (?, 'signal', ?)",
        [rec.ticker, message]
      );
      // fire-and-forget push
      sendTelegram(`📈 <b>Signal change</b>\n${message}`);
    }

    await run(
      `INSERT INTO signal_state (ticker, call, combined_score, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(ticker) DO UPDATE SET
         call = excluded.call,
         combined_score = excluded.combined_score,
         updated_at = CURRENT_TIMESTAMP`,
      [rec.ticker, rec.call, rec.combined_score]
    );
  } catch (e) {
    console.error("recordSignal failed:", e);
  }
}

export async function getAlerts(limit = 50, userId?: string): Promise<{ alerts: Alert[]; unread: number }> {
  await ensureTables();

  const userFilter = userId ? " AND user_id = ?" : "";
  const userParams = userId ? [userId] : [];

  const relevantTickers = await all<{ ticker: string }>(
    `SELECT DISTINCT ticker FROM (
       SELECT symbol AS ticker FROM fin_watchlist WHERE kind = 'stock'${userFilter}
       UNION
       SELECT ticker FROM holdings WHERE quantity > 0${userFilter}
     )`,
    [...userParams, ...userParams]
  ).catch(() => [] as { ticker: string }[]);

  let alerts: Alert[];
  if (relevantTickers.length > 0) {
    const placeholders = relevantTickers.map(() => "?").join(",");
    const tickers = relevantTickers.map(r => r.ticker);
    alerts = await all<Alert>(
      `SELECT * FROM alerts WHERE ticker IN (${placeholders}) ORDER BY id DESC LIMIT ?`,
      [...tickers, limit]
    );
  } else {
    alerts = await all<Alert>(
      "SELECT * FROM alerts ORDER BY id DESC LIMIT ?",
      [limit]
    );
  }

  const unreadCount = alerts.filter(a => !a.read).length;
  return { alerts, unread: unreadCount };
}

export async function markAllRead(userId?: string): Promise<void> {
  await ensureTables();
  if (userId) {
    await run("UPDATE alerts SET read = 1 WHERE read = 0 AND user_id = ?", [userId]);
  } else {
    await run("UPDATE alerts SET read = 1 WHERE read = 0");
  }
}
