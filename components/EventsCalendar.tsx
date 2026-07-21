"use client";

import { useEffect, useState } from "react";

interface CalendarEvents {
  symbol: string;
  earnings_date: string | null;
  ex_dividend_date: string | null;
  dividend_date: string | null;
}

interface Event {
  symbol: string;
  kind: "Earnings" | "Ex-Dividend" | "Dividend Pay";
  date: string;
}

const INDICES = new Set(["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCAP"]);

function daysAway(date: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(date + "T00:00:00").getTime() - today.getTime()) / 86_400_000);
}

function fmtDate(date: string): string {
  return new Date(date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const KIND_ICONS: Record<Event["kind"], string> = {
  Earnings: "📈",
  "Ex-Dividend": "💰",
  "Dividend Pay": "🏦",
};

export default function EventsCalendar() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [hRes, wRes] = await Promise.allSettled([
          fetch("/api/holdings").then((r) => (r.ok ? r.json() : [])),
          fetch("/api/markets/watchlist").then((r) => (r.ok ? r.json() : [])),
        ]);
        const holdings: { ticker: string }[] = hRes.status === "fulfilled" ? hRes.value : [];
        const watchlist: { symbol: string; kind: string }[] = wRes.status === "fulfilled" ? wRes.value : [];
        const symbols = [
          ...new Set([
            ...holdings.map((h) => h.ticker.toUpperCase()),
            ...watchlist.filter((w) => w.kind === "stock").map((w) => w.symbol.toUpperCase()),
          ]),
        ].filter((s) => !INDICES.has(s));

        const collected: Event[] = [];
        await Promise.allSettled(
          symbols.map(async (sym) => {
            const res = await fetch(`/api/markets/calendar?sym=${encodeURIComponent(sym)}`);
            if (!res.ok) return;
            const cal: CalendarEvents = await res.json();
            if (cal.earnings_date && daysAway(cal.earnings_date) >= 0)
              collected.push({ symbol: sym, kind: "Earnings", date: cal.earnings_date });
            if (cal.ex_dividend_date && daysAway(cal.ex_dividend_date) >= 0)
              collected.push({ symbol: sym, kind: "Ex-Dividend", date: cal.ex_dividend_date });
            if (cal.dividend_date && daysAway(cal.dividend_date) >= 0)
              collected.push({ symbol: sym, kind: "Dividend Pay", date: cal.dividend_date });
          })
        );
        collected.sort((a, b) => a.date.localeCompare(b.date));
        if (!cancelled) setEvents(collected);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading || events.length === 0) return null;

  return (
    <div className="mt-10">
      <h2 className="text-lg font-bold text-navy-950 dark:text-slate-100 mb-1">📅 Upcoming Events</h2>
      <p className="text-sm text-slate-400 dark:text-slate-500 mb-4">
        Earnings and dividend dates for your holdings and watchlist.
      </p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {events.map((e, i) => {
          const d = daysAway(e.date);
          return (
            <a
              key={i}
              href={`/stock/${encodeURIComponent(e.symbol)}`}
              className="flex items-center gap-3 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow p-3"
            >
              <span className="text-xl">{KIND_ICONS[e.kind]}</span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">{e.symbol}</div>
                <div className="text-xs text-slate-400 dark:text-slate-500">{e.kind} · {fmtDate(e.date)}</div>
              </div>
              <span className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full ${
                d <= 3
                  ? "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
                  : d <= 7
                  ? "bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400"
                  : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400"
              }`}>
                {d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d}d`}
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
