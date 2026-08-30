import { NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { all } from "@/lib/db";
import { getProvider } from "@/lib/data-providers";
import { getRecommendation } from "@/lib/recommend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Notification {
  id: string;
  type: "buy_signal" | "sell_signal" | "stop_loss" | "target_hit" | "signal_change";
  priority: "critical" | "high" | "medium" | "low";
  ticker: string;
  title: string;
  message: string;
  action: string;
  timestamp: string;
}

export async function GET() {
  const auth = await requireApproved(); if (auth.error) return auth.error;

  try {
    const notifications: Notification[] = [];
    const now = new Date().toISOString();

    const holdings = await all(
      "SELECT ticker, quantity, avg_buy_price FROM holdings WHERE user_id = ?",
      [auth.userId]
    ) as { ticker: string; quantity: number; avg_buy_price: number }[];

    const watchlist = await all(
      "SELECT symbol FROM fin_watchlist WHERE kind = 'stock' AND user_id = ?",
      [auth.userId]
    ) as { symbol: string }[];

    const holdingTickers = new Set(holdings.map(h => h.ticker.toUpperCase()));
    const provider = getProvider();

    await Promise.allSettled(
      holdings.map(async (h) => {
        try {
          const [quote, rec] = await Promise.all([
            provider.getQuote(h.ticker),
            getRecommendation(h.ticker).catch(() => null),
          ]);

          if (!quote || !rec) return;

          const pnlPct = ((quote.ltp - h.avg_buy_price) / h.avg_buy_price) * 100;

          if (rec.call === "Sell" && rec.confidence >= 60) {
            notifications.push({
              id: `sell_${h.ticker}_${Date.now()}`,
              type: "sell_signal",
              priority: rec.confidence >= 80 ? "critical" : "high",
              ticker: h.ticker,
              title: `SELL Signal: ${h.ticker}`,
              message: `AI recommends selling ${h.ticker} (confidence: ${rec.confidence}%). Current P&L: ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%. ${rec.reasoning?.split(".")[0] || ""}`,
              action: "Review and consider exiting position",
              timestamp: now,
            });
          }

          if (pnlPct <= -15) {
            notifications.push({
              id: `stoploss_${h.ticker}_${Date.now()}`,
              type: "stop_loss",
              priority: pnlPct <= -25 ? "critical" : "high",
              ticker: h.ticker,
              title: `Stop Loss Alert: ${h.ticker}`,
              message: `${h.ticker} is down ${pnlPct.toFixed(1)}% from your buy price. Current: ₹${quote.ltp.toFixed(2)}, Avg buy: ₹${h.avg_buy_price.toFixed(2)}`,
              action: "Review stop loss levels",
              timestamp: now,
            });
          }

          if (pnlPct >= 30 && rec.call !== "Buy") {
            notifications.push({
              id: `target_${h.ticker}_${Date.now()}`,
              type: "target_hit",
              priority: "medium",
              ticker: h.ticker,
              title: `Target Hit: ${h.ticker} +${pnlPct.toFixed(1)}%`,
              message: `${h.ticker} has gained ${pnlPct.toFixed(1)}% and is not rated Buy anymore. Consider booking partial profits.`,
              action: "Consider partial profit booking",
              timestamp: now,
            });
          }
        } catch {}
      })
    );

    const watchlistOnly = watchlist.filter(w => !holdingTickers.has(w.symbol.toUpperCase()));

    await Promise.allSettled(
      watchlistOnly.slice(0, 20).map(async (w) => {
        try {
          const rec = await getRecommendation(w.symbol).catch(() => null);
          if (!rec) return;

          if (rec.call === "Buy" && rec.confidence >= 65) {
            const quote = await provider.getQuote(w.symbol);
            notifications.push({
              id: `buy_${w.symbol}_${Date.now()}`,
              type: "buy_signal",
              priority: rec.confidence >= 80 ? "high" : "medium",
              ticker: w.symbol,
              title: `BUY Signal: ${w.symbol}`,
              message: `AI recommends buying ${w.symbol} (confidence: ${rec.confidence}%). LTP: ₹${quote?.ltp?.toFixed(2) || "N/A"}. ${rec.reasoning?.split(".")[0] || ""}`,
              action: "Review for fresh entry",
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
