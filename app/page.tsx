"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { formatINR, signPrefix } from "@/lib/format";

interface IndexQuote {
  symbol: string;
  ltp: number;
  change: number;
  change_pct: number;
}

interface Mover {
  symbol: string;
  ltp: number;
  change_pct: number;
}

interface NewsItem {
  title: string;
  link: string;
  source: string;
  pubDate: string | null;
}

const INDICES = [
  { sym: "NIFTY", label: "NIFTY 50" },
  { sym: "SENSEX", label: "SENSEX" },
  { sym: "BANKNIFTY", label: "BANK NIFTY" },
  { sym: "FINNIFTY", label: "FIN NIFTY" },
  { sym: "MIDCAP", label: "MIDCAP" },
  { sym: "NIFTYIT", label: "NIFTY IT" },
];

const WATCHLIST_INDICES = new Set(["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCAP", "NIFTYIT", "NIFTYNEXT50"]);

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return "";
  const mins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function Home() {
  const [indices, setIndices] = useState<Record<string, IndexQuote>>({});
  const [movers, setMovers] = useState<Mover[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);

  const loadIndices = useCallback(async () => {
    const results: Record<string, IndexQuote> = {};
    await Promise.allSettled(
      INDICES.map(async ({ sym }) => {
        const res = await fetch(`/api/markets/quote?sym=${sym}`);
        if (res.ok) results[sym] = await res.json();
      })
    );
    setIndices(results);
  }, []);

  const loadMovers = useCallback(async () => {
    try {
      const wlRes = await fetch("/api/markets/watchlist");
      if (!wlRes.ok) return;
      const watchlist: { symbol: string; kind: string }[] = await wlRes.json();
      const stocks = watchlist
        .filter((w) => w.kind === "stock" && !WATCHLIST_INDICES.has(w.symbol.toUpperCase()))
        .map((w) => w.symbol);
      const quotes: Mover[] = [];
      await Promise.allSettled(
        stocks.map(async (sym) => {
          const res = await fetch(`/api/markets/quote?sym=${encodeURIComponent(sym)}`);
          if (res.ok) {
            const q = await res.json();
            quotes.push({ symbol: sym, ltp: q.ltp, change_pct: q.change_pct });
          }
        })
      );
      quotes.sort((a, b) => b.change_pct - a.change_pct);
      setMovers(quotes);
    } catch {}
  }, []);

  useEffect(() => {
    loadIndices();
    loadMovers();
    fetch("/api/news")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => Array.isArray(data) && setNews(data.slice(0, 5)))
      .catch(() => {});
    const id = setInterval(() => { loadIndices(); loadMovers(); }, 30_000);
    return () => clearInterval(id);
  }, [loadIndices, loadMovers]);

  const gainers = movers.filter((m) => m.change_pct > 0).slice(0, 3);
  const losers = [...movers].reverse().filter((m) => m.change_pct < 0).slice(0, 3);

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-sans">
      <p className="text-slate-500 dark:text-slate-400 mb-8 text-center text-base">
        Personal portfolio analysis and advisory for Indian markets (NSE/BSE)
      </p>

      {/* Index strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
        {INDICES.map(({ sym, label }) => {
          const q = indices[sym];
          return (
            <Link
              key={sym}
              href={`/stock/${sym}`}
              className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow"
            >
              <div className="text-sm text-slate-400 dark:text-slate-400 uppercase tracking-wide mb-1.5 font-medium">{label}</div>
              {q ? (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-xl font-bold text-navy-950 dark:text-slate-100">
                    {q.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </span>
                  <span className={`text-sm font-semibold ${q.change_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                    {signPrefix(q.change)}{q.change.toFixed(2)} ({signPrefix(q.change_pct)}{q.change_pct.toFixed(2)}%)
                  </span>
                </div>
              ) : (
                <div className="h-7 w-32 bg-slate-100 dark:bg-navy-800 rounded animate-pulse" />
              )}
            </Link>
          );
        })}
      </div>

      {/* Movers */}
      <div className="grid sm:grid-cols-2 gap-3 mb-8">
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <h2 className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide mb-3">Top Gainers</h2>
          {movers.length === 0 ? (
            <div className="text-sm text-slate-400 dark:text-slate-500 py-3">
              <div className="h-4 w-40 bg-slate-100 dark:bg-navy-800 rounded animate-pulse" />
            </div>
          ) : gainers.length === 0 ? (
            <p className="text-sm text-slate-400 py-2">No gainers today</p>
          ) : (
            <div className="space-y-2">
              {gainers.map((m) => (
                <Link key={m.symbol} href={`/stock/${encodeURIComponent(m.symbol)}`} className="flex items-center justify-between hover:bg-slate-50 dark:hover:bg-navy-800 rounded-lg px-2 py-1.5 -mx-2 transition-colors">
                  <span className="font-medium text-navy-950 dark:text-slate-100">{m.symbol}</span>
                  <span className="text-sm">
                    <span className="text-slate-500 dark:text-slate-400 mr-2">{formatINR(m.ltp, 2)}</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">+{m.change_pct.toFixed(2)}%</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <h2 className="text-sm font-semibold text-red-500 dark:text-red-400 uppercase tracking-wide mb-3">Top Losers</h2>
          {movers.length === 0 ? (
            <div className="text-sm text-slate-400 dark:text-slate-500 py-3">
              <div className="h-4 w-40 bg-slate-100 dark:bg-navy-800 rounded animate-pulse" />
            </div>
          ) : losers.length === 0 ? (
            <p className="text-sm text-slate-400 py-2">No losers today</p>
          ) : (
            <div className="space-y-2">
              {losers.map((m) => (
                <Link key={m.symbol} href={`/stock/${encodeURIComponent(m.symbol)}`} className="flex items-center justify-between hover:bg-slate-50 dark:hover:bg-navy-800 rounded-lg px-2 py-1.5 -mx-2 transition-colors">
                  <span className="font-medium text-navy-950 dark:text-slate-100">{m.symbol}</span>
                  <span className="text-sm">
                    <span className="text-slate-500 dark:text-slate-400 mr-2">{formatINR(m.ltp, 2)}</span>
                    <span className="font-semibold text-red-500 dark:text-red-400">{m.change_pct.toFixed(2)}%</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Latest headlines */}
      {news.length > 0 && (
        <div className="mb-8 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wide">Latest Headlines</h2>
            <Link href="/news" className="text-xs text-accent-500 dark:text-accent-400 hover:underline">All news →</Link>
          </div>
          <div className="space-y-2.5">
            {news.map((item, i) => (
              <div key={i}>
                <a href={item.link} target="_blank" rel="noopener noreferrer" className="text-sm text-navy-950 dark:text-slate-200 hover:text-accent-500 dark:hover:text-accent-400 font-medium leading-snug">
                  {item.title}
                </a>
                <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {item.source} {item.pubDate && `· ${timeAgo(item.pubDate)}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <Link href="/recommendations" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">Recommendations</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Buy / Hold / Sell signals</div>
        </Link>
        <Link href="/opportunities" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">Scan Opportunities</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Find what to buy next</div>
        </Link>
        <Link href="/portfolio-review" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">Portfolio Review</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Exit signals for holdings</div>
        </Link>
        <Link href="/chat" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">AI Chat</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Ask anything about stocks</div>
        </Link>
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-slate-400 dark:text-slate-600 pt-4 pb-2">
        Stock Advisor — For informational purposes only. Not financial advice.
      </div>
    </main>
  );
}
