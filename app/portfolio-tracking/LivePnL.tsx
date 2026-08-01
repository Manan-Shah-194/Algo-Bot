"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useStreamingSocket, type StreamMessage } from "@/hooks/useStreamingSocket";

interface HoldingSummary {
  ticker: string;
  quantity: number;
  avg_buy_price: number;
}

interface LivePnLProps {
  holdings: HoldingSummary[];
}

export default function LivePnL({ holdings }: LivePnLProps) {
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const prevTotalRef = useRef<number | null>(null);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);

  const tickers = holdings.map((h) => h.ticker);

  const onMessage = useCallback((msg: StreamMessage) => {
    if (msg.type === "price_update" && typeof msg.ticker === "string" && typeof msg.price === "number") {
      setLivePrices((prev) => ({ ...prev, [msg.ticker as string]: msg.price as number }));
    }
  }, []);

  const { connected } = useStreamingSocket({ tickers, onMessage, enabled: holdings.length > 0 });

  const totalInvested = holdings.reduce((s, h) => s + h.avg_buy_price * h.quantity, 0);
  const totalCurrent = holdings.reduce((s, h) => {
    const price = livePrices[h.ticker] ?? h.avg_buy_price;
    return s + price * h.quantity;
  }, 0);
  const pnl = totalCurrent - totalInvested;
  const pnlPct = totalInvested > 0 ? (pnl / totalInvested) * 100 : 0;

  useEffect(() => {
    if (prevTotalRef.current !== null && prevTotalRef.current !== totalCurrent) {
      setFlash(totalCurrent > prevTotalRef.current ? "up" : "down");
      const t = setTimeout(() => setFlash(null), 600);
      return () => clearTimeout(t);
    }
    prevTotalRef.current = totalCurrent;
  }, [totalCurrent]);

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

  const isUp = pnl >= 0;

  return (
    <div
      className={`rounded-xl border p-4 transition-colors duration-500 ${
        flash === "up"
          ? "border-emerald-400 bg-emerald-50/50 dark:bg-emerald-900/10"
          : flash === "down"
          ? "border-red-400 bg-red-50/50 dark:bg-red-900/10"
          : "border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900"
      } shadow-card`}
    >
      <div className="flex items-center gap-2 mb-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Live P&L</h3>
        <span className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-400"}`} />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-slate-400 dark:text-slate-500">Invested</p>
          <p className="text-lg font-semibold text-navy-950 dark:text-slate-100">{fmt(totalInvested)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 dark:text-slate-500">Current</p>
          <p className="text-lg font-semibold text-navy-950 dark:text-slate-100">{fmt(totalCurrent)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 dark:text-slate-500">P&L</p>
          <p className={`text-lg font-semibold ${isUp ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
            {isUp ? "+" : ""}{fmt(pnl)}
            <span className="text-sm ml-1">({isUp ? "+" : ""}{pnlPct.toFixed(2)}%)</span>
          </p>
        </div>
      </div>
    </div>
  );
}
