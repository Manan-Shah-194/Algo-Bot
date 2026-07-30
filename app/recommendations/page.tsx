"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { formatINR, signPrefix, CALL_COLORS } from "@/lib/format";

interface RecEntry {
  ticker: string;
  name: string;
  ltp: number;
  change_pct: number;
  call: string;
  combined_score: number;
  confidence: number;
  reasoning: string;
  strengths: string[];
  concerns: string[];
}

type FilterCall = "all" | "Buy" | "Hold" | "Sell";
type SortKey = "score" | "confidence" | "ticker" | "change";

function scoreColor(score: number): string {
  if (score >= 65) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 50) return "text-amber-600 dark:text-amber-400";
  if (score >= 35) return "text-orange-500 dark:text-orange-400";
  return "text-red-500 dark:text-red-400";
}

function ScoreBar({ score }: { score: number }) {
  const color = score >= 65 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : score >= 35 ? "bg-orange-500" : "bg-red-500";
  return (
    <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-1.5">
      <div className={`${color} h-1.5 rounded-full`} style={{ width: `${score}%` }} />
    </div>
  );
}

const UNIVERSE_OPTIONS = [
  { value: "watchlist", label: "Watchlist" },
  { value: "holdings", label: "Holdings" },
  { value: "nifty50", label: "Nifty 50" },
  { value: "nifty_next50", label: "Nifty Next 50" },
  { value: "midcap", label: "Midcap Select" },
  { value: "nse_liquid", label: "NSE Liquid 50" },
];

export default function RecommendationsPage() {
  const [recs, setRecs] = useState<RecEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [universe, setUniverse] = useState("nifty50");
  const [filter, setFilter] = useState<FilterCall>("all");
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [expanded, setExpanded] = useState<string | null>(null);

  // Ownership context
  const [holdingTickers, setHoldingTickers] = useState<Set<string>>(new Set());
  const [watchlistTickers, setWatchlistTickers] = useState<Set<string>>(new Set());
  const [addingToWatchlist, setAddingToWatchlist] = useState<Set<string>>(new Set());
  const [addedToWatchlist, setAddedToWatchlist] = useState<Set<string>>(new Set());

  useEffect(() => {
    Promise.all([
      fetch("/api/holdings").then(r => r.ok ? r.json() : []).catch(() => []),
      fetch("/api/markets/watchlist").then(r => r.ok ? r.json() : []).catch(() => []),
    ]).then(([holdings, watchlist]) => {
      setHoldingTickers(new Set((holdings || []).map((h: any) => h.ticker)));
      const wl = (watchlist || []).map((w: any) => w.symbol);
      setWatchlistTickers(new Set(wl));
    });
  }, []);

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
        setWatchlistTickers(prev => new Set(prev).add(symbol));
      }
    } finally {
      setAddingToWatchlist(prev => { const n = new Set(prev); n.delete(symbol); return n; });
    }
  };

  const runScan = useCallback(async () => {
    setLoading(true);
    setError(null);
    setProgress("Sending request…");
    try {
      const res = await fetch(`/api/recommend?universe=${universe}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to load recommendations");
      }
      setProgress("Processing results…");
      const data = await res.json();
      const arr = Array.isArray(data) ? data : (data.results || []);
      const results: RecEntry[] = arr.filter((r: any) => !r.error).map((r: any) => ({
        ticker: r.ticker,
        name: r.name || r.ticker,
        ltp: r.ltp ?? 0,
        change_pct: r.change_pct ?? 0,
        call: r.call || "Hold",
        combined_score: r.combined_score ?? 50,
        confidence: r.confidence ?? 0,
        reasoning: r.reasoning || "",
        strengths: r.factors
          ? Object.values(r.factors as Record<string, any>).flatMap((f: any) => f.strengths || []).slice(0, 4)
          : [],
        concerns: r.factors
          ? Object.values(r.factors as Record<string, any>).flatMap((f: any) => f.weaknesses || []).slice(0, 4)
          : [],
      }));
      setRecs(results);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
      setProgress("");
    }
  }, [universe]);

  const filtered = recs.filter(r => filter === "all" || r.call === filter);
  const sorted = [...filtered].sort((a, b) => {
    switch (sortKey) {
      case "score": return b.combined_score - a.combined_score;
      case "confidence": return b.confidence - a.confidence;
      case "change": return b.change_pct - a.change_pct;
      case "ticker": return a.ticker.localeCompare(b.ticker);
      default: return 0;
    }
  });

  const buys = recs.filter(r => r.call === "Buy").length;
  const holds = recs.filter(r => r.call === "Hold").length;
  const sells = recs.filter(r => r.call === "Sell").length;

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 font-sans">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-slate-100 mb-2">Recommendations</h1>
      <p className="text-sm text-slate-400 dark:text-slate-500 mb-6">
        Scan any market segment for Buy/Hold/Sell signals. Scored 0–100 — higher is more bullish.
      </p>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <select value={universe} onChange={e => setUniverse(e.target.value)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm text-navy-950 dark:text-slate-100">
          {UNIVERSE_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <select value={filter} onChange={e => setFilter(e.target.value as FilterCall)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm text-navy-950 dark:text-slate-100">
          <option value="all">All Signals</option>
          <option value="Buy">Buy Only</option>
          <option value="Hold">Hold Only</option>
          <option value="Sell">Sell Only</option>
        </select>

        <select value={sortKey} onChange={e => setSortKey(e.target.value as SortKey)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm text-navy-950 dark:text-slate-100">
          <option value="score">Sort: Score (Best First)</option>
          <option value="confidence">Sort: Confidence</option>
          <option value="change">Sort: Day Change</option>
          <option value="ticker">Sort: Ticker</option>
        </select>

        <button onClick={runScan} disabled={loading}
          className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium disabled:opacity-50 transition-colors">
          {loading ? "Scanning…" : "Run Scan"}
        </button>
      </div>

      {/* Summary strip */}
      {recs.length > 0 && (
        <div className="flex flex-wrap items-center gap-4 mb-6 p-3 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card text-sm">
          <span className="text-slate-400">{recs.length} stocks scanned</span>
          <button onClick={() => setFilter("Buy")} className={`font-semibold ${filter === "Buy" ? "underline" : ""} text-emerald-600 dark:text-emerald-400`}>{buys} Buy</button>
          <button onClick={() => setFilter("Hold")} className={`font-semibold ${filter === "Hold" ? "underline" : ""} text-amber-600 dark:text-amber-400`}>{holds} Hold</button>
          <button onClick={() => setFilter("Sell")} className={`font-semibold ${filter === "Sell" ? "underline" : ""} text-red-500 dark:text-red-400`}>{sells} Sell</button>
          {filter !== "all" && (
            <button onClick={() => setFilter("all")} className="text-xs text-slate-400 hover:text-slate-200 ml-2">Show all</button>
          )}
        </div>
      )}

      {loading && (
        <div className="text-center py-16">
          <div className="animate-spin w-8 h-8 border-2 border-navy-600 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-slate-400">{progress || `Analysing ${UNIVERSE_OPTIONS.find(o => o.value === universe)?.label} stocks…`}</p>
          <p className="text-xs text-slate-500 mt-2">This may take 1–3 minutes for larger indices.</p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Results */}
      {!loading && sorted.length > 0 && (
        <div className="space-y-3">
          {sorted.map((r, idx) => (
            <div key={r.ticker} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card overflow-hidden">
              <button
                onClick={() => setExpanded(expanded === r.ticker ? null : r.ticker)}
                className="w-full text-left p-4 flex items-center gap-3 flex-wrap"
              >
                {/* Rank */}
                <span className="text-xs text-slate-400 dark:text-slate-500 w-5 text-right shrink-0">
                  {idx + 1}.
                </span>

                <Link href={`/stock/${r.ticker}`} onClick={e => e.stopPropagation()}
                  className="font-bold text-navy-950 dark:text-slate-100 hover:text-navy-600 dark:hover:text-gold-400 min-w-[80px]">
                  {r.ticker}
                </Link>

                <span className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${CALL_COLORS[r.call]?.bg || ""} ${CALL_COLORS[r.call]?.text || ""} ${CALL_COLORS[r.call]?.border || ""}`}>
                  {r.call === "Hold" && !holdingTickers.has(r.ticker) ? "Neutral" : r.call}
                </span>

                {holdingTickers.has(r.ticker) && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold">
                    In Portfolio
                  </span>
                )}
                {!holdingTickers.has(r.ticker) && watchlistTickers.has(r.ticker) && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-[10px] font-semibold">
                    In Watchlist
                  </span>
                )}

                {/* Score bar inline */}
                <div className="flex items-center gap-2 min-w-[120px]">
                  <span className={`text-sm font-bold ${scoreColor(r.combined_score)}`}>
                    {r.combined_score}
                  </span>
                  <div className="w-16">
                    <ScoreBar score={r.combined_score} />
                  </div>
                </div>

                <span className="text-xs text-slate-400">{r.confidence}% conf</span>

                <div className="ml-auto flex items-center gap-3">
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {r.ltp > 0 ? formatINR(r.ltp, 2) : "—"}
                  </span>
                  {r.change_pct !== 0 && (
                    <span className={`text-xs font-semibold ${r.change_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                      {signPrefix(r.change_pct)}{r.change_pct.toFixed(2)}%
                    </span>
                  )}
                </div>

                <svg className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${expanded === r.ticker ? "rotate-180" : ""}`}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {expanded === r.ticker && (
                <div className="border-t border-slate-200 dark:border-navy-700 p-4 space-y-3">
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{r.reasoning}</p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {r.strengths.length > 0 && (
                      <div className="bg-emerald-50 dark:bg-emerald-900/10 rounded-lg p-3">
                        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">Strengths</div>
                        {r.strengths.map((s, i) => <div key={i} className="text-xs text-emerald-700 dark:text-emerald-300">+ {s}</div>)}
                      </div>
                    )}
                    {r.concerns.length > 0 && (
                      <div className="bg-red-50 dark:bg-red-900/10 rounded-lg p-3">
                        <div className="text-xs font-semibold text-red-600 dark:text-red-400 mb-1">Concerns</div>
                        {r.concerns.map((c, i) => <div key={i} className="text-xs text-red-700 dark:text-red-300">- {c}</div>)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 pt-1 flex-wrap">
                    <Link href={`/stock/${r.ticker}`} className="text-xs text-navy-600 dark:text-gold-400 hover:underline">
                      View full analysis →
                    </Link>

                    {!watchlistTickers.has(r.ticker) && !holdingTickers.has(r.ticker) && (
                      <button
                        onClick={(e) => { e.stopPropagation(); addToWatchlist(r.ticker); }}
                        disabled={addingToWatchlist.has(r.ticker) || addedToWatchlist.has(r.ticker)}
                        className="text-xs px-3 py-1 rounded-lg border border-navy-300 dark:border-navy-600 text-navy-700 dark:text-slate-300 hover:bg-navy-50 dark:hover:bg-navy-800 disabled:opacity-50 transition-colors"
                      >
                        {addedToWatchlist.has(r.ticker) ? "Added" : addingToWatchlist.has(r.ticker) ? "Adding…" : "+ Watchlist"}
                      </button>
                    )}

                    {r.call === "Buy" && !holdingTickers.has(r.ticker) && (
                      <span className="text-[11px] text-emerald-600 dark:text-emerald-400 italic">Consider adding to portfolio</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && !error && recs.length === 0 && (
        <div className="text-center py-16">
          <p className="text-lg text-slate-400 dark:text-slate-500 mb-2">Select a market segment and click "Run Scan".</p>
          <p className="text-sm text-slate-400 dark:text-slate-500">
            The system analyses technical, fundamental, valuation, sentiment, and risk factors to produce a score and Buy/Hold/Sell signal for each stock.
          </p>
        </div>
      )}

      {!loading && filter !== "all" && sorted.length === 0 && recs.length > 0 && (
        <div className="text-center py-12 text-slate-400">
          No {filter} signals found. <button onClick={() => setFilter("all")} className="text-navy-600 dark:text-gold-400 hover:underline">Show all</button>
        </div>
      )}
    </main>
  );
}
