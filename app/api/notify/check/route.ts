import { NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { all, one, run } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getProvider } from "@/lib/data-providers";
import { getRecommendation } from "@/lib/recommend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

async function persistAlertOnce(
  userId: string,
  ticker: string,
  kind: string,
  message: string,
  dateIso: string
): Promise<void> {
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
    }
  } catch {
    // non-fatal
  }
}

export async function GET() {
  const auth = await requireApproved();
  if (auth.error) return auth.error;

  try {
    await ensureTables();
    const notifications: AppNotification[] = [];
    const now = new Date().toISOString();
    const dateKey = todayISTDate();

    const [holdings, watchlist, theses] = await Promise.all([
      all<{ ticker: string; quantity: number; avg_buy_price: number }>(
        "SELECT ticker, quantity, avg_buy_price FROM holdings WHERE user_id = ?",
        [auth.userId]
      ),
      all<{ symbol: string }>(
        "SELECT symbol FROM fin_watchlist WHERE kind = 'stock' AND user_id = ?",
        [auth.userId]
      ),
      all<ThesisRow>(
        "SELECT ticker, target_price, invalidation_price FROM thesis WHERE user_id = ?",
        [auth.userId]
      ).catch(() => [] as ThesisRow[]),
    ]);

    const thesisMap = new Map<string, ThesisRow>();
    for (const t of theses) thesisMap.set(t.ticker.toUpperCase(), t);

    const holdingTickers = new Set(holdings.map(h => h.ticker.toUpperCase()));
    const provider = getProvider();

    await Promise.allSettled(
      holdings.map(async (h) => {
        try {
          const [quote, rec] = await Promise.all([
            provider.getQuote(h.ticker),
            getRecommendation(h.ticker).catch(() => null),
          ]);
          if (!quote) return;

          const pnlPct = h.avg_buy_price > 0 ? ((quote.ltp - h.avg_buy_price) / h.avg_buy_price) * 100 : 0;
          const th = thesisMap.get(h.ticker.toUpperCase());
          const href = `/stock/${encodeURIComponent(h.ticker)}`;

          // 1. Sell signal
          if (rec && rec.call === "Sell" && rec.confidence >= 60) {
            const msg = `AI recommends selling ${h.ticker} (${rec.confidence}% conf). P&L: ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%. ${rec.reasoning?.split(".")[0] || ""}`;
            notifications.push({
              id: `sell_${h.ticker}_${dateKey}`,
              type: "sell_signal",
              priority: rec.confidence >= 80 ? "critical" : "high",
              ticker: h.ticker,
              title: `SELL Signal: ${h.ticker}`,
              message: msg,
              action: "Review and consider exiting position",
              href,
              timestamp: now,
            });
            await persistAlertOnce(auth.userId, h.ticker, "sell_signal", msg, dateKey);
          }

          // 2. Stop-loss check (prefer user's thesis invalidation_price if set, else -15%)
          const slPrice = th?.invalidation_price;
          if (slPrice != null && slPrice > 0 && quote.ltp <= slPrice) {
            const msg = `${h.ticker} breached your thesis invalidation price ₹${slPrice.toFixed(2)} (LTP: ₹${quote.ltp.toFixed(2)}, P&L: ${pnlPct.toFixed(1)}%).`;
            notifications.push({
              id: `stoploss_thesis_${h.ticker}_${dateKey}`,
              type: "stop_loss",
              priority: "critical",
              ticker: h.ticker,
              title: `Thesis Stop Hit: ${h.ticker}`,
              message: msg,
              action: "Review stop loss & thesis",
              href,
              timestamp: now,
            });
            await persistAlertOnce(auth.userId, h.ticker, "stop_loss", msg, dateKey);
          } else if ((slPrice == null || slPrice <= 0) && pnlPct <= -15) {
            const msg = `${h.ticker} is down ${pnlPct.toFixed(1)}% from your avg buy ₹${h.avg_buy_price.toFixed(2)} (LTP: ₹${quote.ltp.toFixed(2)}).`;
            notifications.push({
              id: `stoploss_${h.ticker}_${dateKey}`,
              type: "stop_loss",
              priority: pnlPct <= -25 ? "critical" : "high",
              ticker: h.ticker,
              title: `Stop Loss Alert: ${h.ticker}`,
              message: msg,
              action: "Review stop loss levels",
              href,
              timestamp: now,
            });
            await persistAlertOnce(auth.userId, h.ticker, "stop_loss", msg, dateKey);
          }

          // 3. Target hit check (prefer user's thesis target_price if set, else +30% when no longer Buy)
          const tgtPrice = th?.target_price;
          if (tgtPrice != null && tgtPrice > 0 && quote.ltp >= tgtPrice) {
            const msg = `${h.ticker} reached your thesis target ₹${tgtPrice.toFixed(2)} (LTP: ₹${quote.ltp.toFixed(2)}, +${pnlPct.toFixed(1)}%).`;
            notifications.push({
              id: `target_thesis_${h.ticker}_${dateKey}`,
              type: "target_hit",
              priority: "high",
              ticker: h.ticker,
              title: `Target Reached: ${h.ticker}`,
              message: msg,
              action: "Consider booking profits or trailing stop",
              href,
              timestamp: now,
            });
            await persistAlertOnce(auth.userId, h.ticker, "target_hit", msg, dateKey);
          } else if ((tgtPrice == null || tgtPrice <= 0) && pnlPct >= 30 && rec && rec.call !== "Buy") {
            const msg = `${h.ticker} is up +${pnlPct.toFixed(1)}% and is rated ${rec.call}. Consider booking partial profits.`;
            notifications.push({
              id: `target_${h.ticker}_${dateKey}`,
              type: "target_hit",
              priority: "medium",
              ticker: h.ticker,
              title: `Target Hit: ${h.ticker} +${pnlPct.toFixed(1)}%`,
              message: msg,
              action: "Consider partial profit booking",
              href,
              timestamp: now,
            });
          }
        } catch {}
      })
    );

    const watchlistOnly = watchlist.filter(w => !holdingTickers.has(w.symbol.toUpperCase()));

    await Promise.allSettled(
      watchlistOnly.slice(0, 15).map(async (w) => {
        try {
          const rec = await getRecommendation(w.symbol).catch(() => null);
          if (!rec) return;

          if (rec.call === "Buy" && rec.confidence >= 65) {
            const quote = await provider.getQuote(w.symbol);
            const msg = `AI recommends buying ${w.symbol} (${rec.confidence}% conf). LTP: ₹${quote?.ltp?.toFixed(2) || "N/A"}. ${rec.reasoning?.split(".")[0] || ""}`;
            notifications.push({
              id: `buy_${w.symbol}_${dateKey}`,
              type: "buy_signal",
              priority: rec.confidence >= 80 ? "high" : "medium",
              ticker: w.symbol,
              title: `BUY Signal: ${w.symbol}`,
              message: msg,
              action: "Review for fresh entry",
              href: `/stock/${encodeURIComponent(w.symbol)}`,
              timestamp: now,
            });
          }
        } catch {}
      })
    );

    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    notifications.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return NextResponse.json({
      notifications,
      count: notifications.length,
      checked_at: now,
      holdings_checked: holdings.length,
      watchlist_checked: watchlistOnly.length,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Check failed" }, { status: 500 });
  }
}
