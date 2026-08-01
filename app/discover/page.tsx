"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { formatINR, signPrefix, CALL_COLORS } from "@/lib/format";
import type { DiscoveryResult } from "@/lib/discovery";

type SortKey = "unified" | "rec" | "opp" | "entry" | "rr";

const UNIVERSE_OPTIONS = [
  { value: "nifty50", label: "Nifty 50" },
  { value: "nifty_next50", label: "Nifty Next 50" },
  { value: "midcap", label: "Midcap Select" },
  { value: "watchlist", label: "Watchlist" },
  { value: "holdings", label: "Holdings" },
  { value: "all", label: "All" },
];

const OPP_TYPE_LABELS: Record<string, string> = {
  STRONG_BUY_CANDIDATE: "Strong Buy",
  BUY_CANDIDATE: "Buy Candidate",
  WATCH_FOR_ENTRY: "Watch",
  NEUTRAL: "Neutral",
  AVOID: "Avoid",
};

const OPP_TYPE_COLORS: Record<string, string> = {
  STRONG_BUY_CANDIDATE: "bg-emerald-600 text-white",
  BUY_CANDIDATE: "bg-emerald-500/80 text-white",
  WATCH_FOR_ENTRY: "bg-amber-500/80 text-white",
  NEUTRAL: "bg-slate-500/80 text-white",
  AVOID: "bg-red-500/80 text-white",
};

const ENTRY_LABELS: Record<string, string> = {
  STRONG_ENTRY: "Buy Now",
  FAVORABLE: "Scale In",
  NEUTRAL: "Neutral",
  UNFAVORABLE: "Wait",
  AVOID_ENTRY: "Avoid",
};

const ENTRY_COLORS: Record<string, string> = {
  STRONG_ENTRY: "text-emerald-400",
  FAVORABLE: "text-emerald-300",
  NEUTRAL: "text-amber-400",
  UNFAVORABLE: "text-orange-400",
  AVOID_ENTRY: "text-red-400",
};

function scoreColor(score: number): string {
  if (score >= 65) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 50) return "text-amber-600 dark:text-amber-400";
  if (score >= 35) return "text-orange-500 dark:text-orange-400";
  return "text-red-500 dark:text-red-400";
}

function ScoreBar({ score, label }: { score: number; label?: string }) {
  const color =
    score >= 65
      ? "bg-emerald-500"
      : score >= 50
      ? "bg-amber-500"
      : score >= 35
      ? "bg-orange-500"
      : "bg-red-500";
  return (
    <div className="flex items-center gap-1.5">
      {label && <span className="text-[10px] text-slate-400 w-8 shrink-0">{label}</span>}
      <div className="flex-1 bg-slate-200 dark:bg-navy-700 rounded-full h-1.5">
        <div className={`${color} h-1.5 rounded-full`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-[10px] text-slate-400 w-6 text-right">{score}</span>
    </div>
  );
}

function MiniFactorBars({ factors }: { factors: DiscoveryResult["factors"] }) {
  return (
    <div className="space-y-0.5">
      <ScoreBar score={factors.technical} label="Tech" />
      <ScoreBar score={factors.fundamental} label="Fund" />
      <ScoreBar score={factors.valuation} label="Val" />
      <ScoreBar score={factors.sentiment} label="Sent" />
      <ScoreBar score={factors.risk} label="Risk" />
    </div>
  );
}

export default function DiscoverPage() {
  const [results, setResults] = useState<DiscoveryResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [universe, setUniverse] = useState("nifty50");
  const [scoreMin, setScoreMin] = useState("");
  const [scoreMax, setScoreMax] = useState("");
  const [callFilter, setCallFilter] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<SortKey>("unified");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [addingToWatchlist, setAddingToWatchlist] = useState<Set<string>>(new Set());
  const [addedToWatchlist, setAddedToWatchlist] = useState<Set<string>>(new Set());

  const toggleCall = (c: string) => {
    setCallFilter(prev => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  };

  const addToWatchlist = async (symbol: string) => {
    setAddingToWatchlist(prev => new Set(prev).add(symbol));
    try {
      const res = await fetch("/api/markets/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, kind: "stock" }),
      });
      if (res.ok) {
        setAddedToWatchlist(prev => new Set(prev).add(symbol));
      }
    } finally {
      setAddingToWatchlist(prev => {
        const n = new Set(prev);
        n.delete(symbol);
        return n;
      });
    }
  };

  const runScan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ universe });
      if (scoreMin) params.set("score_min", scoreMin);
      if (scoreMax) params.set("score_max", scoreMax);
      if (callFilter.size > 0) params.set("call", [...callFilter].join(","));

      const res = await fetch(`/api/discover?${params}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Scan failed (${res.status})`);
      }
      const data = await res.json();
      setResults(data.results || []);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }, [universe, scoreMin, scoreMax, callFilter]);

  const sorted = [...results].sort((a, b) => {
    switch (sortKey) {
      case "unified": return b.unified_score - a.unified_score;
      case "rec": return b.recommendation_score - a.recommendation_score;
      case "opp": return b.opportunity_score - a.opportunity_score;
      case "entry": return b.entry_readiness_score - a.entry_readiness_score;
      case "rr": return (b.risk_reward ?? 0) - (a.risk_reward ?? 0);
      default: return 0;
    }
  });

  const buys = results.filter(r => r.call === "Buy").length;
  const holds = results.filter(r => r.call === "Hold").length;
  const sells = results.filter(r => r.call === "Sell").length;

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-sans">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-slate-100 mb-1">
        Stock Discovery Engine
      </h1>
      <p className="text-sm text-slate-400 dark:text-slate-500 mb-6">
        Unified scoring across recommendations, opportunity analysis, and entry timing.
      </p>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <select
          value={universe}
          onChange={e => setUniverse(e.target.value)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm text-navy-950 dark:text-slate-100"
        >
          {UNIVERSE_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <select
          value={sortKey}
          onChange={e => setSortKey(e.target.value as SortKey)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm text-navy-950 dark:text-slate-100"
        >
          <option value="unified">Sort: Unified Score</option>
          <option value="rec">Sort: Rec Score</option>
          <option value="opp">Sort: Opportunity Score</option>
          <option value="entry">Sort: Entry Readiness</option>
          <option value="rr">Sort: Risk/Reward</option>
        </select>

        <button
          onClick={() => setFiltersOpen(o => !o)}
          className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-navy-700 dark:hover:text-slate-200 border border-slate-300 dark:border-navy-600 rounded-lg transition-colors"
        >
          {filtersOpen ? "Hide Filters" : "More Filters"}
        </button>

        <button
          onClick={runScan}
          disabled={loading}
          className="px-5 py-2 bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold rounded-lg text-sm disabled:opacity-50 transition-colors"
        >
          {loading ? "Scanning..." : "Discover"}
        </button>
      </div>

      {/* Collapsible filter bar */}
      {filtersOpen && (
        <div className="mb-6 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Score min:</span>
              <input
                type="number"
                value={scoreMin}
                onChange={e => setScoreMin(e.target.value)}
                placeholder="0"
                className="w-16 bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded px-2 py-1 text-sm text-navy-950 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Score max:</span>
              <input
                type="number"
                value={scoreMax}
                onChange={e => setScoreMax(e.target.value)}
                placeholder="100"
                className="w-16 bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded px-2 py-1 text-sm text-navy-950 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Call:</span>
              {["Buy", "Hold", "Sell"].map(c => (
                <button
                  key={c}
                  onClick={() => toggleCall(c)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                    callFilter.has(c)
                      ? c === "Buy"
                        ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700"
                        : c === "Sell"
                        ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 border-red-300 dark:border-red-700"
                        : "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700"
                      : "bg-white dark:bg-navy-800 text-slate-500 border-slate-300 dark:border-navy-600"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Summary strip */}
      {results.length > 0 && !loading && (
        <div className="flex flex-wrap items-center gap-4 mb-6 p-3 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card text-sm">
          <span className="text-slate-400">{results.length} stocks discovered</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">{buys} Buy</span>
          <span className="font-semibold text-amber-600 dark:text-amber-400">{holds} Hold</span>
          <span className="font-semibold text-red-500 dark:text-red-400">{sells} Sell</span>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="text-center py-16">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-slate-400">
            Analysing {UNIVERSE_OPTIONS.find(o => o.value === universe)?.label} stocks...
          </p>
          <p className="text-xs text-slate-500 mt-2">
            This may take 1-3 minutes for larger indices.
          </p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Results grid */}
      {!loading && sorted.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sorted.map(r => (
            <div
              key={r.ticker}
              className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4 flex flex-col gap-3"
            >
              {/* Header: ticker, LTP, change */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/stock/${r.ticker}`}
                    className="font-bold text-lg text-navy-950 dark:text-slate-100 hover:text-gold-500 dark:hover:text-gold-400 transition-colors"
                  >
                    {r.ticker}
                  </Link>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-xs font-bold ${
                      CALL_COLORS[r.call]?.bg || ""
                    } ${CALL_COLORS[r.call]?.text || ""} ${
                      CALL_COLORS[r.call]?.border || ""
                    }`}
                  >
                    {r.call}
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    {r.ltp > 0 ? formatINR(r.ltp, 2) : "--"}
                  </div>
                  {r.change_pct !== 0 && (
                    <span
                      className={`text-xs font-semibold ${
                        r.change_pct >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-500 dark:text-red-400"
                      }`}
                    >
                      {signPrefix(r.change_pct)}
                      {r.change_pct.toFixed(2)}%
                    </span>
                  )}
                </div>
              </div>

              {/* Confidence */}
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{r.confidence}% confidence</span>
              </div>

              {/* Unified score bar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-400">Unified Score</span>
                  <span className={`text-sm font-bold ${scoreColor(r.unified_score)}`}>
                    {r.unified_score}
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${
                      r.unified_score >= 65
                        ? "bg-emerald-500"
                        : r.unified_score >= 50
                        ? "bg-amber-500"
                        : r.unified_score >= 35
                        ? "bg-orange-500"
                        : "bg-red-500"
                    }`}
                    style={{ width: `${r.unified_score}%` }}
                  />
                </div>
              </div>

              {/* Badges row */}
              <div className="flex flex-wrap gap-1.5">
                {r.opportunity_type && (
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                      OPP_TYPE_COLORS[r.opportunity_type] || "bg-slate-500 text-white"
                    }`}
                  >
                    {OPP_TYPE_LABELS[r.opportunity_type] || r.opportunity_type.replace(/_/g, " ")}
                  </span>
                )}
                {r.entry_readiness && (
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded border border-slate-200 dark:border-navy-600 ${
                      ENTRY_COLORS[r.entry_readiness] || "text-slate-400"
                    }`}
                  >
                    {ENTRY_LABELS[r.entry_readiness] || r.entry_readiness.replace(/_/g, " ")}
                  </span>
                )}
              </div>

              {/* 5-factor mini bars */}
              <MiniFactorBars factors={r.factors} />

              {/* R:R */}
              {r.risk_reward != null && (
                <div className="text-xs text-slate-400">
                  R:R{" "}
                  <span
                    className={`font-semibold ${
                      r.risk_reward >= 2
                        ? "text-emerald-400"
                        : r.risk_reward >= 1
                        ? "text-amber-400"
                        : "text-red-400"
                    }`}
                  >
                    {r.risk_reward.toFixed(1)}
                  </span>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-3 mt-auto pt-2 border-t border-slate-100 dark:border-navy-700">
                <Link
                  href={`/stock/${r.ticker}`}
                  className="text-xs text-navy-600 dark:text-gold-400 hover:underline"
                >
                  View Details
                </Link>
                <button
                  onClick={() => addToWatchlist(r.ticker)}
                  disabled={
                    addingToWatchlist.has(r.ticker) || addedToWatchlist.has(r.ticker)
                  }
                  className="text-xs px-3 py-1 rounded-lg border border-navy-300 dark:border-navy-600 text-navy-700 dark:text-slate-300 hover:bg-navy-50 dark:hover:bg-navy-800 disabled:opacity-50 transition-colors ml-auto"
                >
                  {addedToWatchlist.has(r.ticker)
                    ? "Added"
                    : addingToWatchlist.has(r.ticker)
                    ? "Adding..."
                    : "+ Watchlist"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && results.length === 0 && (
        <div className="text-center py-16">
          <p className="text-lg text-slate-400 dark:text-slate-500 mb-2">
            Select a market segment and click "Discover".
          </p>
          <p className="text-sm text-slate-400 dark:text-slate-500">
            The engine combines recommendation scoring, opportunity analysis, and entry
            timing into a unified discovery score for each stock.
          </p>
        </div>
      )}
    </main>
  );
}
