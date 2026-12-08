"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ChartPatterns from "../stock/[symbol]/ChartPatterns";

type Universe = "nifty50" | "nifty_next50" | "midcap100" | "smallcap100" | "banknifty" | "watchlist" | "holdings" | "all_nse";
type SwingResult = {
  ticker: string; current_price: number; setup_score: number;
  category: "breakout" | "pullback" | "reversal" | "watch";
  direction: "long" | "watch"; status: "confirmed" | "forming" | "not_ready";
  trend: "uptrend" | "downtrend" | "sideways"; trend_confidence: number;
  entry_low: number; entry_high: number; stop_loss: number; target: number; risk_reward: number;
  support: number | null; resistance: number | null; confirmations: string[]; warnings: string[]; reasons: string[];
  indicators: { sma20: number | null; sma50: number | null; sma200: number | null; rsi14: number | null; volume_ratio: number | null; atr_percent: number | null };
};

const UNIVERSES: { value: Universe; label: string; description: string }[] = [
  { value: "all_nse", label: "All NSE stocks", description: "Broadest scan — dynamically loaded NSE EQ universe" },
  { value: "nifty50", label: "Nifty 50", description: "Fast, liquid large caps" },
  { value: "nifty_next50", label: "Nifty Next 50", description: "Large-cap candidates outside Nifty 50" },
  { value: "midcap100", label: "Midcap 100", description: "Higher-growth midcap universe" },
  { value: "smallcap100", label: "Smallcap 100", description: "More volatile, higher-risk names" },
  { value: "banknifty", label: "Banking", description: "Banking-sector stocks" },
  { value: "watchlist", label: "My watchlist", description: "Only stocks you are tracking" },
  { value: "holdings", label: "My holdings", description: "Only stocks in your portfolio" },
];

const CATEGORY_LABELS: Record<SwingResult["category"], string> = { breakout: "Breakout", pullback: "Pullback", reversal: "Reversal", watch: "Watch" };
function money(value: number): string { return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }
function scoreColor(score: number): string { return score >= 70 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-slate-400"; }
function categoryColor(category: SwingResult["category"]): string {
  if (category === "breakout" || category === "pullback") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/20";
  if (category === "reversal") return "bg-blue-500/15 text-blue-400 border-blue-500/20";
  return "bg-amber-500/15 text-amber-400 border-amber-500/20";
}

function Metric({ label, value, danger, positive }: { label: string; value: string; danger?: boolean; positive?: boolean }) {
  return <div className="rounded-lg bg-slate-50 dark:bg-navy-800 p-2"><div className={`text-sm font-semibold truncate ${danger ? "text-red-400" : positive ? "text-emerald-400" : "text-navy-950 dark:text-white"}`}>{value}</div><div className="text-[10px] text-slate-500 mt-0.5">{label}</div></div>;
}

function ResultCard({ result }: { result: SwingResult }) {
  const isLong = result.direction === "long";
  return (
    <article className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 shadow-card">
      <div className="flex items-start justify-between gap-3 mb-3"><div><div className="flex items-center gap-2"><Link href={`/stock/${encodeURIComponent(result.ticker)}`} className="font-bold text-navy-950 dark:text-white hover:text-accent-400">{result.ticker}</Link><span className={`text-[10px] px-2 py-0.5 rounded-full border ${categoryColor(result.category)}`}>{CATEGORY_LABELS[result.category]}</span></div><div className="text-xs text-slate-500 mt-1">{result.trend} · {result.status} · {isLong ? "long setup" : "watch only"}</div></div><div className="text-right"><div className={`text-2xl font-bold ${scoreColor(result.setup_score)}`}>{result.setup_score}</div><div className="text-[10px] text-slate-500 uppercase tracking-wide">setup score</div></div></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3"><Metric label="Price" value={money(result.current_price)} /><Metric label="Entry zone" value={`${money(result.entry_low)}–${money(result.entry_high)}`} /><Metric label="Stop loss" value={money(result.stop_loss)} danger /><Metric label="Target" value={money(result.target)} positive /></div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs mb-3"><span className={result.risk_reward >= 2 ? "text-emerald-400 font-semibold" : "text-amber-400"}>R:R {result.risk_reward}:1</span>{result.support != null && <span className="text-slate-500">Support {money(result.support)}</span>}{result.resistance != null && <span className="text-slate-500">Resistance {money(result.resistance)}</span>}{result.indicators.rsi14 != null && <span className="text-slate-500">RSI {result.indicators.rsi14}</span>}{result.indicators.volume_ratio != null && <span className="text-slate-500">Vol {result.indicators.volume_ratio}x</span>}</div>
      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-2">{result.reasons[0]}</p>{result.confirmations.length > 0 && <div className="text-xs text-emerald-500 dark:text-emerald-400">✓ {result.confirmations.slice(0, 2).join(" · ")}</div>}{result.warnings.length > 0 && <div className="text-xs text-amber-500 dark:text-amber-400 mt-1">⚠ {result.warnings.slice(0, 2).join(" · ")}</div>}<Link href={`/stock/${encodeURIComponent(result.ticker)}`} className="inline-block mt-3 text-xs font-semibold text-accent-500 hover:text-accent-400">Open full analysis →</Link>
    </article>
  );
}

export default function SwingAnalysisPage() {
  const [universe, setUniverse] = useState<Universe>("all_nse");
  const [results, setResults] = useState<SwingResult[]>([]);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ scanned: 0, total: 0, failed: 0 });
  const [error, setError] = useState<string | null>(null);
  const [tickerInput, setTickerInput] = useState("");
  const [ticker, setTicker] = useState<string | null>(null);
  const [individualResult, setIndividualResult] = useState<SwingResult | null>(null);
  const [individualLoading, setIndividualLoading] = useState(false);
  const [individualError, setIndividualError] = useState<string | null>(null);
  const scanRun = useRef(0);
  const scanController = useRef<AbortController | null>(null);

  useEffect(() => () => {
    scanRun.current += 1;
    scanController.current?.abort();
  }, []);

  async function scanMarket() {
    scanController.current?.abort();
    const controller = new AbortController();
    scanController.current = controller;
    const run = ++scanRun.current; setScanning(true); setError(null); setResults([]); setProgress({ scanned: 0, total: 0, failed: 0 });
    let offset = 0;
    // Small, uniform batches make progress truthful and visible for every
    // universe instead of jumping 0 → 60 → 100 on Midcap 100.
    const pageSize = 20;
    try {
      while (run === scanRun.current) {
        const response = await fetch(`/api/swing-scan?universe=${universe}&offset=${offset}&limit=${pageSize}`, { signal: controller.signal });
        const data = await response.json(); if (!response.ok) throw new Error(data.error || "Swing scan failed");
        const batchScanned = Math.min(data.total, offset + data.scanned);
        setProgress(previous => ({ scanned: batchScanned, total: data.total, failed: previous.failed + (Array.isArray(data.failed) ? data.failed.length : 0) }));
        setResults(previous => [...previous, ...(data.results || [])].sort((a, b) => b.setup_score - a.setup_score));
        if (data.next_offset == null) break; offset = data.next_offset;
      }
    } catch (scanError: any) {
      if (run === scanRun.current && scanError?.name !== "AbortError") setError(String(scanError?.message || scanError));
    }
    finally { if (run === scanRun.current) setScanning(false); }
  }

  function stopScan() { scanRun.current += 1; scanController.current?.abort(); scanController.current = null; setScanning(false); }
  async function analyseTicker(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTicker = tickerInput.trim().toUpperCase();
    if (!nextTicker) return;
    setTicker(nextTicker); setIndividualLoading(true); setIndividualError(null); setIndividualResult(null);
    try {
      const response = await fetch(`/api/swing-scan?ticker=${encodeURIComponent(nextTicker)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Ticker analysis failed");
      setIndividualResult(data.result);
    } catch (analysisError: any) {
      setIndividualError(String(analysisError?.message || analysisError));
    } finally { setIndividualLoading(false); }
  }
  const actionable = results.filter(result => result.status === "confirmed" && result.direction === "long" && result.risk_reward >= 2);
  const selectedUniverse = UNIVERSES.find(item => item.value === universe)!;

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 font-sans">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6"><div><div className="flex items-center gap-2 text-xs text-slate-500 mb-2"><Link href="/discover" className="hover:text-accent-400">Discovery</Link><span>/</span><span>Swing Analysis</span></div><h1 className="text-2xl font-bold text-navy-950 dark:text-white">Swing Opportunity Scanner</h1><p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Scan a whole market universe for breakouts, pullbacks and reversals — then drill into any ticker.</p></div></div>
      <section className="rounded-xl border border-accent-500/20 bg-accent-500/5 p-4 mb-6"><div className="text-sm font-semibold text-navy-950 dark:text-white mb-1">How this scan works</div><p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">Long-only scan: a setup must align with the uptrend and 200-day trend, show bullish price/volume/momentum confirmation, and offer at least 2:1 projected reward-to-risk. Forming and watch-only setups are not displayed as recommendations.</p></section>
      <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 mb-6 shadow-card"><div className="flex flex-col lg:flex-row lg:items-end gap-3"><div className="flex-1"><label htmlFor="swing-universe" className="block text-xs font-semibold text-slate-500 mb-1.5">Market universe</label><select id="swing-universe" value={universe} onChange={event => setUniverse(event.target.value as Universe)} disabled={scanning} className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm text-navy-950 dark:text-white">{UNIVERSES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="text-[11px] text-slate-500 mt-1">{selectedUniverse.description}</div></div>{scanning ? <button onClick={stopScan} className="px-5 py-2.5 rounded-lg bg-red-500/15 text-red-400 border border-red-500/20 text-sm font-semibold">Stop scan</button> : <button onClick={scanMarket} className="px-5 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-navy-950 text-sm font-semibold">Scan swing opportunities</button>}</div>{(scanning || progress.total > 0) && <div className="mt-4"><div className="flex justify-between text-xs text-slate-500 mb-1"><span>{scanning ? `Scanning ${selectedUniverse.label} · next batch in progress…` : "Scan complete"}</span><span>{progress.scanned} / {progress.total}{progress.failed ? ` · ${progress.failed} unavailable` : ""}</span></div><div className="h-2 rounded-full bg-slate-100 dark:bg-navy-800 overflow-hidden"><div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${progress.total ? (progress.scanned / progress.total) * 100 : 0}%` }} /></div><div className="mt-2 text-[11px] text-slate-500">Analysed {results.length} stocks with usable price history in 20-stock batches. The total is read from the selected universe, not hard-coded.</div></div>}{error && <div className="mt-3 text-sm text-red-400">{error}</div>}</section>
      {results.length > 0 && <section className="mb-6"><div className="flex items-end justify-between gap-3 mb-3"><div><h2 className="text-lg font-semibold text-navy-950 dark:text-white">Confirmed long setups</h2><p className="text-xs text-slate-500">{actionable.length} confirmed long setups from {progress.scanned} scanned stocks · {results.length} had usable history</p></div></div><div className="grid md:grid-cols-2 gap-4">{actionable.length > 0 ? actionable.map(result => <ResultCard key={result.ticker} result={result} />) : <div className="md:col-span-2 text-center py-10 text-sm text-slate-500">Scan complete, but no stock passed every strict long-only condition. Forming/watch candidates are intentionally not shown as recommendations.</div>}</div></section>}
      {!scanning && progress.total > 0 && results.length === 0 && <section className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-slate-500">Scan completed, but none of the {progress.scanned} stocks returned usable Yahoo price history. Try a smaller liquid universe such as Nifty 50 or Midcap 100.</section>}
      <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 shadow-card"><h2 className="text-lg font-semibold text-navy-950 dark:text-white mb-1">Analyse one ticker</h2><p className="text-xs text-slate-500 mb-3">Use this for a stock you already have in mind. It opens the full Technical Analysis view with Swing Analysis, chart patterns, Ichimoku, Elliott Waves and Volume Profile.</p><form onSubmit={analyseTicker} className="flex flex-col sm:flex-row gap-2 max-w-xl"><label htmlFor="individual-ticker" className="sr-only">Stock symbol</label><input id="individual-ticker" value={tickerInput} onChange={event => setTickerInput(event.target.value)} placeholder="Enter NSE symbol, e.g. TCS" className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-navy-950 dark:text-white text-sm" /><button type="submit" className="px-5 py-2.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold">Analyse ticker</button></form></section>
      {ticker && <section className="mt-6"><div className="flex items-center justify-between mb-3"><h2 className="text-lg font-semibold text-navy-950 dark:text-white">Detailed analysis: {ticker}</h2><button onClick={() => { setTicker(null); setIndividualResult(null); }} className="text-xs text-slate-500 hover:text-white">Close</button></div>{individualLoading && <div className="text-sm text-slate-500 py-4">Analysing swing setup...</div>}{individualError && <div className="text-sm text-red-400 py-4">{individualError}</div>}{individualResult && <div className="mb-6"><ResultCard result={individualResult} /></div>}<ChartPatterns symbol={ticker} /></section>}
    </main>
  );
}
