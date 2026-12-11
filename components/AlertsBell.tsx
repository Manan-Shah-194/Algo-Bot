"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useStreamingSocket, type StreamMessage } from "@/hooks/useStreamingSocket";
import { TRIGGER_NOTIFY_CHECK_EVENT } from "./NotificationMonitor";
import { parseTimestampMs, timeAgo } from "@/lib/format";

interface Alert {
  id: number;
  ticker: string;
  kind: string;
  message: string;
  created_at: string;
  read: number;
}

interface LiveAlert {
  id: string;
  ticker: string;
  title: string;
  message: string;
  priority: string;
  timestamp: number;
  read: boolean;
}

export default function AlertsBell() {
  const [dbAlerts, setDbAlerts] = useState<Alert[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<LiveAlert[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [holdingTickers, setHoldingTickers] = useState<string[]>([]);

  // Load holdings tickers for subscription
  useEffect(() => {
    (async () => {
      try {
        const [hRes, wRes] = await Promise.all([
          fetch("/api/holdings"),
          fetch("/api/markets/watchlist"),
        ]);
        const tickers = new Set<string>();
        if (hRes.ok) {
          const holdings = await hRes.json();
          for (const h of holdings) tickers.add(h.ticker);
        }
        if (wRes.ok) {
          const wl = await wRes.json();
          for (const w of (wl.watchlist || wl)) tickers.add(w.ticker || w.symbol);
        }
        setHoldingTickers([...tickers]);
      } catch {}
    })();
  }, []);

  const onMessage = useCallback((msg: StreamMessage) => {
    if (msg.type === "alert") {
      const alert: LiveAlert = {
        id: `live-${Date.now()}-${Math.random()}`,
        ticker: (msg.ticker as string) || "",
        title: (msg.title as string) || "",
        message: (msg.message as string) || "",
        priority: (msg.priority as string) || "low",
        timestamp: (msg.timestamp as number) || Date.now(),
        read: false,
      };
      setLiveAlerts((prev) => [alert, ...prev].slice(0, 50));
      setUnread((u) => u + 1);
    }
  }, []);

  useStreamingSocket({ tickers: holdingTickers, onMessage, enabled: holdingTickers.length > 0 });

  // Initial load from DB + refresh when NotificationMonitor persists new alerts
  useEffect(() => {
    const loadAlerts = async () => {
      try {
        const res = await fetch("/api/alerts");
        if (!res.ok) return;
        const data = await res.json();
        setDbAlerts(data.alerts || []);
        setUnread(data.unread || 0);
      } catch {}
    };
    loadAlerts();
    window.addEventListener("stock-advisor:alerts-updated", loadAlerts);
    return () => window.removeEventListener("stock-advisor:alerts-updated", loadAlerts);
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  async function markAllRead() {
    await fetch("/api/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setUnread(0);
    setDbAlerts((prev) => prev.map((a) => ({ ...a, read: 1 })));
    setLiveAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  }

  async function checkSignalsNow() {
    setChecking(true);
    window.dispatchEvent(new CustomEvent(TRIGGER_NOTIFY_CHECK_EVENT));
    setTimeout(async () => {
      try {
        const res = await fetch("/api/alerts");
        if (res.ok) {
          const data = await res.json();
          setDbAlerts(data.alerts || []);
          setUnread(data.unread || 0);
        }
      } catch {}
      setChecking(false);
    }, 1500);
  }

  // Merge live + DB alerts, sorted by time
  const allAlerts = [
    ...liveAlerts.map((a) => ({
      id: a.id,
      ticker: a.ticker,
      message: a.title || a.message,
      time: a.timestamp,
      read: a.read,
      isLive: true,
    })),
    ...dbAlerts.map((a) => ({
      id: String(a.id),
      ticker: a.ticker,
      message: a.message,
      time: parseTimestampMs(a.created_at),
      read: !!a.read,
      isLive: false,
    })),
  ].sort((a, b) => b.time - a.time).slice(0, 50);

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
        aria-label="Alerts"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-80 max-w-[calc(100vw-2rem)] z-50 bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-600 shadow-cardhover overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-navy-700 gap-2">
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Alerts</span>
            <div className="flex items-center gap-2.5">
              <button
                onClick={checkSignalsNow}
                disabled={checking}
                className="text-xs text-accent-500 dark:text-accent-400 hover:underline disabled:opacity-50"
              >
                {checking ? "Checking…" : "Check Signals"}
              </button>
              {unread > 0 && (
                <button onClick={markAllRead} className="text-xs text-navy-600 dark:text-gold-400 hover:underline">
                  Mark all read
                </button>
              )}
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {allAlerts.length === 0 ? (
              <p className="px-3 py-6 text-sm text-slate-400 text-center">
                No alerts yet. Click &quot;Check Signals&quot; to scan holdings, watchlist, and Tomorrow&apos;s Picks.
              </p>
            ) : (
              allAlerts.map((a) => (
                <a
                  key={a.id}
                  href={`/stock/${encodeURIComponent(a.ticker)}`}
                  className={`block px-3 py-2.5 border-b border-slate-50 dark:border-navy-800 last:border-0 hover:bg-slate-50 dark:hover:bg-navy-800 transition-colors ${
                    !a.read ? "bg-gold-500/5" : ""
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {!a.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-gold-500 shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-sm text-navy-950 dark:text-slate-200 leading-snug">{a.message}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{timeAgo(a.time)}</p>
                    </div>
                  </div>
                </a>
              ))
            )}
          </div>
          <div className="px-3 py-2 border-t border-slate-100 dark:border-navy-700 bg-slate-50 dark:bg-navy-800/50 text-center">
            <Link href="/alerts" onClick={() => setOpen(false)} className="text-xs text-accent-500 dark:text-accent-400 hover:underline">
              Manage Rules &amp; Full Feed →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
