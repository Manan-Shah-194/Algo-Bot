"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { formatINR, signPrefix } from "@/lib/format";

interface MACrossoverEntry {
  ticker: string;
  name: string;
  ltp: number;
  change_pct: number;
  sma20: number | null;
  sma50: number | null;
  sma100: number | null;
  sma200: number | null;
  dist_20: number | null;
  dist_50: number | null;
  dist_100: number | null;
  dist_200: number | null;
  crossed_20: "above" | "below" | null;
  crossed_50: "above" | "below" | null;
  crossed_100: "above" | "below" | null;
  crossed_200: "above" | "below" | null;
  recently_crossed_20: boolean;
  recently_crossed_50: boolean;
  recently_crossed_100: boolean;
  recently_crossed_200: boolean;
}

type MAPeriod = "20" | "50" | "100" | "200";
type ViewFilter = "all" | "crossed_above" | "crossed_below" | "near";

const MA_TABS: { value: MAPeriod; label: string; desc: string }[] = [
  { value: "20", label: "20 DMA", desc: "Short-term trend" },
  { value: "50", label: "50 DMA", desc: "Medium-term trend" },
  { value: "100", label: "100 DMA", desc: "Intermediate trend" },
  { value: "200", label: "200 DMA", desc: "Long-term trend" },
];

const UNIVERSE_OPTIONS = [
  { value: "watchlist", label: "Watchlist" },
  { value: "holdings", label: "Holdings" },
  { value: "nifty50", label: "Nifty 50" },
  { value: "nifty_next50", label: "Nifty Next 50" },
  { value: "banknifty", label: "Bank Nifty" },
  { value: "midcap", label: "Midcap Select" },
  { value: "midcap100", label: "Midcap 100" },
  { value: "smallcap100", label: "Smallcap 100" },
  { value: "nse_liquid", label: "NSE Liquid 50" },
  { value: "all_nse", label: "All NSE (~2000+)" },
];

function distColor(dist: number | null): string {
  if (dist == null) return "text-slate-400";
  if (dist > 5) return "text-emerald-600 dark:text-emerald-400";
  if (dist > 0) return "text-emerald-500 dark:text-emerald-400";
  if (dist > -2) return "text-amber-600 dark:text-amber-400";
  if (dist > -5) return "text-orange-500 dark:text-orange-400";
  return "text-red-500 dark:text-red-400";
}

function crossBadge(crossed: "above" | "below" | null) {
  if (!crossed) return null;
  if (crossed === "above") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 10l7-7m0 0l7 7m-7-7v18" /></svg>
        Crossed Above
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>
      Crossed Below
    </span>
  );
}

function proximityBar(dist: number | null) {
  if (dist == null) return <span className="text-slate-400 text-xs">N/A</span>;
  const absDist = Math.abs(dist);
  const maxWidth = 100;
  const barWidth = Math.min(absDist * 5, maxWidth);
  const isAbove = dist >= 0;
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-2 bg-slate-200 dark:bg-navy-700 rounded-full overflow-hidden relative">
        <div className="absolute inset-0 flex">
          <div className="w-1/2" />
          <div className="w-px bg-slate-400 dark:bg-slate-500" />
          <div className="w-1/2" />
        </div>
        {isAbove ? (
          <div
            className="h-full bg-emerald-500 rounded-full absolute"
            style={{ left: "50%", width: `${barWidth / 2}%` }}
          />
        ) : (
          <div
            className="h-full bg-red-500 rounded-full absolute"
            style={{ right: "50%", width: `${barWidth / 2}%` }}
          />
        )}
      </div>
      <span className={`text-sm font-mono font-semibold min-w-[60px] text-right ${distColor(dist)}`}>
        {signPrefix(dist)}{dist.toFixed(2)}%
      </span>
    </div>
  );
}

const LARGE_UNIVERSES = new Set(["all_nse", "midcap100", "smallcap100"]);

export default function MAScannerPage() {
  const [data, setData] = useState<MACrossoverEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [universe, setUniverse] = useState("nifty50");
  const [activeTab, setActiveTab] = useState<MAPeriod>("20");
  const [viewFilter, setViewFilter] = useState<ViewFilter>("all");
  const [progress, setProgress] = useState("");
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);

  const runScan = useCallback(async () => {
    setLoading(true);
    setError(null);
    setData([]);
    setScanProgress(null);
    setProgress("Fetching stock list...");

    const isLarge = LARGE_UNIVERSES.has(universe);

    try {
      if (isLarge) {
        // Streaming mode for large universes
        const res = await fetch(`/api/ma-scanner?universe=${universe}&stream=1`);
        if (!res.ok) throw new Error(`Failed (${res.status})`);

        const reader = res.body?.getReader();
        if (!reader) throw new Error("No stream");

        const decoder = new TextDecoder();
        let buffer = "";
        const results: MACrossoverEntry[] = [];

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const msg = JSON.parse(line);
              if (msg.type === "meta") {
                setScanProgress({ done: 0, total: msg.total });
                setProgress(`Scanning ${msg.total} stocks...`);
              } else if (msg.type === "result") {
                results.push(msg.data);
                setScanProgress({ done: msg.done, total: msg.total });
                setProgress(`${msg.done}/${msg.total} stocks scanned (${results.length} with data)`);
                if (results.length % 20 === 0 || msg.done === msg.total) {
                  setData([...results]);
                }
              } else if (msg.type === "progress") {
                setScanProgress({ done: msg.done, total: msg.total });
                setProgress(`${msg.done}/${msg.total} stocks scanned (${results.length} with data)`);
              } else if (msg.type === "done") {
                setData([...results]);
              }
            } catch {}
          }
        }
        setData([...results]);
      } else {
        // Normal mode for smaller universes
        setProgress("Fetching stock data...");
        const res = await fetch(`/api/ma-scanner?universe=${universe}`);
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error || `Failed (${res.status})`);
        }
        setProgress("Processing results...");
        const json = await res.json();
        setData(json.results || []);
      }
    } catch (e: any) {
      setError(e.message || "Something went wrong");
    } finally {
      setLoading(false);
      setProgress("");
      setScanProgress(null);
    }
  }, [universe]);

  const getFieldsForPeriod = (entry: MACrossoverEntry, period: MAPeriod) => {
    const key = `sma${period}` as keyof MACrossoverEntry;
    const distKey = `dist_${period}` as keyof MACrossoverEntry;
    const crossKey = `crossed_${period}` as keyof MACrossoverEntry;
    const recentKey = `recently_crossed_${period}` as keyof MACrossoverEntry;
    return {
      sma: entry[key] as number | null,
      dist: entry[distKey] as number | null,
      crossed: entry[crossKey] as "above" | "below" | null,
      recentlyCrossed: entry[recentKey] as boolean,
    };
  };

  const filtered = data.filter((entry) => {
    const fields = getFieldsForPeriod(entry, activeTab);
    if (fields.sma == null) return false;
    if (viewFilter === "crossed_above") return fields.crossed === "above";
    if (viewFilter === "crossed_below") return fields.crossed === "below";
    if (viewFilter === "near") return fields.dist != null && Math.abs(fields.dist) <= 2;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const aFields = getFieldsForPeriod(a, activeTab);
    const bFields = getFieldsForPeriod(b, activeTab);
    if (aFields.recentlyCrossed && !bFields.recentlyCrossed) return -1;
    if (!aFields.recentlyCrossed && bFields.recentlyCrossed) return 1;
    const aDist = Math.abs(aFields.dist ?? 999);
    const bDist = Math.abs(bFields.dist ?? 999);
    return aDist - bDist;
  });

  const crossedAboveCount = data.filter((e) => getFieldsForPeriod(e, activeTab).crossed === "above").length;
  const crossedBelowCount = data.filter((e) => getFieldsForPeriod(e, activeTab).crossed === "below").length;
  const nearCount = data.filter((e) => {
    const d = getFieldsForPeriod(e, activeTab).dist;
    return d != null && Math.abs(d) <= 2;
  }).length;
  const aboveCount = data.filter((e) => {
    const d = getFieldsForPeriod(e, activeTab).dist;
    return d != null && d > 0;
  }).length;
  const belowCount = data.filter((e) => {
    const d = getFieldsForPeriod(e, activeTab).dist;
    return d != null && d < 0;
  }).length;

  return (
    <main className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-1">
        Moving Average Scanner
      </h1>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
        Stocks crossing or near key moving averages — spot trend changes early
      </p>

      {/* Controls */}
      <div className="flex flex-wrap gap-3 mb-5 items-center">
        <select
          value={universe}
          onChange={(e) => setUniverse(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm font-medium text-navy-950 dark:text-white"
        >
          {UNIVERSE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <button
          onClick={runScan}
          disabled={loading}
          className="px-5 py-2 bg-navy-800 dark:bg-gold-500 text-white dark:text-navy-950 rounded-lg text-sm font-semibold hover:bg-navy-700 dark:hover:bg-gold-400 disabled:opacity-50 transition-colors"
        >
          {loading ? "Scanning..." : "Scan"}
        </button>
        {progress && (
          <span className="text-sm text-slate-500 dark:text-slate-400 animate-pulse">{progress}</span>
        )}
      </div>

      {/* Streaming progress bar */}
      {scanProgress && (
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>{scanProgress.done} / {scanProgress.total} stocks</span>
            <span>{Math.round((scanProgress.done / scanProgress.total) * 100)}%</span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-2">
            <div
              className="bg-gold-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${(scanProgress.done / scanProgress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* MA Period Tabs */}
      <div className="flex gap-1 mb-4 bg-slate-100 dark:bg-navy-800 p-1 rounded-xl w-fit">
        {MA_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => { setActiveTab(tab.value); setViewFilter("all"); }}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === tab.value
                ? "bg-white dark:bg-navy-700 text-navy-950 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-navy-800 dark:hover:text-slate-200"
            }`}
          >
            <span>{tab.label}</span>
            <span className="block text-[10px] font-normal opacity-70">{tab.desc}</span>
          </button>
        ))}
      </div>

      {data.length > 0 && (
        <>
          {/* Summary strip */}
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Above {activeTab} DMA</span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{aboveCount}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
              <span className="text-xs text-red-700 dark:text-red-400 font-medium">Below {activeTab} DMA</span>
              <span className="text-sm font-bold text-red-700 dark:text-red-300">{belowCount}</span>
            </div>
            {crossedAboveCount > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Crossed Above</span>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{crossedAboveCount}</span>
              </div>
            )}
            {crossedBelowCount > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                <span className="text-xs text-red-700 dark:text-red-400 font-medium">Crossed Below</span>
                <span className="text-sm font-bold text-red-700 dark:text-red-300">{crossedBelowCount}</span>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">Near (within 2%)</span>
              <span className="text-sm font-bold text-amber-700 dark:text-amber-300">{nearCount}</span>
            </div>
          </div>

          {/* Filter buttons */}
          <div className="flex gap-2 mb-4">
            {(
              [
                { value: "all", label: "All" },
                { value: "crossed_above", label: `Crossed Above (${crossedAboveCount})` },
                { value: "crossed_below", label: `Crossed Below (${crossedBelowCount})` },
                { value: "near", label: `Near MA (${nearCount})` },
              ] as { value: ViewFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.value}
                onClick={() => setViewFilter(f.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  viewFilter === f.value
                    ? "bg-navy-800 dark:bg-gold-500 text-white dark:text-navy-950"
                    : "bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-navy-700"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Results table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-navy-700">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-navy-800 border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">Stock</th>
                  <th className="text-right px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">LTP</th>
                  <th className="text-right px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">{activeTab} DMA</th>
                  <th className="text-center px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">Status</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 min-w-[200px]">Distance from MA</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((entry) => {
                  const fields = getFieldsForPeriod(entry, activeTab);
                  return (
                    <tr
                      key={entry.ticker}
                      className={`border-b border-slate-100 dark:border-navy-700/50 hover:bg-slate-50 dark:hover:bg-navy-800/50 transition-colors ${
                        fields.recentlyCrossed ? "bg-yellow-50/50 dark:bg-yellow-900/10" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/stock/${entry.ticker}`}
                          className="font-semibold text-navy-950 dark:text-white hover:text-gold-600 dark:hover:text-gold-400 transition-colors"
                        >
                          {entry.ticker}
                        </Link>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[150px]">
                          {entry.name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-semibold text-navy-950 dark:text-white">
                          {formatINR(entry.ltp, 2)}
                        </span>
                        <div className={`text-xs ${entry.change_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                          {signPrefix(entry.change_pct)}{entry.change_pct.toFixed(2)}%
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        {fields.sma != null ? formatINR(fields.sma, 2) : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {fields.recentlyCrossed ? (
                          crossBadge(fields.crossed)
                        ) : fields.dist != null ? (
                          <span className={`text-xs font-medium ${fields.dist >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                            {fields.dist >= 0 ? "Above" : "Below"}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {proximityBar(fields.dist)}
                      </td>
                    </tr>
                  );
                })}
                {sorted.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400 dark:text-slate-500">
                      {viewFilter !== "all"
                        ? `No stocks match the "${viewFilter.replace(/_/g, " ")}" filter for ${activeTab} DMA`
                        : `No data available. Hit "Scan" to analyze.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            {sorted.length} stock{sorted.length !== 1 ? "s" : ""} shown.
            Crossovers detected within the last 5 trading sessions.
            Distance shows how far the current price is from the moving average (positive = above, negative = below).
          </p>
        </>
      )}

      {!loading && data.length === 0 && !error && (
        <div className="text-center py-16">
          <div className="text-4xl mb-3">📊</div>
          <h2 className="text-lg font-semibold text-navy-950 dark:text-white mb-2">
            Moving Average Scanner
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
            Find stocks that have recently crossed or are about to cross key moving averages.
            Great for spotting trend changes and timing entries.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-lg mx-auto text-left">
            {MA_TABS.map((tab) => (
              <div key={tab.value} className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
                <div className="text-sm font-bold text-navy-950 dark:text-white">{tab.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{tab.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
