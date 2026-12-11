"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { formatINR, signPrefix, timeAgo } from "@/lib/format";
import { useScanContext } from "@/components/ScanProvider";
import type { Holding } from "@/lib/types";
import type { AINextDayPick, AINextDayReport } from "@/lib/next-day-picks";

interface IndexQuote {
  symbol: string;
  ltp: number;
  prev_close?: number;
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

interface AlertItem {
  id: number;
  ticker: string;
  kind: string;
  message: string;
  created_at: string;
  read: number;
}

interface LockedPicksPayload {
  locked: boolean;
  report: AINextDayReport | null;
  accuracy?: {
    total_predictions: number;
    graded: number;
    win_rate: number;
    avg_return_pct: number;
    target_hits: number;
    partial_hits: number;
    sl_hits: number;
    active_count: number;
  };
}

interface PortfolioSnapshot {
  count: number;
  invested: number;
  current: number;
  totalPnl: number;
  totalPnlPct: number;
  dayPnl: number;
  dayPnlPct: number;
  topGainer: { ticker: string; change_pct: number; dayPnl: number } | null;
  topLoser: { ticker: string; change_pct: number; dayPnl: number } | null;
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

function liveStatusBadge(status?: string) {
  switch (status) {
    case "target_hit":
    case "win":
      return "bg-emerald-500/20 text-emerald-400 border-emerald-500/30";
    case "partial_hit":
      return "bg-teal-500/20 text-teal-400 border-teal-500/30";
    case "sl_hit":
    case "loss":
      return "bg-red-500/20 text-red-400 border-red-500/30";
    case "flat":
      return "bg-slate-500/20 text-slate-300 border-slate-500/30";
    case "active":
      return "bg-sky-500/20 text-sky-400 border-sky-500/30";
    default:
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
  }
}

function liveStatusText(status?: string) {
  switch (status) {
    case "target_hit":
      return "TARGET HIT";
    case "partial_hit":
      return "PARTIAL HIT";
    case "win":
      return "CLOSED WIN";
    case "sl_hit":
      return "SL HIT";
    case "loss":
      return "CLOSED LOSS";
    case "flat":
      return "FLAT";
    case "active":
      return "LIVE";
    default:
      return "PENDING";
  }
}

export default function Home() {
  const { swing, short } = useScanContext();
  const [indices, setIndices] = useState<Record<string, IndexQuote>>({});
  const [movers, setMovers] = useState<Mover[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioSnapshot | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(true);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [lockedData, setLockedData] = useState<LockedPicksPayload | null>(null);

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

  const loadPortfolioToday = useCallback(async () => {
    try {
      const res = await fetch("/api/holdings");
      if (!res.ok) { setPortfolioLoading(false); return; }
      const holdings: Holding[] = await res.json();
      if (!Array.isArray(holdings) || holdings.length === 0) {
        setPortfolio({
          count: 0,
          invested: 0,
          current: 0,
          totalPnl: 0,
          totalPnlPct: 0,
          dayPnl: 0,
          dayPnlPct: 0,
          topGainer: null,
          topLoser: null,
        });
        setPortfolioLoading(false);
        return;
      }

      const unique = [...new Set(holdings.map((h) => h.ticker))];
      const quoteMap: Record<string, IndexQuote> = {};
      await Promise.allSettled(
        unique.map(async (sym) => {
          const qRes = await fetch(`/api/markets/quote?sym=${encodeURIComponent(sym)}`);
          if (qRes.ok) quoteMap[sym] = await qRes.json();
        })
      );

      let invested = 0;
      let current = 0;
      let dayPnl = 0;
      let prevValue = 0;
      const tickerMoves: { ticker: string; change_pct: number; dayPnl: number }[] = [];

      for (const h of holdings) {
        const q = quoteMap[h.ticker];
        const inv = h.avg_buy_price * h.quantity;
        invested += inv;

        if (q && q.ltp > 0) {
          const cur = q.ltp * h.quantity;
          current += cur;
          const prevClose =
            q.prev_close && q.prev_close > 0
              ? q.prev_close
              : q.change != null
              ? q.ltp - q.change
              : q.ltp / (1 + (q.change_pct || 0) / 100);
          const chg = q.ltp - prevClose;
          const posDayPnl = chg * h.quantity;
          dayPnl += posDayPnl;
          prevValue += prevClose * h.quantity;
          tickerMoves.push({ ticker: h.ticker, change_pct: q.change_pct ?? 0, dayPnl: posDayPnl });
        } else {
          current += inv;
          prevValue += inv;
        }
      }

      tickerMoves.sort((a, b) => b.change_pct - a.change_pct);
      const totalPnl = current - invested;
      const totalPnlPct = invested > 0 ? (totalPnl / invested) * 100 : 0;
      const dayPnlPct = prevValue > 0 ? (dayPnl / prevValue) * 100 : 0;

      setPortfolio({
        count: holdings.length,
        invested,
        current,
        totalPnl,
        totalPnlPct,
        dayPnl,
        dayPnlPct,
        topGainer: tickerMoves[0] ?? null,
        topLoser: tickerMoves.length > 1 ? tickerMoves[tickerMoves.length - 1] : null,
      });
    } catch {
      // ignore
    } finally {
      setPortfolioLoading(false);
    }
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

  const loadSignalsAndAlerts = useCallback(async () => {
    await Promise.allSettled([
      fetch("/api/alerts")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.alerts && Array.isArray(d.alerts)) setAlerts(d.alerts.slice(0, 5));
        }),
      fetch("/api/next-day-picks?mode=locked&scope=all_nse")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && typeof d.locked === "boolean") setLockedData(d);
        }),
    ]);
  }, []);

  useEffect(() => {
    loadIndices();
    loadPortfolioToday();
    loadMovers();
    loadSignalsAndAlerts();
    fetch("/api/news")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => Array.isArray(data) && setNews(data.slice(0, 5)))
      .catch(() => {});
    const id = setInterval(() => {
      loadIndices();
      loadPortfolioToday();
      loadMovers();
      loadSignalsAndAlerts();
    }, 60_000);
    return () => clearInterval(id);
  }, [loadIndices, loadPortfolioToday, loadMovers, loadSignalsAndAlerts]);

  const gainers = movers.filter((m) => m.change_pct > 0).slice(0, 3);
  const losers = [...movers].reverse().filter((m) => m.change_pct < 0).slice(0, 3);

  const lockedReport = lockedData?.report ?? null;
  const activeRegime =
    lockedReport?.market_regime?.regime ?? swing.regime?.regime ?? short.regime?.regime ?? null;
  const confirmedSwing = swing.results
    .filter((s) => s.status === "confirmed")
    .slice(0, 3);
  const topShort = short.candidates
    .filter((s) => s.urgency === "FLASH_SHORT" || s.urgency === "SHORT_CANDIDATE")
    .slice(0, 3);

  const topPicksPreview: AINextDayPick[] = lockedReport
    ? [...lockedReport.top_bullish.slice(0, 5), ...lockedReport.top_bearish.slice(0, 3)]
    : [];

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Daily Trading Desk</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Indian Markets (NSE/BSE) — Portfolio Today, Locked Signals &amp; Risk Alerts
          </p>
        </div>
        {activeRegime && (
          <div className="px-3 py-1.5 rounded-full bg-navy-800 border border-navy-700 text-xs flex items-center gap-2">
            <span className="text-slate-400">Market Regime:</span>
            <span className="font-semibold text-gold-400">{activeRegime.replace(/_/g, " ")}</span>
          </div>
        )}
      </div>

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

      {/* Action Center: Portfolio Today + Today's Signals */}
      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        {/* Portfolio Today */}
        <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Portfolio Today</h2>
              <div className="flex gap-3 text-xs">
                <Link href="/portfolio-tracking" className="text-accent-500 hover:underline">Open Hub →</Link>
                <Link href="/exit-planning" className="text-gold-400 hover:underline">Exit Review →</Link>
              </div>
            </div>

            {portfolioLoading ? (
              <div className="h-24 bg-slate-100 dark:bg-navy-800 rounded-lg animate-pulse mb-4" />
            ) : !portfolio || portfolio.count === 0 ? (
              <div className="py-6 text-center border border-dashed border-slate-200 dark:border-navy-700 rounded-xl mb-4">
                <p className="text-sm text-slate-400 mb-2">No portfolio holdings added yet.</p>
                <Link href="/portfolio-tracking" className="text-xs font-semibold text-gold-400 hover:underline">
                  + Add Holdings in Portfolio Hub
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800/70 border border-slate-100 dark:border-navy-700">
                    <div className="text-[11px] text-slate-400 uppercase">Current Value</div>
                    <div className="text-lg font-bold text-navy-950 dark:text-white mt-0.5">
                      {formatINR(portfolio.current)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800/70 border border-slate-100 dark:border-navy-700">
                    <div className="text-[11px] text-slate-400 uppercase">Day P&amp;L</div>
                    <div className={`text-lg font-bold mt-0.5 ${portfolio.dayPnl >= 0 ? "text-emerald-500" : "text-red-400"}`}>
                      {signPrefix(portfolio.dayPnl)}{formatINR(Math.abs(portfolio.dayPnl))}
                    </div>
                    <div className={`text-[11px] ${portfolio.dayPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {signPrefix(portfolio.dayPnlPct)}{portfolio.dayPnlPct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800/70 border border-slate-100 dark:border-navy-700 col-span-2 sm:col-span-1">
                    <div className="text-[11px] text-slate-400 uppercase">Total P&amp;L</div>
                    <div className={`text-lg font-bold mt-0.5 ${portfolio.totalPnl >= 0 ? "text-emerald-500" : "text-red-400"}`}>
                      {signPrefix(portfolio.totalPnl)}{formatINR(Math.abs(portfolio.totalPnl))}
                    </div>
                    <div className={`text-[11px] ${portfolio.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {signPrefix(portfolio.totalPnlPct)}{portfolio.totalPnlPct.toFixed(2)}%
                    </div>
                  </div>
                </div>

                {(portfolio.topGainer || portfolio.topLoser) && (
                  <div className="flex flex-wrap gap-3 text-xs mb-4">
                    {portfolio.topGainer && (
                      <Link href={`/stock/${encodeURIComponent(portfolio.topGainer.ticker)}`} className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20">
                        Top Mover: <strong>{portfolio.topGainer.ticker}</strong> {signPrefix(portfolio.topGainer.change_pct)}{portfolio.topGainer.change_pct.toFixed(2)}%
                      </Link>
                    )}
                    {portfolio.topLoser && portfolio.topLoser.change_pct < 0 && (
                      <Link href={`/stock/${encodeURIComponent(portfolio.topLoser.ticker)}`} className="px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20">
                        Laggard: <strong>{portfolio.topLoser.ticker}</strong> {portfolio.topLoser.change_pct.toFixed(2)}%
                      </Link>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Active SL / Target / Signal Alerts */}
          <div className="border-t border-slate-100 dark:border-navy-800 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-400 uppercase">Recent SL / Target / Signal Alerts</span>
              <Link href="/alerts" className="text-xs text-accent-500 hover:underline">All alerts →</Link>
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500">No active alerts triggered recently.</p>
            ) : (
              <div className="space-y-1.5">
                {alerts.slice(0, 5).map((a) => (
                  <Link
                    key={a.id}
                    href={`/stock/${encodeURIComponent(a.ticker)}`}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-navy-800/60 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-navy-950 dark:text-gold-400 shrink-0">{a.ticker}</span>
                      <span className="text-slate-600 dark:text-slate-300 truncate">{a.message}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(a.created_at)}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Today's Signals */}
        <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Today&apos;s Signals</h2>
                {lockedReport?.locked && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    Locked · {lockedReport.target_date}
                  </span>
                )}
              </div>
              <Link href="/next-day-picks" className="text-xs text-gold-400 hover:underline">Full Desk →</Link>
            </div>

            {topPicksPreview.length > 0 ? (
              <div className="space-y-2 mb-4">
                {topPicksPreview.map((p) => (
                  <Link
                    key={`${p.symbol}-${p.direction}`}
                    href={`/stock/${encodeURIComponent(p.symbol)}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-navy-800/70 border border-slate-100 dark:border-navy-700 hover:border-gold-500/40 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-sm text-navy-950 dark:text-white">{p.symbol}</span>
                      <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${p.direction === "bullish" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>
                        {p.direction}
                      </span>
                      <span className="text-xs text-slate-400 hidden sm:inline">
                        Entry ₹{p.entry_price} · T +{p.target_pct}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {p.live_return_pct != null && (
                        <span className={`text-xs font-semibold ${p.live_return_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {signPrefix(p.live_return_pct)}{p.live_return_pct.toFixed(1)}%
                        </span>
                      )}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${liveStatusBadge(p.live_status)}`}>
                        {liveStatusText(p.live_status)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-5 px-4 text-center border border-dashed border-slate-200 dark:border-navy-700 rounded-xl mb-4">
                <p className="text-sm text-slate-400 mb-2">
                  Tomorrow&apos;s Picks auto-lock daily at 7:00 PM IST.
                </p>
                <Link
                  href="/next-day-picks"
                  className="inline-block px-3.5 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold text-xs transition-colors"
                >
                  Open Tomorrow&apos;s Picks →
                </Link>
              </div>
            )}
          </div>

          {/* Swing & Short Background Summary + Accuracy */}
          <div className="border-t border-slate-100 dark:border-navy-800 pt-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Link href="/screener?tab=ongoing-momentum" className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 font-semibold transition-colors">
                  ⚡ Ongoing Momentum (Live) →
                </Link>
                <Link href="/swing-analysis" className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 hover:text-gold-400 transition-colors">
                  Swing: {confirmedSwing.length > 0 ? `${confirmedSwing.map(s => s.ticker).join(", ")}` : "Scan →"}
                </Link>
                <Link href="/short-selling" className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 hover:text-gold-400 transition-colors">
                  Shorts: {topShort.length > 0 ? `${topShort.map(s => s.ticker).join(", ")}` : "Scan →"}
                </Link>
              </div>
              {lockedData?.accuracy && lockedData.accuracy.graded > 0 && (
                <span className="text-[11px] text-slate-400">
                  Picks Win Rate: <strong className="text-emerald-400">{lockedData.accuracy.win_rate}%</strong> ({lockedData.accuracy.graded} graded)
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Watchlist Movers */}
      <div className="grid sm:grid-cols-2 gap-3 mb-8">
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <h2 className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide mb-3">Watchlist Top Gainers</h2>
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
          <h2 className="text-sm font-semibold text-red-500 dark:text-red-400 uppercase tracking-wide mb-3">Watchlist Top Losers</h2>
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
        <Link href="/portfolio-tracking" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">Portfolio Hub</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Holdings, P&amp;L &amp; Analytics</div>
        </Link>
        <Link href="/screener?tab=discovery" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">Unified Screener</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Discovery, MA &amp; Strategies</div>
        </Link>
        <Link href="/exit-planning" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">Exit &amp; Risk Review</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Profit Targets &amp; Health Check</div>
        </Link>
        <Link href="/ai-assistant" className="block p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow text-center">
          <div className="font-semibold text-navy-950 dark:text-slate-100 text-sm">AI Copilot</div>
          <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Research, Chat &amp; 10-Agent Panel</div>
        </Link>
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-slate-400 dark:text-slate-600 pt-4 pb-2">
        Stock Advisor — For informational purposes only. Not financial advice.
      </div>
    </main>
  );
}
