"use client";

import Link from "next/link";
import { useState } from "react";
import ChartPatterns from "../stock/[symbol]/ChartPatterns";
import { useScanContext, type ScanUniverse, type SwingScanResult } from "@/components/ScanProvider";

type SwingTab = "confirmed" | "forming" | "bearish_warnings";

const UNIVERSES: { value: ScanUniverse; label: string; description: string }[] = [
  { value: "nifty50", label: "Nifty 50 (Fast)", description: "Top 50 liquid NSE large caps" },
  { value: "nifty_next50", label: "Nifty Next 50", description: "Large-cap candidates outside Nifty 50" },
  { value: "midcap100", label: "Midcap 100", description: "Higher-growth NSE midcap universe" },
  { value: "smallcap100", label: "Smallcap 100", description: "Higher-volatility NSE smallcaps" },
  { value: "banknifty", label: "Banking (NSE)", description: "Banking-sector stocks" },
  { value: "fno", label: "NSE F&O Stocks", description: "185+ liquid derivatives-eligible NSE stocks" },
  { value: "bse_sensex", label: "BSE Sensex 30", description: "Top 30 BSE Sensex stocks (.BO)" },
  { value: "bse100", label: "BSE 100", description: "Top 100 liquid BSE stocks (.BO)" },
  { value: "all_bse", label: "All BSE Stocks", description: "Broad BSE equity universe (.BO)" },
  { value: "all_nse", label: "All NSE Stocks", description: "Full NSE EQ universe (runs in background)" },
  { value: "watchlist", label: "My Watchlist", description: "Only stocks you are tracking" },
  { value: "holdings", label: "My Holdings", description: "Only stocks in your portfolio" },
];

const CATEGORY_LABELS: Record<SwingScanResult["category"], string> = {
  breakout: "Breakout",
  pullback: "Pullback",
  reversal: "Reversal",
  watch: "Watch",
};

function money(value: number): string {
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function scoreColor(score: number): string {
  return score >= 70 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-slate-400";
}

function categoryColor(category: SwingScanResult["category"]): string {
  if (category === "breakout" || category === "pullback") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/20";
  if (category === "reversal") return "bg-blue-500/15 text-blue-400 border-blue-500/20";
  return "bg-amber-500/15 text-amber-400 border-amber-500/20";
}

function Metric({ label, value, danger, positive }: { label: string; value: string; danger?: boolean; positive?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 dark:bg-navy-800 p-2">
      <div className={`text-sm font-semibold truncate ${danger ? "text-red-400" : positive ? "text-emerald-400" : "text-navy-950 dark:text-white"}`}>{value}</div>
      <div className="text-[10px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}

function ResultCard({ result, isAvoidWarning = false }: { result: SwingScanResult; isAvoidWarning?: boolean }) {
  const isLong = result.direction === "long";
  const news = result.news_sentiment;

  return (
    <article className={`bg-white dark:bg-navy-900 rounded-xl border p-4 shadow-card ${
      isAvoidWarning ? "border-red-500/30" : "border-slate-200 dark:border-navy-700"
    }`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link href={`/stock/${encodeURIComponent(result.ticker)}`} className="font-bold text-navy-950 dark:text-white hover:text-accent-400">
              {result.ticker}
            </Link>
            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${categoryColor(result.category)}`}>
              {CATEGORY_LABELS[result.category]}
            </span>
            {news && news.count > 0 && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${
                news.label === "positive" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                : news.label === "negative" ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                : "bg-slate-500/10 text-slate-400 border-slate-500/30"
              }`}>
                News: {news.label} ({news.avgScore}/100)
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {result.trend} · {result.status.replace("_", " ")} · {isAvoidWarning ? "avoid longs" : isLong ? "long setup" : "watch only"}
          </div>
        </div>
        <div className="text-right">
          <div className={`text-2xl font-bold ${scoreColor(result.setup_score)}`}>{result.setup_score}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-wide">setup score</div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
        <Metric label="Price" value={money(result.current_price)} />
        <Metric label="Entry zone" value={`${money(result.entry_low)}–${money(result.entry_high)}`} />
        <Metric label="Stop loss" value={money(result.stop_loss)} danger />
        <Metric label="Target" value={money(result.target)} positive />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs mb-2">
        <span className={result.risk_reward >= 2 ? "text-emerald-400 font-semibold" : "text-amber-400"}>
          R:R {result.risk_reward}:1
        </span>
        {result.support != null && <span className="text-slate-500">Support {money(result.support)}</span>}
        {result.resistance != null && <span className="text-slate-500">Resistance {money(result.resistance)}</span>}
        {result.indicators.rsi14 != null && <span className="text-slate-500">RSI {result.indicators.rsi14}</span>}
        {result.indicators.volume_ratio != null && <span className="text-slate-500">Vol {result.indicators.volume_ratio}x</span>}
      </div>

      {result.patterns && result.patterns.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {result.patterns.map((pat, i) => (
            <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400">
              {pat}
            </span>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-2">{result.reasons[0]}</p>
      {result.confirmations.length > 0 && (
        <div className="text-xs text-emerald-500 dark:text-emerald-400">✓ {result.confirmations.slice(0, 3).join(" · ")}</div>
      )}
      {result.warnings.length > 0 && (
        <div className="text-xs text-amber-500 dark:text-amber-400 mt-1">⚠ {result.warnings.slice(0, 2).join(" · ")}</div>
      )}
      <Link href={`/stock/${encodeURIComponent(result.ticker)}`} className="inline-block mt-3 text-xs font-semibold text-accent-500 hover:text-accent-400">
        Open full analysis →
      </Link>
    </article>
  );
}

export default function SwingAnalysisPage() {
  const { swing, setSwingUniverse, startSwingScan, stopSwingScan } = useScanContext();
  const { universe, scanning, progress, results, regime, error } = swing;

  const [activeTab, setActiveTab] = useState<SwingTab>("confirmed");
  const [tickerInput, setTickerInput] = useState("");
  const [ticker, setTicker] = useState<string | null>(null);
  const [individualResult, setIndividualResult] = useState<SwingScanResult | null>(null);
  const [individualLoading, setIndividualLoading] = useState(false);
  const [individualError, setIndividualError] = useState<string | null>(null);

  async function analyseTicker(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTicker = tickerInput.trim().toUpperCase();
    if (!nextTicker) return;
    setTicker(nextTicker);
    setIndividualLoading(true);
    setIndividualError(null);
    setIndividualResult(null);
    try {
      const response = await fetch(`/api/swing-scan?ticker=${encodeURIComponent(nextTicker)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Ticker analysis failed");
      setIndividualResult(data.result);
    } catch (analysisError: any) {
      setIndividualError(String(analysisError?.message || analysisError));
    } finally {
      setIndividualLoading(false);
    }
  }

  const confirmed = results.filter(r => r.status === "confirmed" && r.direction === "long" && r.risk_reward >= 2);
  const forming = results.filter(r => r.status === "forming" && r.trend !== "downtrend");
  const bearishWarnings = results.filter(r => r.trend === "downtrend" || r.news_sentiment?.label === "negative");
  const selectedUniverse = UNIVERSES.find(item => item.value === universe) ?? UNIVERSES[0]!;

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 font-sans">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
            <Link href="/discover" className="hover:text-accent-400">Discovery</Link>
            <span>/</span>
            <span>Swing Analysis</span>
          </div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Swing Opportunity Scanner</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            NSE &amp; BSE long swing setups aligned with NIFTY regime, chart patterns &amp; news. Scans continue in background if you browse other pages.
          </p>
        </div>
        {regime && (
          <div className="rounded-xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-3.5 py-2 text-right">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">NIFTY Regime</div>
            <div className={`text-sm font-bold ${
              regime.regime.includes("BULL") ? "text-emerald-400"
              : regime.regime.includes("BEAR") ? "text-red-400"
              : "text-amber-400"
            }`}>
              {regime.regime.replaceAll("_", " ")} ({regime.confidence}%)
            </div>
          </div>
        )}
      </div>

      <section className="rounded-xl border border-accent-500/20 bg-accent-500/5 p-4 mb-6">
        <div className="text-sm font-semibold text-navy-950 dark:text-white mb-1">How this scan works</div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Long-only swing scanner: setups are scored on trend alignment, support/resistance R:R (≥2:1), chart patterns, NIFTY market regime, and news sentiment.{" "}
          <strong>Confirmed</strong> setups pass every rule; <strong>Forming</strong> setups are building momentum; <strong>Bearish Warnings</strong> highlight downtrending stocks to avoid buying (for F&amp;O short setups, use{" "}
          <Link href="/short-selling" className="text-accent-400 underline">Short Selling Scanner</Link>).
        </p>
      </section>

      <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 mb-6 shadow-card">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1">
            <label htmlFor="swing-universe" className="block text-xs font-semibold text-slate-500 mb-1.5">Market universe (NSE &amp; BSE)</label>
            <select
              id="swing-universe"
              value={universe}
              onChange={event => setSwingUniverse(event.target.value as ScanUniverse)}
              disabled={scanning}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm text-navy-950 dark:text-white"
            >
              {UNIVERSES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <div className="text-[11px] text-slate-500 mt-1">{selectedUniverse.description}</div>
          </div>
          {scanning ? (
            <button onClick={stopSwingScan} className="px-5 py-2.5 rounded-lg bg-red-500/15 text-red-400 border border-red-500/20 text-sm font-semibold">
              Stop scan
            </button>
          ) : (
            <button onClick={() => startSwingScan(universe)} className="px-5 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-navy-950 text-sm font-semibold">
              Scan swing opportunities
            </button>
          )}
        </div>
        {(scanning || progress.total > 0) && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-slate-500 mb-1">
              <span>{scanning ? `Scanning ${selectedUniverse.label} in background · safe to switch pages…` : "Scan complete"}</span>
              <span>{progress.scanned} / {progress.total}{progress.failed ? ` · ${progress.failed} unavailable` : ""}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-navy-800 overflow-hidden">
              <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${progress.total ? (progress.scanned / progress.total) * 100 : 0}%` }} />
            </div>
          </div>
        )}
        {error && <div className="mt-3 text-sm text-red-400">{error}</div>}
      </section>

      {results.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-navy-800 rounded-xl p-1">
              <button
                onClick={() => setActiveTab("confirmed")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "confirmed" ? "bg-white dark:bg-navy-700 text-emerald-400 shadow-sm" : "text-slate-500 hover:text-white"
                }`}
              >
                Confirmed Longs ({confirmed.length})
              </button>
              <button
                onClick={() => setActiveTab("forming")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "forming" ? "bg-white dark:bg-navy-700 text-amber-400 shadow-sm" : "text-slate-500 hover:text-white"
                }`}
              >
                Forming / Watchlist ({forming.length})
              </button>
              <button
                onClick={() => setActiveTab("bearish_warnings")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "bearish_warnings" ? "bg-white dark:bg-navy-700 text-red-400 shadow-sm" : "text-slate-500 hover:text-white"
                }`}
              >
                Bearish Warnings ({bearishWarnings.length})
              </button>
            </div>
            <p className="text-xs text-slate-500">{results.length} stocks analysed from {progress.scanned} scanned</p>
          </div>

          {activeTab === "confirmed" && (
            <div className="grid md:grid-cols-2 gap-4">
              {confirmed.length > 0 ? confirmed.map(r => <ResultCard key={r.ticker} result={r} />) : (
                <div className="md:col-span-2 text-center py-8 text-sm text-slate-500 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700">
                  No stock met every strict Confirmed Long condition. Check <strong>Forming / Watchlist</strong> for setups developing near triggers.
                </div>
              )}
            </div>
          )}

          {activeTab === "forming" && (
            <div className="grid md:grid-cols-2 gap-4">
              {forming.length > 0 ? forming.map(r => <ResultCard key={r.ticker} result={r} />) : (
                <div className="md:col-span-2 text-center py-8 text-sm text-slate-500">No forming setups in this scan.</div>
              )}
            </div>
          )}

          {activeTab === "bearish_warnings" && (
            <>
              <div className="mb-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                These are <strong>avoid-long warnings</strong> (downtrending structure or negative news), NOT short-sell recommendations. Use{" "}
                <Link href="/short-selling" className="underline font-semibold">Short Selling Scanner</Link> for F&amp;O short setups.
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {bearishWarnings.length > 0 ? bearishWarnings.map(r => <ResultCard key={r.ticker} result={r} isAvoidWarning />) : (
                  <div className="md:col-span-2 text-center py-8 text-sm text-slate-500">No bearish warnings flagged in this scan.</div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {!scanning && progress.total > 0 && results.length === 0 && (
        <section className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-slate-500">
          Scan completed, but none of the {progress.scanned} stocks returned usable Yahoo price history. Try Nifty 50 or Midcap 100.
        </section>
      )}

      <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 shadow-card">
        <h2 className="text-lg font-semibold text-navy-950 dark:text-white mb-1">Analyse one ticker</h2>
        <p className="text-xs text-slate-500 mb-3">
          Inspect a single NSE or BSE stock (e.g. <code>TCS</code> or <code>TCS.BO</code>) alongside Structural &amp; Pattern Diagnostics.
        </p>
        <form onSubmit={analyseTicker} className="flex flex-col sm:flex-row gap-2 max-w-xl">
          <label htmlFor="individual-ticker" className="sr-only">Stock symbol</label>
          <input
            id="individual-ticker"
            value={tickerInput}
            onChange={event => setTickerInput(event.target.value)}
            placeholder="Enter NSE/BSE symbol, e.g. TCS or RELIANCE.BO"
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-navy-950 dark:text-white text-sm"
          />
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold">
            Analyse ticker
          </button>
        </form>
      </section>

      {ticker && (
        <section className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Detailed analysis: {ticker}</h2>
            <button onClick={() => { setTicker(null); setIndividualResult(null); }} className="text-xs text-slate-500 hover:text-white">Close</button>
          </div>
          {individualLoading && <div className="text-sm text-slate-500 py-4">Analysing swing setup, regime, and news...</div>}
          {individualError && <div className="text-sm text-red-400 py-4">{individualError}</div>}
          {individualResult && <ResultCard result={individualResult} isAvoidWarning={individualResult.trend === "downtrend"} />}
          <div>
            <div className="text-xs text-slate-500 mb-2">Structural &amp; Pattern Diagnostics (Informational — shows both bullish &amp; bearish chart structure)</div>
            <ChartPatterns symbol={ticker} />
          </div>
        </section>
      )}
    </main>
  );
}
