"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type {
  OngoingMomentumReport,
  OngoingMomentumSignal,
  OngoingUniverse,
} from "@/lib/ongoing-momentum";

type SubTab = "about_to_breakout" | "running_now" | "bearish_momentum";

const UNIVERSE_OPTIONS: { value: OngoingUniverse; label: string }[] = [
  { value: "live_movers", label: "Live NSE Movers (All NSE)" },
  { value: "all_nse_bse", label: "Live NSE + BSE Movers" },
  { value: "bse_sensex", label: "BSE Sensex 30 (.BO)" },
  { value: "bse100", label: "BSE 100 (.BO)" },
  { value: "all_bse", label: "All BSE Stocks (.BO)" },
  { value: "nifty50", label: "Nifty 50" },
  { value: "midcap100", label: "Midcap 100" },
  { value: "smallcap100", label: "Smallcap 100" },
  { value: "fno", label: "NSE F&O Stocks" },
  { value: "watchlist", label: "My Watchlist" },
  { value: "holdings", label: "My Holdings" },
];

function fmtRs(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function MomentumCard({ sig }: { sig: OngoingMomentumSignal }) {
  const isBear = sig.bucket === "bearish_momentum";
  const isPre = sig.bucket === "about_to_breakout";

  return (
    <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-3 hover:border-gold-500/40 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/stock/${encodeURIComponent(sig.symbol)}`}
              className="text-base font-bold text-navy-950 dark:text-white hover:text-gold-400 transition-colors"
            >
              {sig.symbol}
            </Link>
            <span className="text-xs font-mono text-slate-300">{fmtRs(sig.current_price)}</span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                sig.change_pct >= 0
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-red-500/15 text-red-400"
              }`}
            >
              {sig.change_pct >= 0 ? "+" : ""}
              {sig.change_pct.toFixed(2)}%
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-navy-900 border-navy-600 text-gold-400">
              Score {sig.momentum_score}/100
            </span>

            {sig.exhaustion === "extended" ? (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Extended — Wait Pullback
              </span>
            ) : (
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  isBear
                    ? "bg-red-500/15 text-red-300 border-red-500/30"
                    : isPre
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                    : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                }`}
              >
                {sig.action_label}
              </span>
            )}

            {isBear && (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  sig.is_fno
                    ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                    : "bg-slate-600/20 text-slate-300 border-slate-600/30"
                }`}
              >
                {sig.is_fno ? "F&O Eligible" : "Cash Intraday / Exit Only"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
            <span>
              Pace RVOL:{" "}
              <strong className={sig.pace_rvol >= 2 ? "text-emerald-400" : "text-slate-200"}>
                {sig.pace_rvol}x
              </strong>
            </span>
            <span>·</span>
            <span>
              VWAP: <strong className="text-slate-200">{fmtRs(sig.vwap)}</strong> (
              {sig.dist_from_vwap_pct >= 0 ? "+" : ""}
              {sig.dist_from_vwap_pct.toFixed(1)}%)
            </span>
            <span>·</span>
            <span>
              Range Pos: <strong className="text-slate-200">{sig.day_range_pos_pct}%</strong>
            </span>
            {sig.rsi14 != null && (
              <>
                <span>·</span>
                <span>
                  RSI: <strong className="text-slate-200">{sig.rsi14}</strong>
                </span>
              </>
            )}
            {sig.dist_to_20d_high_pct != null && (
              <>
                <span>·</span>
                <span>
                  20D High Gap:{" "}
                  <strong className="text-slate-200">
                    {sig.dist_to_20d_high_pct > 0
                      ? `${sig.dist_to_20d_high_pct.toFixed(1)}% below`
                      : "Cleared"}
                  </strong>
                </span>
              </>
            )}
            {sig.turnover_cr > 0 && (
              <>
                <span>·</span>
                <span>Turnover: ₹{sig.turnover_cr} Cr</span>
              </>
            )}
          </div>
        </div>

        <Link
          href={`/stock/${encodeURIComponent(sig.symbol)}`}
          className="px-2.5 py-1 rounded-lg bg-navy-900 hover:bg-navy-700 border border-navy-600 text-[11px] text-slate-200 shrink-0"
        >
          Chart & Deep View →
        </Link>
      </div>

      {/* Day Range Gauge */}
      <div>
        <div className="flex justify-between text-[10px] text-slate-500 mb-1">
          <span>Low {fmtRs(sig.day_low)}</span>
          <span>
            ORB: {sig.orb_high ? `${fmtRs(sig.orb_low)}–${fmtRs(sig.orb_high)}` : "—"} (
            {sig.orb_breakout.toUpperCase()})
          </span>
          <span>High {fmtRs(sig.day_high)}</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-navy-900 overflow-hidden">
          <div
            className={`h-full rounded-full ${
              isBear ? "bg-red-500" : isPre ? "bg-amber-400" : "bg-emerald-500"
            }`}
            style={{ width: `${Math.max(4, Math.min(100, sig.day_range_pos_pct))}%` }}
          />
        </div>
      </div>

      {/* Trade Levels */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg bg-slate-50 dark:bg-navy-900/80 border border-slate-200 dark:border-navy-700/60 p-2">
          <div className="text-[10px] text-slate-400">
            {isPre ? "Breakout Trigger" : isBear ? "Breakdown Zone" : "Entry Zone"}
          </div>
          <div className="font-semibold text-navy-950 dark:text-white font-mono">
            {isPre && sig.trigger_price
              ? `> ${fmtRs(sig.trigger_price)}`
              : `${fmtRs(sig.entry_low)}–${fmtRs(sig.entry_high)}`}
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-navy-900/80 border border-slate-200 dark:border-navy-700/60 p-2">
          <div className="text-[10px] text-slate-400">Stop-Loss (VWAP/ATR)</div>
          <div className="font-semibold text-red-400 font-mono">{fmtRs(sig.stop_loss)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-navy-900/80 border border-slate-200 dark:border-navy-700/60 p-2">
          <div className="text-[10px] text-slate-400">Target</div>
          <div className="font-semibold text-emerald-400 font-mono">{fmtRs(sig.target)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-navy-900/80 border border-slate-200 dark:border-navy-700/60 p-2">
          <div className="text-[10px] text-slate-400">Risk : Reward</div>
          <div className="font-semibold text-gold-400 font-mono">1 : {sig.risk_reward}</div>
        </div>
      </div>

      {/* Reasons, News & Warnings */}
      <div className="flex flex-wrap gap-1.5">
        {sig.reasons.map((r, i) => (
          <span
            key={i}
            className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
          >
            {r}
          </span>
        ))}
        {sig.news_sentiment && sig.news_sentiment.count > 0 && (
          <span
            className={`text-[10px] px-2 py-0.5 rounded border ${
              sig.news_sentiment.label === "positive"
                ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                : sig.news_sentiment.label === "negative"
                ? "bg-red-500/15 text-red-300 border-red-500/30"
                : "bg-slate-600/20 text-slate-300 border-slate-600/30"
            }`}
            title={sig.news_sentiment.topHeadline ?? undefined}
          >
            News: {sig.news_sentiment.label} ({sig.news_sentiment.avgScore}/100)
          </span>
        )}
        {sig.warnings.map((w, i) => (
          <span
            key={i}
            className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20"
          >
            ⚠ {w}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function OngoingMomentumView() {
  const [universe, setUniverse] = useState<OngoingUniverse>("live_movers");
  const [minPrice, setMinPrice] = useState<number>(2);
  const [subTab, setSubTab] = useState<SubTab>("about_to_breakout");
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [report, setReport] = useState<OngoingMomentumReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const runScan = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/ongoing-momentum?universe=${encodeURIComponent(universe)}&minPrice=${minPrice}&refresh=${forceRefresh ? "1" : "0"}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Scan failed");
        setReport(data);
        if (
          data.about_to_breakout?.length === 0 &&
          data.running_now?.length > 0 &&
          subTab === "about_to_breakout"
        ) {
          setSubTab("running_now");
        }
      } catch (e: any) {
        setError(String(e?.message || e));
      } finally {
        setLoading(false);
      }
    },
    [universe, minPrice, subTab]
  );

  useEffect(() => {
    void runScan(false);
  }, [universe, minPrice]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      void runScan(true);
    }, 60_000);
    return () => clearInterval(id);
  }, [autoRefresh, runScan]);

  const activeList =
    !report
      ? []
      : subTab === "about_to_breakout"
      ? report.about_to_breakout
      : subTab === "running_now"
      ? report.running_now
      : report.bearish_momentum;

  return (
    <section className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-navy-950 dark:text-white">
                Ongoing Market Momentum (Live Intraday)
              </h1>
              {report && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    report.session.is_live_market
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                      : "bg-slate-600/25 text-slate-300 border-slate-500/30"
                  }`}
                >
                  {report.session.session_label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Scans pure NSE &amp; BSE equity stocks, gainers, volume surges &amp; 15m VWAP/ORB breakouts to catch what is{" "}
              <strong className="text-emerald-400">running right now</strong> and what is{" "}
              <strong className="text-amber-400">coiled to break out next</strong> (zero ETFs, zero Tomorrow&apos;s Picks).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={universe}
              onChange={(e) => setUniverse(e.target.value as OngoingUniverse)}
              className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-xs text-navy-950 dark:text-white"
            >
              {UNIVERSE_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>

            <select
              value={minPrice}
              onChange={(e) => setMinPrice(Number(e.target.value))}
              className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-xs text-navy-950 dark:text-white"
            >
              <option value={2}>Min ₹2+</option>
              <option value={20}>Min ₹20+</option>
              <option value={50}>Min ₹50+</option>
              <option value={100}>Min ₹100+</option>
            </select>

            <label className="flex items-center gap-1.5 text-xs text-slate-300 px-2 py-1.5 rounded-lg bg-navy-900 border border-navy-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="accent-gold-400"
              />
              Auto 60s
            </label>

            <button
              onClick={() => void runScan(true)}
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold disabled:opacity-50 transition-colors"
            >
              {loading ? "Scanning Live..." : "Refresh Live Scan"}
            </button>
          </div>
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-navy-700/70">
            <span>
              Feed:{" "}
              <strong className="text-slate-200">
                {report.data_source === "nse_live" ? "NSE Live + 15m Yahoo Intraday" : "Yahoo Live Quotes + 15m Intraday"}
              </strong>
            </span>
            <span>·</span>
            <span>
              Candidates: <strong className="text-slate-200">{report.total_candidates}</strong> (
              {report.deep_analyzed} multi-timeframe analyzed)
            </span>
            {report.market_regime && (
              <>
                <span>·</span>
                <span>
                  NIFTY Regime:{" "}
                  <strong className="text-gold-400">
                    {report.market_regime.regime.replaceAll("_", " ")} ({report.market_regime.confidence}%)
                  </strong>
                </span>
              </>
            )}
            <span>·</span>
            <span>Updated: {new Date(report.scan_time).toLocaleTimeString("en-IN")}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Bucket Sub-tabs */}
      {report && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSubTab("about_to_breakout")}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              subTab === "about_to_breakout"
                ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                : "bg-white dark:bg-navy-800 text-slate-400 border-slate-200 dark:border-navy-700 hover:text-white"
            }`}
          >
            ⚡ About to Break Out ({report.about_to_breakout.length})
          </button>
          <button
            onClick={() => setSubTab("running_now")}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              subTab === "running_now"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-white dark:bg-navy-800 text-slate-400 border-slate-200 dark:border-navy-700 hover:text-white"
            }`}
          >
            🔥 Running Now ({report.running_now.length})
          </button>
          <button
            onClick={() => setSubTab("bearish_momentum")}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              subTab === "bearish_momentum"
                ? "bg-red-500/20 text-red-300 border-red-500/40"
                : "bg-white dark:bg-navy-800 text-slate-400 border-slate-200 dark:border-navy-700 hover:text-white"
            }`}
          >
            📉 Bearish Breakdown ({report.bearish_momentum.length})
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !report && (
        <div className="text-center py-12 text-slate-400 text-xs">
          <div className="animate-spin w-7 h-7 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-3" />
          Scanning live NSE movers, 15m VWAP, ORB &amp; 20D breakouts...
        </div>
      )}

      {/* Results list */}
      {report && activeList.length === 0 && !loading && (
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-8 text-center text-xs text-slate-400">
          No setups currently qualify in this bucket for <strong>{universe}</strong>. Switch tabs
          above (or try another universe / Min ₹2+).
        </div>
      )}

      <div className="space-y-3">
        {activeList.map((sig) => (
          <MomentumCard key={`${sig.bucket}-${sig.symbol}`} sig={sig} />
        ))}
      </div>
    </section>
  );
}
