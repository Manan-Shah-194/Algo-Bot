import { all, one, run } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getProvider } from "@/lib/data-providers";
import { getRecommendation } from "@/lib/recommend";
import { INDEX_SYMBOLS, isValidStock } from "@/lib/universe";
import {
  getLockedReport,
  getPredictionsForDate,
  getTargetDate,
  gradePendingPredictions,
} from "@/lib/next-day-picks";
import {
  escapeTelegramHtml,
  sendTelegramAlertToUser,
  type TelegramAlertCategory,
} from "@/lib/telegram";

export interface AppNotification {
  id: string;
  type: "buy_signal" | "sell_signal" | "stop_loss" | "target_hit" | "signal_change" | "scan_complete";
  priority: "critical" | "high" | "medium" | "low";
  ticker: string;
  title: string;
  message: string;
  action: string;
  href?: string;
  timestamp: string;
}

interface ThesisRow {
  ticker: string;
  target_price: number | null;
  invalidation_price: number | null;
}

function todayISTDate(): string {
  return new Date(Date.now() + 19800 * 1000).toISOString().slice(0, 10);
}

function pDirLabel(dir: string): string {
  return dir === "bearish" ? "Bearish" : "Bullish";
}

function formatTelegramAlert(
  emoji: string,
  title: string,
  message: string,
  action: string
): string {
  return `${emoji} <b>${escapeTelegramHtml(title)}</b>\n${escapeTelegramHtml(message)}\n<i>${escapeTelegramHtml(action)}</i>`;
}

async function persistAlertOnce(
  userId: string,
  ticker: string,
  kind: string,
  message: string,
  dateIso: string
): Promise<boolean> {
  try {
    const existing = await one<{ id: number }>(
      "SELECT id FROM alerts WHERE user_id = ? AND ticker = ? AND kind = ? AND substr(created_at, 1, 10) = ?",
      [userId, ticker, kind, dateIso]
    );
    if (!existing) {
      await run(
        "INSERT INTO alerts (ticker, kind, message, user_id) VALUES (?, ?, ?, ?)",
        [ticker, kind, message, userId]
      );
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface EvaluateUserNotificationsResult {
  notifications: AppNotification[];
  count: number;
  checked_at: string;
  holdings_checked: number;
  watchlist_checked: number;
  telegram_sent: number;
}

/**
 * Evaluates holdings, watchlist, thesis invalidations/targets, Tomorrow's Picks hits,
 * and broad BUY signals strictly scoped to `userId`. Pushes newly triggered alerts
 * exclusively to `userId`'s linked Telegram chat (if connected & enabled).
 */
export async function evaluateUserNotifications(
  userId: string,
  options?: { skipGrade?: boolean; pushTelegram?: boolean }
): Promise<EvaluateUserNotificationsResult> {
  await ensureTables();
  const pushTelegram = options?.pushTelegram ?? true;
  const notifications: AppNotification[] = [];
  const seenTickersByType = new Set<string>();
  const now = new Date().toISOString();
  const dateKey = todayISTDate();
  let telegramSent = 0;

  const maybePushTelegram = async (
    category: TelegramAlertCategory,
    eventKey: string,
    emoji: string,
    title: string,
    message: string,
    action: string
  ) => {
    if (!pushTelegram) return;
    const sent = await sendTelegramAlertToUser(
      userId,
      category,
      eventKey,
      formatTelegramAlert(emoji, title, message, action)
    ).catch(() => false);
    if (sent) telegramSent++;
  };

  const [holdings, watchlist, theses] = await Promise.all([
    all<{ ticker: string; quantity: number; avg_buy_price: number }>(
      "SELECT ticker, quantity, avg_buy_price FROM holdings WHERE user_id = ?",
      [userId]
    ),
    all<{ symbol: string }>(
      "SELECT symbol FROM fin_watchlist WHERE kind = 'stock' AND user_id = ? ORDER BY id DESC",
      [userId]
    ),
    all<ThesisRow>(
      "SELECT ticker, target_price, invalidation_price FROM thesis WHERE user_id = ?",
      [userId]
    ).catch(() => [] as ThesisRow[]),
  ]);

  // Clean up any stale Buy/Sell alerts previously created for market indices
  try {
    const idxList = [...INDEX_SYMBOLS];
    const placeholders = idxList.map(() => "?").join(",");
    await run(
      `DELETE FROM alerts WHERE user_id = ? AND UPPER(ticker) IN (${placeholders}) AND kind IN ('buy_signal', 'sell_signal')`,
      [userId, ...idxList]
    );
  } catch { /* non-fatal */ }

  const thesisMap = new Map<string, ThesisRow>();
  for (const t of theses) thesisMap.set(t.ticker.toUpperCase(), t);

  const holdingTickers = new Set(holdings.map((h) => h.ticker.toUpperCase()));
  const watchlistTickers = new Set(watchlist.map((w) => w.symbol.toUpperCase()));
  const provider = getProvider();

  // 1. Holdings: Sell, Buy/Add, Thesis SL/Target
  await Promise.allSettled(
    holdings.map(async (h) => {
      try {
        const [quote, rec] = await Promise.all([
          provider.getQuote(h.ticker),
          getRecommendation(h.ticker).catch(() => null),
        ]);
        if (!quote) return;

        const sym = h.ticker.toUpperCase();
        const pnlPct = h.avg_buy_price > 0 ? ((quote.ltp - h.avg_buy_price) / h.avg_buy_price) * 100 : 0;
        const th = thesisMap.get(sym);
        const href = `/stock/${encodeURIComponent(h.ticker)}`;

        if (rec && rec.call === "Sell" && rec.confidence >= 55) {
          const title = `SELL Signal: ${h.ticker}`;
          const msg = `AI recommends selling ${h.ticker} (${rec.confidence}% conf). P&L: ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%. ${rec.reasoning?.split(".")[0] || ""}`;
          const action = "Review and consider exiting position";
          notifications.push({
            id: `sell_${sym}_${dateKey}`,
            type: "sell_signal",
            priority: rec.confidence >= 75 ? "critical" : "high",
            ticker: h.ticker,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          seenTickersByType.add(`sell:${sym}`);
          const isNew = await persistAlertOnce(userId, h.ticker, "sell_signal", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `sell:${sym}:${dateKey}`, "🔴", title, msg, action);
        } else if (rec && rec.call === "Buy" && rec.confidence >= 60) {
          const title = `BUY / Add Signal: ${h.ticker}`;
          const msg = `Strong BUY on holding ${h.ticker} (${rec.confidence}% conf, score ${rec.combined_score}/100). P&L: ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%.`;
          const action = "Consider scaling in on dips";
          notifications.push({
            id: `buy_hold_${sym}_${dateKey}`,
            type: "buy_signal",
            priority: rec.confidence >= 75 ? "high" : "medium",
            ticker: h.ticker,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          seenTickersByType.add(`buy:${sym}`);
          const isNew = await persistAlertOnce(userId, h.ticker, "buy_signal", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `buy_hold:${sym}:${dateKey}`, "🟢", title, msg, action);
        }

        const slPrice = th?.invalidation_price;
        if (slPrice != null && slPrice > 0 && quote.ltp <= slPrice) {
          const title = `Thesis Stop Hit: ${h.ticker}`;
          const msg = `${h.ticker} breached your thesis invalidation price ₹${slPrice.toFixed(2)} (LTP: ₹${quote.ltp.toFixed(2)}, P&L: ${pnlPct.toFixed(1)}%).`;
          const action = "Review stop loss & thesis";
          notifications.push({
            id: `stoploss_thesis_${sym}_${dateKey}`,
            type: "stop_loss",
            priority: "critical",
            ticker: h.ticker,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          const isNew = await persistAlertOnce(userId, h.ticker, "stop_loss", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `sl_thesis:${sym}:${dateKey}`, "🚨", title, msg, action);
        } else if ((slPrice == null || slPrice <= 0) && pnlPct <= -15) {
          const title = `Stop Loss Alert: ${h.ticker}`;
          const msg = `${h.ticker} is down ${pnlPct.toFixed(1)}% from your avg buy ₹${h.avg_buy_price.toFixed(2)} (LTP: ₹${quote.ltp.toFixed(2)}).`;
          const action = "Review stop loss levels";
          notifications.push({
            id: `stoploss_${sym}_${dateKey}`,
            type: "stop_loss",
            priority: pnlPct <= -25 ? "critical" : "high",
            ticker: h.ticker,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          const isNew = await persistAlertOnce(userId, h.ticker, "stop_loss", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `sl:${sym}:${dateKey}`, "🚨", title, msg, action);
        }

        const tgtPrice = th?.target_price;
        if (tgtPrice != null && tgtPrice > 0 && quote.ltp >= tgtPrice) {
          const title = `Target Reached: ${h.ticker}`;
          const msg = `${h.ticker} reached your thesis target ₹${tgtPrice.toFixed(2)} (LTP: ₹${quote.ltp.toFixed(2)}, +${pnlPct.toFixed(1)}%).`;
          const action = "Consider booking profits or trailing stop";
          notifications.push({
            id: `target_thesis_${sym}_${dateKey}`,
            type: "target_hit",
            priority: "high",
            ticker: h.ticker,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          const isNew = await persistAlertOnce(userId, h.ticker, "target_hit", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `tgt_thesis:${sym}:${dateKey}`, "🎯", title, msg, action);
        } else if ((tgtPrice == null || tgtPrice <= 0) && pnlPct >= 25 && rec && rec.call !== "Buy") {
          const title = `Target Hit: ${h.ticker} +${pnlPct.toFixed(1)}%`;
          const msg = `${h.ticker} is up +${pnlPct.toFixed(1)}% and is rated ${rec.call}. Consider booking partial profits.`;
          const action = "Consider partial profit booking";
          notifications.push({
            id: `target_${sym}_${dateKey}`,
            type: "target_hit",
            priority: "high",
            ticker: h.ticker,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          const isNew = await persistAlertOnce(userId, h.ticker, "target_hit", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `tgt:${sym}:${dateKey}`, "🎯", title, msg, action);
        }
      } catch {
        // non-fatal per-holding failure
      }
    })
  );

  // 2. Watchlist stocks (most-recently-added first, up to 30, excluding indices): Buy & Sell
  const watchlistOnly = watchlist.filter(
    (w) => isValidStock(w.symbol) && !holdingTickers.has(w.symbol.toUpperCase())
  );
  await Promise.allSettled(
    watchlistOnly.slice(0, 30).map(async (w) => {
      try {
        const rec = await getRecommendation(w.symbol).catch(() => null);
        if (!rec) return;

        const sym = w.symbol.toUpperCase();
        const href = `/stock/${encodeURIComponent(w.symbol)}`;

        if (rec.call === "Buy" && rec.confidence >= 55) {
          const quote = await provider.getQuote(w.symbol).catch(() => null);
          const title = `BUY Signal: ${w.symbol}`;
          const msg = `BUY Signal on watchlist ${w.symbol} (${rec.confidence}% conf, score ${rec.combined_score}/100). LTP: ₹${quote?.ltp?.toFixed(2) || "N/A"}. ${rec.reasoning?.split(".")[0] || ""}`;
          const action = "Review for fresh entry";
          notifications.push({
            id: `buy_${sym}_${dateKey}`,
            type: "buy_signal",
            priority: rec.confidence >= 70 ? "high" : "medium",
            ticker: w.symbol,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          seenTickersByType.add(`buy:${sym}`);
          const isNew = await persistAlertOnce(userId, w.symbol, "buy_signal", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `buy_wl:${sym}:${dateKey}`, "🟢", title, msg, action);
        } else if (rec.call === "Sell" && rec.confidence >= 65) {
          const quote = await provider.getQuote(w.symbol).catch(() => null);
          const title = `SELL Signal: ${w.symbol}`;
          const msg = `SELL Warning on watchlist ${w.symbol} (${rec.confidence}% conf). LTP: ₹${quote?.ltp?.toFixed(2) || "N/A"}. ${rec.reasoning?.split(".")[0] || ""}`;
          const action = "Avoid fresh longs / watch breakdown";
          notifications.push({
            id: `sell_wl_${sym}_${dateKey}`,
            type: "sell_signal",
            priority: "medium",
            ticker: w.symbol,
            title,
            message: msg,
            action,
            href,
            timestamp: now,
          });
          seenTickersByType.add(`sell:${sym}`);
          const isNew = await persistAlertOnce(userId, w.symbol, "sell_signal", msg, dateKey);
          if (isNew) await maybePushTelegram("portfolio", `sell_wl:${sym}:${dateKey}`, "🔴", title, msg, action);
        }
      } catch {
        // non-fatal per-watchlist failure
      }
    })
  );

  // 3. Locked Tomorrow's Picks + Live Intraday Target / Partial / SL hits
  try {
    if (!options?.skipGrade) {
      await gradePendingPredictions().catch(() => {});
    }
    const targetDate = getTargetDate();
    const [lockedAll, lockedLiquid, preds] = await Promise.all([
      getLockedReport(targetDate, "all_nse"),
      getLockedReport(targetDate, "liquid"),
      getPredictionsForDate(targetDate),
    ]);
    const locked = lockedAll ?? lockedLiquid;

    if (locked?.report) {
      for (const p of locked.report.top_bullish.slice(0, 5)) {
        const sym = p.symbol.toUpperCase();
        if (seenTickersByType.has(`buy:${sym}`)) continue;
        const title = `Next-Day BUY: ${p.symbol}`;
        const msg = `Tomorrow's Pick BUY (${targetDate}): ${p.symbol} (${p.conviction.toUpperCase()}) · Entry ₹${p.entry_price}, Target +${p.target_pct}%, SL -${p.stop_loss_pct}%`;
        const action = "Open Tomorrow's Picks";
        notifications.push({
          id: `ndp_buy_${sym}_${targetDate}`,
          type: "buy_signal",
          priority: p.conviction === "high" ? "high" : "medium",
          ticker: p.symbol,
          title,
          message: msg,
          action,
          href: `/stock/${encodeURIComponent(p.symbol)}`,
          timestamp: now,
        });
        seenTickersByType.add(`buy:${sym}`);
        const isNew = await persistAlertOnce(userId, p.symbol, "buy_signal", msg, dateKey);
        if (isNew) await maybePushTelegram("next_day", `ndp_buy:${sym}:${targetDate}`, "📈", title, msg, action);
      }
    }

    for (const pred of preds) {
      const sym = pred.symbol.toUpperCase();
      if (pred.status === "target_hit" || pred.status === "partial_hit") {
        const label = pred.status === "target_hit" ? "TARGET HIT" : "PARTIAL TARGET HIT";
        const retStr = pred.actual_return_pct != null ? ` (${pred.actual_return_pct >= 0 ? "+" : ""}${pred.actual_return_pct}%)` : "";
        const title = `${label}: ${pred.symbol}`;
        const msg = `${pDirLabel(pred.direction)} pick ${pred.symbol} ${label}${retStr} for ${pred.target_date}.`;
        const action = "View live tracker";
        notifications.push({
          id: `ndp_${pred.status}_${sym}_${pred.target_date}`,
          type: "target_hit",
          priority: pred.status === "target_hit" ? "high" : "medium",
          ticker: pred.symbol,
          title,
          message: msg,
          action,
          href: "/next-day-picks",
          timestamp: now,
        });
        const isNew = await persistAlertOnce(userId, pred.symbol, "target_hit", msg, dateKey);
        if (isNew) await maybePushTelegram("next_day", `ndp_${pred.status}:${sym}:${pred.target_date}`, "🎯", title, msg, action);
      } else if (pred.status === "sl_hit") {
        const title = `Next-Day SL Hit: ${pred.symbol}`;
        const msg = `${pDirLabel(pred.direction)} pick ${pred.symbol} hit SL (-${pred.stop_loss_pct}%) on ${pred.target_date}.`;
        const action = "View live tracker";
        notifications.push({
          id: `ndp_sl_${sym}_${pred.target_date}`,
          type: "stop_loss",
          priority: "high",
          ticker: pred.symbol,
          title,
          message: msg,
          action,
          href: "/next-day-picks",
          timestamp: now,
        });
        const isNew = await persistAlertOnce(userId, pred.symbol, "stop_loss", msg, dateKey);
        if (isNew) await maybePushTelegram("next_day", `ndp_sl:${sym}:${pred.target_date}`, "🛑", title, msg, action);
      }
    }
  } catch {
    // non-fatal
  }

  // 4. Broad recent BUY signals from Screener/Stock analysis (routed to `next_day` preference)
  try {
    const recentBuys = await all<{
      ticker: string;
      combined_score: number;
      confidence: number | null;
      created_at: string;
    }>(
      `SELECT ticker, combined_score, confidence, created_at
       FROM rec_history
       WHERE call = 'Buy'
         AND COALESCE(confidence, 0) >= 60
         AND created_at >= datetime('now', '-24 hours')
       ORDER BY confidence DESC, combined_score DESC, id DESC
       LIMIT 20`
    );

    let addedBroad = 0;
    for (const r of recentBuys) {
      if (addedBroad >= 5) break;
      const sym = r.ticker.toUpperCase();
      if (!isValidStock(sym) || holdingTickers.has(sym) || watchlistTickers.has(sym) || seenTickersByType.has(`buy:${sym}`)) continue;

      const conf = r.confidence ?? 60;
      const title = `BUY Signal: ${r.ticker}`;
      const msg = `Market BUY Signal: ${r.ticker} (${conf}% conf, score ${r.combined_score}/100).`;
      const action = "Inspect trade setup";
      notifications.push({
        id: `market_buy_${sym}_${dateKey}`,
        type: "buy_signal",
        priority: conf >= 75 ? "high" : "medium",
        ticker: r.ticker,
        title,
        message: msg,
        action,
        href: `/stock/${encodeURIComponent(r.ticker)}`,
        timestamp: now,
      });
      seenTickersByType.add(`buy:${sym}`);
      const isNew = await persistAlertOnce(userId, r.ticker, "buy_signal", msg, dateKey);
      if (isNew) await maybePushTelegram("next_day", `market_buy:${sym}:${dateKey}`, "💡", title, msg, action);
      addedBroad++;
    }
  } catch {
    // non-fatal
  }

  const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
  notifications.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  return {
    notifications,
    count: notifications.length,
    checked_at: now,
    holdings_checked: holdings.length,
    watchlist_checked: watchlistOnly.length,
    telegram_sent: telegramSent,
  };
}
