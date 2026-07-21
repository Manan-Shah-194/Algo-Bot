"use client";

import { useEffect, useRef, useState } from "react";

interface Alert {
  id: number;
  ticker: string;
  kind: string;
  message: string;
  created_at: string;
  read: number;
}

function timeAgo(dateStr: string): string {
  const mins = Math.floor((Date.now() - new Date(dateStr + "Z").getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function AlertsBell() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await fetch("/api/alerts");
      if (!res.ok) return;
      const data = await res.json();
      setAlerts(data.alerts || []);
      setUnread(data.unread || 0);
    } catch {}
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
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
    setAlerts((prev) => prev.map((a) => ({ ...a, read: 1 })));
  }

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
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-navy-700">
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Alerts</span>
            {unread > 0 && (
              <button onClick={markAllRead} className="text-xs text-navy-600 dark:text-gold-400 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {alerts.length === 0 ? (
              <p className="px-3 py-6 text-sm text-slate-400 text-center">
                No alerts yet. You&apos;ll see one here when a stock&apos;s Buy/Hold/Sell signal changes.
              </p>
            ) : (
              alerts.map((a) => (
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
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{timeAgo(a.created_at)}</p>
                    </div>
                  </div>
                </a>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
