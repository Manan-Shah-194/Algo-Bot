"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { formatINR, signPrefix } from "@/lib/format";
import TickerAutocomplete from "@/components/TickerAutocomplete";
import {
  useScanContext,
  type MACrossoverEntry,
  type ScanUniverse,
} from "@/components/ScanProvider";

type MAType = "sma" | "ema";
type SMAPeriod = "20" | "50" | "100" | "200";
type EMAPeriod = "9" | "21" | "50" | "200";
type ViewFilter =
  | "all"
  | "crossed_above"
  | "crossed_below"
  | "near"
  | "golden_cross"
  | "death_cross"
  | "ema_9_21_bull"
  | "bull_stacked";

const SMA_TABS: { value: SMAPeriod; label: string; desc: string }[] = [
  { value: "20", label: "20 DMA", desc: "Short-term trend" },
  { value: "50", label: "50 DMA", desc: "Medium-term trend" },
  { value: "100", label: "100 DMA", desc: "Intermediate trend" },
  { value: "200", label: "200 DMA", desc: "Long-term trend" },
];

const EMA_TABS: { value: EMAPeriod; label: string; desc: string }[] = [
  { value: "9", label: "9 EMA", desc: "Fast momentum" },
  { value: "21", label: "21 EMA", desc: "Swing trend" },
  { value: "50", label: "50 EMA", desc: "Medium trend" },
  { value: "200", label: "200 EMA", desc: "Structural trend" },
];

const UNIVERSE_OPTIONS: { value: ScanUniverse; label: string }[] = [
  { value: "watchlist", label: "Watchlist" },
  { value: "holdings", label: "Holdings" },
  { value: "nifty50", label: "Nifty 50" },
  { value: "nifty_next50", label: "Nifty Next 50" },
  { value: "banknifty", label: "Bank Nifty" },
  { value: "fno", label: "F&O Stocks" },
  { value: "midcap", label: "Midcap Select" },
  { value: "midcap100", label: "Midcap 100" },
  { value: "smallcap100", label: "Smallcap 100" },
  { value: "nse_liquid", label: "NSE Liquid 50" },
  { value: "bse_sensex", label: "BSE Sensex 30" },
  { value: "bse100", label: "BSE 100" },
  { value: "all_bse", label: "All BSE" },
  { value: "all_nse", label: "All NSE (~2000+)" },
];

function distColor(dist: number | null): string {
  if (dist == null) return "text-slate-400";
  if (dist > 0) return "text-emerald-600 dark:text-emerald-400";
  if (dist > -2) return "text-amber-600 dark:text-amber-400";
  if (dist > -5) return "text-orange-500 dark:text-orange-400";
  return "text-red-500 dark:text-red-400";
}

function crossBadge(crossed: "above" | "below" | null) {
  if (!crossed) return null;
  if (crossed === "above") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
        Crossed Above
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">
      Crossed Below
    </span>
  );
}

function proximityBar(dist: number | null) {
  if (dist == null) return <span className="text-slate-400 text-xs">N/A</span>;
  const absDist = Math.abs(dist);
  const barWidth = Math.min(absDist * 5, 100);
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

function getFieldsForPeriod(
  entry: MACrossoverEntry,
  maType: MAType,
  period: SMAPeriod | EMAPeriod
) {
  if (maType === "sma") {
    const p = period as SMAPeriod;
    return {
      ma: entry[`sma${p}` as keyof MACrossoverEntry] as number | null,
      dist: entry[`dist_${p}` as keyof MACrossoverEntry] as number | null,
      crossed: entry[`crossed_${p}` as keyof MACrossoverEntry] as "above" | "below" | null,
      recentlyCrossed: entry[`recently_crossed_${p}` as keyof MACrossoverEntry] as boolean,
    };
  }
  const p = period as EMAPeriod;
  return {
    ma: entry[`ema${p}` as keyof MACrossoverEntry] as number | null,
    dist: entry[`dist_ema${p}` as keyof MACrossoverEntry] as number | null,
    crossed: entry[`crossed_ema${p}` as keyof MACrossoverEntry] as "above" | "below" | null,
    recentlyCrossed: entry[`recently_crossed_ema${p}` as keyof MACrossoverEntry] as boolean,
  };
}

export default function MAScannerView() {
  const { ma, setMaUniverse, startMaScan, stopMaScan } = useScanContext();

  const [maType, setMaType] = useState<MAType>("sma");
  const [smaPeriod, setSmaPeriod] = useState<SMAPeriod>("20");
  const [emaPeriod, setEmaPeriod] = useState<EMAPeriod>("9");
  const [viewFilter, setViewFilter] = useState<ViewFilter>("all");
  const [volOnly, setVolOnly] = useState(false);

  const [singleTicker, setSingleTicker] = useState("");
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<MACrossoverEntry | null>(null);

  const activePeriod = maType === "sma" ? smaPeriod : emaPeriod;
  const activeLabel = maType === "sma" ? `${smaPeriod} DMA` : `${emaPeriod} EMA`;

  async function handleSingleCheck(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const sym = singleTicker.trim().toUpperCase();
    if (!sym) return;
    setSingleLoading(true);
    setSingleError(null);
    setSingleResult(null);
    try {
      const res = await fetch(`/api/ma-scanner?ticker=${encodeURIComponent(sym)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "MA check failed");
      setSingleResult(json);
    } catch (err: any) {
      setSingleError(String(err?.message || err));
    } finally {
      setSingleLoading(false);
    }
  }

  const data = ma.results;
  const progressPct =
    ma.progress.total > 0
      ? Math.min(100, Math.round((ma.progress.scanned / ma.progress.total) * 100))
      : 0;

  const {
    aboveCount,
    belowCount,
    crossedAboveCount,
    crossedBelowCount,
    nearCount,
    goldenCount,
    deathCount,
    ema921BullCount,
    bullStackedCount,
    sorted,
  } = useMemo(() => {
    let above = 0;
    let below = 0;
    let crossUp = 0;
    let crossDown = 0;
    let near = 0;
    let golden = 0;
    let death = 0;
    let emaBull = 0;
    let stacked = 0;

    for (const entry of data) {
      const f = getFieldsForPeriod(entry, maType, activePeriod);
      if (f.dist != null) {
        if (f.dist > 0) above++;
        if (f.dist < 0) below++;
        if (Math.abs(f.dist) <= 2) near++;
      }
      if (f.crossed === "above") crossUp++;
      if (f.crossed === "below") crossDown++;
      if (entry.golden_cross) golden++;
      if (entry.death_cross) death++;
      if (entry.ema_9_21_cross === "bullish") emaBull++;
      if (entry.ma_alignment === "bull_stacked") stacked++;
    }

    const filteredRows = data.filter((entry) => {
      const f = getFieldsForPeriod(entry, maType, activePeriod);
      if (f.ma == null && viewFilter !== "golden_cross" && viewFilter !== "death_cross" && viewFilter !== "ema_9_21_bull" && viewFilter !== "bull_stacked") {
        return false;
      }
      if (volOnly && !entry.volume_confirmed) return false;
      if (viewFilter === "crossed_above") return f.crossed === "above";
      if (viewFilter === "crossed_below") return f.crossed === "below";
      if (viewFilter === "near") return f.dist != null && Math.abs(f.dist) <= 2;
      if (viewFilter === "golden_cross") return entry.golden_cross;
      if (viewFilter === "death_cross") return entry.death_cross;
      if (viewFilter === "ema_9_21_bull") return entry.ema_9_21_cross === "bullish";
      if (viewFilter === "bull_stacked") return entry.ma_alignment === "bull_stacked";
      return true;
    });

    const sortedRows = [...filteredRows].sort((a, b) => {
      const af = getFieldsForPeriod(a, maType, activePeriod);
      const bf = getFieldsForPeriod(b, maType, activePeriod);
      if (af.recentlyCrossed !== bf.recentlyCrossed) return af.recentlyCrossed ? -1 : 1;
      if (a.volume_confirmed !== b.volume_confirmed) return a.volume_confirmed ? -1 : 1;
      return Math.abs(af.dist ?? 999) - Math.abs(bf.dist ?? 999);
    });

    return {
      aboveCount: above,
      belowCount: below,
      crossedAboveCount: crossUp,
      crossedBelowCount: crossDown,
      nearCount: near,
      goldenCount: golden,
      deathCount: death,
      ema921BullCount: emaBull,
      bullStackedCount: stacked,
      sorted: sortedRows,
    };
  }, [data, maType, activePeriod, viewFilter, volOnly]);

  const filterButtons: { value: ViewFilter; label: string }[] = [
    { value: "all", label: `All (${data.length})` },
    { value: "crossed_above", label: `Crossed Above (${crossedAboveCount})` },
    { value: "crossed_below", label: `Crossed Below (${crossedBelowCount})` },
    { value: "near", label: `Near ±2% (${nearCount})` },
    { value: "golden_cross", label: `Golden Cross (${goldenCount})` },
    { value: "death_cross", label: `Death Cross (${deathCount})` },
    { value: "ema_9_21_bull", label: `9/21 EMA Bull (${ema921BullCount})` },
    { value: "bull_stacked", label: `Bull Stacked (${bullStackedCount})` },
  ];

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-navy-950 dark:text-white mb-1">
            Moving Average &amp; Crossover Scanner
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track SMA (20/50/100/200), EMA (9/21/50/200), Golden/Death Crosses &amp; 1.5x+ Volume confirmation across NSE &amp; BSE.
          </p>
        </div>

        {/* SMA vs EMA Toggle */}
        <div className="flex gap-1 bg-slate-200 dark:bg-navy-800 p-1 rounded-xl border border-slate-300 dark:border-navy-600 w-fit">
          <button
            type="button"
            onClick={() => { setMaType("sma"); setViewFilter("all"); }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              maType === "sma"
                ? "bg-gold-500 text-navy-950 shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:text-white"
            }`}
          >
            SMA (DMA)
          </button>
          <button
            type="button"
            onClick={() => { setMaType("ema"); setViewFilter("all"); }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              maType === "ema"
                ? "bg-gold-500 text-navy-950 shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:text-white"
            }`}
          >
            EMA (Fast)
          </button>
        </div>
      </div>

      {/* Controls: Universe Scan + Single Stock */}
      <div className="flex flex-col lg:flex-row gap-3 mb-5">
        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={ma.universe}
            onChange={(e) => setMaUniverse(e.target.value as ScanUniverse)}
            disabled={ma.scanning}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm font-medium text-navy-950 dark:text-white"
          >
            {UNIVERSE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>

          {ma.scanning ? (
            <button
              type="button"
              onClick={stopMaScan}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-semibold transition-colors"
            >
              Stop ({ma.progress.scanned}/{ma.progress.total || "…"})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startMaScan()}
              className="px-5 py-2 bg-gold-500 hover:bg-gold-400 text-navy-950 rounded-lg text-sm font-bold transition-colors"
            >
              Scan
            </button>
          )}
        </div>

        <form onSubmit={handleSingleCheck} className="flex gap-2 flex-1 max-w-md lg:ml-auto">
          <div className="flex-1">
            <TickerAutocomplete
              value={singleTicker}
              onChange={setSingleTicker}
              placeholder="Single stock MA check (e.g. RELIANCE)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm text-navy-950 dark:text-white w-full"
            />
          </div>
          <button
            type="submit"
            disabled={singleLoading}
            className="px-4 py-2 rounded-lg bg-navy-700 hover:bg-navy-600 text-white text-sm font-semibold disabled:opacity-50"
          >
            {singleLoading ? "…" : "Check"}
          </button>
        </form>
      </div>

      {ma.scanning && (
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Scanning in background (safe to switch tabs)…</span>
            <span>{ma.progress.scanned} / {ma.progress.total || "…"} ({progressPct}%)</span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-2">
            <div
              className="bg-gold-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {(ma.error || singleError) && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm">
          {singleError || ma.error}
        </div>
      )}

      {/* Single Stock Card */}
      {singleResult && (
        <div className="mb-5 p-4 rounded-xl bg-navy-800 border border-gold-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <Link href={`/stock/${singleResult.ticker}`} className="text-base font-bold text-white hover:text-gold-400">
                {singleResult.ticker}
              </Link>{" "}
              <span className="text-sm text-slate-300 font-semibold">{formatINR(singleResult.ltp, 2)}</span>
              <span className={`ml-2 text-xs font-semibold ${singleResult.change_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {signPrefix(singleResult.change_pct)}{singleResult.change_pct.toFixed(2)}%
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {singleResult.golden_cross && <span className="px-2 py-0.5 rounded-full bg-gold-500/20 text-gold-300 border border-gold-500/40 font-semibold">Golden Cross (50&gt;200)</span>}
              {singleResult.death_cross && <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/40 font-semibold">Death Cross</span>}
              {singleResult.ema_9_21_cross === "bullish" && <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">9/21 EMA Bull</span>}
              {singleResult.volume_ratio != null && (
                <span className={`px-2 py-0.5 rounded-full font-semibold ${singleResult.volume_confirmed ? "bg-emerald-500/20 text-emerald-300" : "bg-navy-700 text-slate-300"}`}>
                  Vol {singleResult.volume_ratio}x
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div><span className="text-slate-400">20 DMA:</span> <strong className="text-slate-200">{singleResult.sma20 ? formatINR(singleResult.sma20, 2) : "—"}</strong> <span className={distColor(singleResult.dist_20)}>({singleResult.dist_20 != null ? `${signPrefix(singleResult.dist_20)}${singleResult.dist_20}%` : "—"})</span></div>
            <div><span className="text-slate-400">50 DMA:</span> <strong className="text-slate-200">{singleResult.sma50 ? formatINR(singleResult.sma50, 2) : "—"}</strong> <span className={distColor(singleResult.dist_50)}>({singleResult.dist_50 != null ? `${signPrefix(singleResult.dist_50)}${singleResult.dist_50}%` : "—"})</span></div>
            <div><span className="text-slate-400">200 DMA:</span> <strong className="text-slate-200">{singleResult.sma200 ? formatINR(singleResult.sma200, 2) : "—"}</strong> <span className={distColor(singleResult.dist_200)}>({singleResult.dist_200 != null ? `${signPrefix(singleResult.dist_200)}${singleResult.dist_200}%` : "—"})</span></div>
            <div><span className="text-slate-400">9 / 21 EMA:</span> <strong className="text-slate-200">{singleResult.ema9 ? formatINR(singleResult.ema9, 1) : "—"} / {singleResult.ema21 ? formatINR(singleResult.ema21, 1) : "—"}</strong></div>
          </div>
        </div>
      )}

      {/* Period Selector (SMA or EMA) */}
      <div className="flex flex-wrap gap-1 mb-4 bg-slate-200 dark:bg-navy-800 p-1 rounded-xl w-fit border border-slate-300 dark:border-navy-700">
        {(maType === "sma" ? SMA_TABS : EMA_TABS).map((tab) => {
          const isSelected = activePeriod === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                if (maType === "sma") setSmaPeriod(tab.value as SMAPeriod);
                else setEmaPeriod(tab.value as EMAPeriod);
              }}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                isSelected
                  ? "bg-white dark:bg-navy-700 text-navy-950 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-navy-950 dark:hover:text-white"
              }`}
            >
              <span>{tab.label}</span>
              <span className="block text-[10px] font-normal opacity-75">{tab.desc}</span>
            </button>
          );
        })}
      </div>

      {data.length > 0 && (
        <>
          {/* Summary Badges */}
          <div className="flex flex-wrap gap-2.5 mb-4">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Above {activeLabel}</span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{aboveCount}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
              <span className="text-xs text-red-700 dark:text-red-400 font-medium">Below {activeLabel}</span>
              <span className="text-sm font-bold text-red-700 dark:text-red-300">{belowCount}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Crossed Above</span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{crossedAboveCount}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
              <span className="text-xs text-red-700 dark:text-red-400 font-medium">Crossed Below</span>
              <span className="text-sm font-bold text-red-700 dark:text-red-300">{crossedBelowCount}</span>
            </div>
            {goldenCount > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gold-500/15 border border-gold-500/40">
                <span className="text-xs text-gold-300 font-medium">Golden Cross (50&gt;200)</span>
                <span className="text-sm font-bold text-gold-400">{goldenCount}</span>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">Near (±2%)</span>
              <span className="text-sm font-bold text-amber-700 dark:text-amber-300">{nearCount}</span>
            </div>
          </div>

          {/* High-Contrast Filter Row */}
          <div className="flex flex-wrap gap-2 mb-4 items-center">
            {filterButtons.map((f) => {
              const active = viewFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setViewFilter(f.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs transition-colors border ${
                    active
                      ? "bg-gold-500 text-navy-950 font-bold border-gold-400 shadow-sm"
                      : "bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-navy-600 font-medium hover:bg-slate-200 dark:hover:bg-navy-700"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setVolOnly((v) => !v)}
              className={`ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                volOnly
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-navy-600 hover:bg-slate-200 dark:hover:bg-navy-700"
              }`}
            >
              {volOnly ? "✓ Volume ≥ 1.5x Only" : "Volume ≥ 1.5x Only"}
            </button>
          </div>

          {/* Results Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-navy-700">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-navy-800 border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">Stock</th>
                  <th className="text-right px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">LTP</th>
                  <th className="text-right px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">{activeLabel}</th>
                  <th className="text-center px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">Status &amp; Signals</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 min-w-[200px]">Distance from MA</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((entry) => {
                  const fields = getFieldsForPeriod(entry, maType, activePeriod);
                  return (
                    <tr
                      key={entry.ticker}
                      className={`border-b border-slate-100 dark:border-navy-700/50 hover:bg-slate-50 dark:hover:bg-navy-800/50 transition-colors ${
                        fields.recentlyCrossed ? "bg-yellow-50/50 dark:bg-yellow-900/10" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/stock/${entry.ticker}`}
                            className="font-semibold text-navy-950 dark:text-white hover:text-gold-600 dark:hover:text-gold-400 transition-colors"
                          >
                            {entry.ticker}
                          </Link>
                          {entry.golden_cross && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-gold-500/20 text-gold-300 border border-gold-500/30">
                              Golden Cross
                            </span>
                          )}
                          {entry.death_cross && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/30">
                              Death Cross
                            </span>
                          )}
                          {entry.ema_9_21_cross === "bullish" && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300">
                              9/21 Bull
                            </span>
                          )}
                          {entry.ma_alignment === "bull_stacked" && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-300">
                              Stacked
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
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
                        {fields.ma != null ? formatINR(fields.ma, 2) : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {fields.recentlyCrossed ? (
                            crossBadge(fields.crossed)
                          ) : fields.dist != null ? (
                            <span className={`text-xs font-medium ${fields.dist >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                              {fields.dist >= 0 ? "Above" : "Below"}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                          {entry.volume_ratio != null && (
                            <span className={`text-[10px] font-medium ${entry.volume_confirmed ? "text-emerald-400" : "text-slate-500"}`}>
                              {entry.volume_ratio}x Vol {entry.volume_confirmed ? "✓" : ""}
                            </span>
                          )}
                        </div>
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
                      No stocks match the current filter criteria for {activeLabel}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            {sorted.length} stock{sorted.length !== 1 ? "s" : ""} shown · Crossovers detected within the last 5 sessions (10 sessions for Golden/Death Cross) · Volume ≥ 1.5x confirms breakout conviction.
          </p>
        </>
      )}

      {!ma.scanning && data.length === 0 && !ma.error && (
        <div className="text-center py-12 bg-slate-50 dark:bg-navy-800/40 rounded-2xl border border-slate-200 dark:border-navy-700">
          <h3 className="text-lg font-semibold text-navy-950 dark:text-white mb-2">
            Moving Average &amp; Golden Cross Scanner
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
            Spot 20/50/100/200 DMA crossovers, 9/21 EMA swing crosses, Golden Crosses (50&gt;200 DMA), and volume-confirmed breakouts across NSE &amp; BSE.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-lg mx-auto text-left px-4">
            {(maType === "sma" ? SMA_TABS : EMA_TABS).map((tab) => (
              <div key={tab.value} className="p-3 rounded-lg bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
                <div className="text-sm font-bold text-navy-950 dark:text-white">{tab.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{tab.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
