"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { formatINR, signPrefix } from "@/lib/format";

interface ShortSignal {
  signal: string;
  type: "bearish" | "neutral";
  detail: string;
  weight: number;
}

interface ShortCandidate {
  ticker: string;
  ltp: number;
  change_pct: number;
  short_score: number;
  urgency: "FLASH_SHORT" | "SHORT_CANDIDATE" | "WATCH_FOR_SHORT" | "NOT_RECOMMENDED";
  signals: ShortSignal[];
  key_levels: {
    resistance: number | null;
    support: number | null;
    stop_loss: number | null;
    target: number | null;
  };
  risk_reward: number | null;
  volume_ratio: number | null;
  summary: string;
}

type Urgency = ShortCandidate["urgency"];

const PRICE_RANGES = [
  { label: "All Prices", min: 0, max: Infinity },
  { label: "Under ₹100", min: 0, max: 100 },
  { label: "₹100 – ₹500", min: 100, max: 500 },
  { label: "₹500 – ₹2,000", min: 500, max: 2000 },
  { label: "₹2,000 – ₹5,000", min: 2000, max: 5000 },
  { label: "Above ₹5,000", min: 5000, max: Infinity },
];

const URGENCY_OPTIONS: { label: string; value: Urgency | "ALL" }[] = [
  { label: "All Categories", value: "ALL" },
  { label: "Flash Short", value: "FLASH_SHORT" },
  { label: "Short Candidate", value: "SHORT_CANDIDATE" },
  { label: "Watch List", value: "WATCH_FOR_SHORT" },
];

const SORT_OPTIONS = [
  { label: "Score (High → Low)", value: "score_desc" },
  { label: "Score (Low → High)", value: "score_asc" },
  { label: "Drop % (Biggest)", value: "drop_desc" },
  { label: "Price (Low → High)", value: "price_asc" },
  { label: "Price (High → Low)", value: "price_desc" },
  { label: "Volume (Highest)", value: "volume_desc" },
];

const URGENCY_STYLES: Record<Urgency, { badge: string; border: string; label: string }> = {
  FLASH_SHORT: {
    badge: "bg-red-600 text-white",
    border: "border-red-500 dark:border-red-400",
    label: "Flash Short",
  },
  SHORT_CANDIDATE: {
    badge: "bg-orange-500 text-white",
    border: "border-orange-400 dark:border-orange-500",
    label: "Short Candidate",
  },
  WATCH_FOR_SHORT: {
    badge: "bg-yellow-500 text-white dark:bg-yellow-600",
    border: "border-yellow-400 dark:border-yellow-600",
    label: "Watch",
  },
  NOT_RECOMMENDED: {
    badge: "bg-slate-400 text-white",
    border: "border-slate-300 dark:border-navy-600",
    label: "Not Recommended",
  },
};

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-navy-700 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${score}%`,
          background: `linear-gradient(90deg, #f59e0b ${0}%, #ef4444 ${100}%)`,
        }}
      />
    </div>
  );
}

function CandidateCard({ c }: { c: ShortCandidate }) {
  const [expanded, setExpanded] = useState(false);
  const style = URGENCY_STYLES[c.urgency];

  return (
    <div className={`rounded-xl border-2 ${style.border} bg-white dark:bg-navy-900 shadow-card overflow-hidden`}>
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href={`/stock/${c.ticker}`} className="text-lg font-bold text-slate-800 dark:text-slate-100 hover:underline">
              {c.ticker}
            </Link>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${style.badge}`}>
              {style.label}
            </span>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {formatINR(c.ltp, 2)}
            </div>
            <div className="text-sm font-medium text-red-600 dark:text-red-400">
              {"▼"} {signPrefix(c.change_pct)}{c.change_pct.toFixed(2)}%
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>Short Score</span>
            <span className="font-bold text-red-600 dark:text-red-400">{c.short_score}/100</span>
          </div>
          <ScoreBar score={c.short_score} />
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300">{c.summary}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="bg-slate-50 dark:bg-navy-800 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Resistance</div>
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              {c.key_levels.resistance != null ? formatINR(c.key_levels.resistance, 2) : "—"}
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-navy-800 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Support</div>
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              {c.key_levels.support != null ? formatINR(c.key_levels.support, 2) : "—"}
            </div>
          </div>
          <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Stop Loss</div>
            <div className="font-semibold text-red-600 dark:text-red-400">
              {c.key_levels.stop_loss != null ? formatINR(c.key_levels.stop_loss, 2) : "—"}
            </div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Target</div>
            <div className="font-semibold text-emerald-600 dark:text-emerald-400">
              {c.key_levels.target != null ? formatINR(c.key_levels.target, 2) : "—"}
            </div>
          </div>
        </div>

        <div className="flex gap-4 text-xs text-slate-500 dark:text-slate-400">
          {c.risk_reward != null && (
            <span>Risk:Reward <span className="font-semibold text-slate-700 dark:text-slate-200">1:{c.risk_reward}</span></span>
          )}
          {c.volume_ratio != null && (
            <span>Volume <span className="font-semibold text-slate-700 dark:text-slate-200">{c.volume_ratio.toFixed(1)}x</span></span>
          )}
        </div>

        <button onClick={() => setExpanded(!expanded)} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
          {expanded ? "Hide" : "Show"} {c.signals.length} signals
        </button>

        {expanded && (
          <div className="space-y-1">
            {c.signals.map((s, i) => (
              <div
                key={i}
                className={`flex items-start gap-2 text-xs p-2 rounded-lg ${s.type === "bearish" ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300" : "bg-slate-50 dark:bg-navy-800 text-slate-600 dark:text-slate-300"}`}
              >
                <span className="font-medium whitespace-nowrap">{s.signal}</span>
                <span className="text-slate-500 dark:text-slate-400">{s.detail}</span>
                <span className="ml-auto font-mono text-[10px] opacity-60">+{s.weight}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const selectClass = "px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500/30 appearance-none cursor-pointer";

export default function ShortSellingPage() {
  const [candidates, setCandidates] = useState<ShortCandidate[]>([]);
  const [scannedAt, setScannedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [priceIdx, setPriceIdx] = useState(0);
  const [urgencyFilter, setUrgencyFilter] = useState<Urgency | "ALL">("ALL");
  const [sortBy, setSortBy] = useState("score_desc");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/short-selling");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setCandidates(data.candidates || []);
      setScannedAt(data.scanned_at || null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Apply nested filters
  const filtered = candidates.filter(c => {
    const range = PRICE_RANGES[priceIdx];
    if (c.ltp < range.min || c.ltp >= range.max) return false;
    if (urgencyFilter !== "ALL" && c.urgency !== urgencyFilter) return false;
    return true;
  });

  // Sort
  const sorted = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "score_asc": return a.short_score - b.short_score;
      case "drop_desc": return a.change_pct - b.change_pct;
      case "price_asc": return a.ltp - b.ltp;
      case "price_desc": return b.ltp - a.ltp;
      case "volume_desc": return (b.volume_ratio ?? 0) - (a.volume_ratio ?? 0);
      default: return b.short_score - a.short_score;
    }
  });

  const flash = sorted.filter(c => c.urgency === "FLASH_SHORT");
  const shorts = sorted.filter(c => c.urgency === "SHORT_CANDIDATE");
  const watch = sorted.filter(c => c.urgency === "WATCH_FOR_SHORT");

  const activeFilters = (priceIdx !== 0 ? 1 : 0) + (urgencyFilter !== "ALL" ? 1 : 0) + (sortBy !== "score_desc" ? 1 : 0);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Short Selling Scanner</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Scans the market for stocks falling drastically — potential short-selling candidates
          </p>
        </div>
        <div className="flex items-center gap-3">
          {scannedAt && (
            <span className="text-xs text-slate-400 dark:text-slate-500">
              Last scanned: {new Date(scannedAt).toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={fetchData}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 transition-colors"
          >
            {loading ? "Scanning..." : "Rescan"}
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-navy-800/50 rounded-xl border border-slate-200 dark:border-navy-700 p-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mr-1">Filters</span>

        <select value={priceIdx} onChange={e => setPriceIdx(Number(e.target.value))} className={selectClass}>
          {PRICE_RANGES.map((r, i) => <option key={i} value={i}>{r.label}</option>)}
        </select>

        <select value={urgencyFilter} onChange={e => setUrgencyFilter(e.target.value as Urgency | "ALL")} className={selectClass}>
          {URGENCY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        <select value={sortBy} onChange={e => setSortBy(e.target.value)} className={selectClass}>
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        {activeFilters > 0 && (
          <button
            onClick={() => { setPriceIdx(0); setUrgencyFilter("ALL"); setSortBy("score_desc"); }}
            className="text-xs text-red-500 hover:text-red-400 ml-auto"
          >
            Clear filters ({activeFilters})
          </button>
        )}

        {!loading && (
          <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto">
            {sorted.length} of {candidates.length} stocks
          </span>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-slate-400 dark:text-slate-500">Scanning for short candidates...</span>
          </div>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4 text-sm text-red-700 dark:text-red-300">
          Error: {error}
        </div>
      )}

      {/* Results — grouped by urgency when no urgency filter, flat list when filtered */}
      {!loading && !error && (
        <>
          {urgencyFilter === "ALL" ? (
            <>
              {flash.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-red-500 mb-3">Flash Shorts <span className="text-sm font-normal text-slate-400">({flash.length})</span></h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{flash.map(c => <CandidateCard key={c.ticker} c={c} />)}</div>
                </div>
              )}
              {shorts.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-orange-500 mb-3">Short Candidates <span className="text-sm font-normal text-slate-400">({shorts.length})</span></h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shorts.map(c => <CandidateCard key={c.ticker} c={c} />)}</div>
                </div>
              )}
              {watch.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-yellow-500 mb-3">Watch List <span className="text-sm font-normal text-slate-400">({watch.length})</span></h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{watch.map(c => <CandidateCard key={c.ticker} c={c} />)}</div>
                </div>
              )}
            </>
          ) : (
            sorted.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sorted.map(c => <CandidateCard key={c.ticker} c={c} />)}
              </div>
            )
          )}

          {sorted.length === 0 && candidates.length > 0 && (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              No stocks match the current filters. Try adjusting price range or category.
            </div>
          )}
          {candidates.length === 0 && (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              No short-selling opportunities found. The market may be in an uptrend.
            </div>
          )}
        </>
      )}
    </div>
  );
}
