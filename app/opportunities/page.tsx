"use client";

import { useState } from "react";
import Link from "next/link";
import type { OpportunityResult, OpportunityClassification, EntryReadiness, OpportunityCategoryResult } from "@/lib/opportunity-types";
import { CATEGORY_LABELS } from "@/lib/opportunity-types";

interface ScanMeta {
  scanned: number;
  successful: number;
  failed_tickers: string[];
  market_regime: { regime: string; confidence: number; evidence: string[] };
  generated_at: string;
}

type SortKey = "score" | "medium" | "rs" | "ticker";

const CLASS_COLORS: Record<OpportunityClassification, string> = {
  STRONG_BUY_CANDIDATE: "bg-emerald-600 text-white",
  BUY_CANDIDATE: "bg-emerald-500/80 text-white",
  WATCH_FOR_ENTRY: "bg-amber-500/80 text-white",
  NEUTRAL: "bg-slate-500/80 text-white",
  AVOID: "bg-red-500/80 text-white",
};

const CLASS_LABELS: Record<OpportunityClassification, string> = {
  STRONG_BUY_CANDIDATE: "Strong Buy",
  BUY_CANDIDATE: "Buy Candidate",
  WATCH_FOR_ENTRY: "Watch",
  NEUTRAL: "Neutral",
  AVOID: "Avoid",
};

const ENTRY_COLORS: Record<EntryReadiness, string> = {
  READY: "text-emerald-400",
  WAIT_FOR_CONFIRMATION: "text-amber-400",
  WAIT_FOR_PULLBACK: "text-blue-400",
  NOT_READY: "text-red-400",
};

const ENTRY_LABELS: Record<EntryReadiness, string> = {
  READY: "Ready",
  WAIT_FOR_CONFIRMATION: "Wait for Confirmation",
  WAIT_FOR_PULLBACK: "Wait for Pullback",
  NOT_READY: "Not Ready",
};

function scoreColor(score: number): string {
  if (score >= 65) return "text-emerald-400";
  if (score >= 50) return "text-amber-400";
  if (score >= 35) return "text-orange-400";
  return "text-red-400";
}

function ScoreBar({ score }: { score: number }) {
  const color = score >= 65 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : score >= 35 ? "bg-orange-500" : "bg-red-500";
  return (
    <div className="w-full bg-slate-700 rounded-full h-1.5 mt-1">
      <div className={`${color} h-1.5 rounded-full`} style={{ width: `${score}%` }} />
    </div>
  );
}

export default function OpportunitiesPage() {
  const [opportunities, setOpportunities] = useState<OpportunityResult[]>([]);
  const [meta, setMeta] = useState<ScanMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [universe, setUniverse] = useState<string>("watchlist");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [expanded, setExpanded] = useState<string | null>(null);

  async function runScan() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ universe });
      if (classFilter !== "all") params.set("classification", classFilter);
      const res = await fetch(`/api/opportunities?${params}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Scan failed (${res.status})`);
      }
      const data = await res.json();
      setOpportunities(data.opportunities);
      setMeta(data.meta);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  const sorted = [...opportunities].sort((a, b) => {
    switch (sortKey) {
      case "score": return b.opportunity_score - a.opportunity_score;
      case "medium": return b.medium_score - a.medium_score;
      case "rs": return b.rs_classification.localeCompare(a.rs_classification);
      case "ticker": return a.ticker.localeCompare(b.ticker);
      default: return 0;
    }
  });

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Opportunities Scanner</h1>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <select
          value={universe}
          onChange={e => setUniverse(e.target.value)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm"
        >
          <option value="watchlist">Watchlist</option>
          <option value="holdings">Holdings</option>
          <option value="nifty50">Nifty 50</option>
          <option value="nifty_next50">Nifty Next 50</option>
          <option value="midcap">Midcap Select</option>
          <option value="nse_liquid">NSE Liquid 50</option>
          <option value="all">All Sources</option>
        </select>

        <select
          value={classFilter}
          onChange={e => setClassFilter(e.target.value)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Classifications</option>
          <option value="STRONG_BUY_CANDIDATE">Strong Buy</option>
          <option value="BUY_CANDIDATE">Buy Candidate</option>
          <option value="WATCH_FOR_ENTRY">Watch for Entry</option>
          <option value="NEUTRAL">Neutral</option>
          <option value="AVOID">Avoid</option>
        </select>

        <select
          value={sortKey}
          onChange={e => setSortKey(e.target.value as SortKey)}
          className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm"
        >
          <option value="score">Sort: Score</option>
          <option value="medium">Sort: Medium Score</option>
          <option value="ticker">Sort: Ticker</option>
        </select>

        <button
          onClick={runScan}
          disabled={loading}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50 transition-colors"
        >
          {loading ? "Scanning…" : "Scan"}
        </button>
      </div>

      {/* Market Regime */}
      {meta && (
        <div className="mb-6 p-4 rounded-xl bg-navy-800/50 border border-navy-700">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span className="text-slate-400">Market Regime:</span>
            <span className="font-semibold text-white">
              {meta.market_regime.regime.replace(/_/g, " ")}
            </span>
            <span className="text-slate-500">
              ({meta.market_regime.confidence}% conf)
            </span>
            <span className="text-slate-500 ml-auto">
              {meta.successful}/{meta.scanned} scanned
              {meta.failed_tickers.length > 0 && (
                <span className="text-red-400 ml-2">
                  ({meta.failed_tickers.length} failed)
                </span>
              )}
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Scanning {universe === "all" ? "all sources" : universe}… This may take a minute.
        </div>
      )}

      {/* Results */}
      {!loading && sorted.length > 0 && (
        <div className="space-y-3">
          {sorted.map(o => (
            <div
              key={o.ticker}
              className="rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 overflow-hidden"
            >
              {/* Summary row */}
              <button
                onClick={() => setExpanded(expanded === o.ticker ? null : o.ticker)}
                className="w-full text-left p-4 flex flex-wrap items-center gap-3"
              >
                <Link
                  href={`/stock/${o.ticker}`}
                  onClick={e => e.stopPropagation()}
                  className="font-bold text-lg text-navy-950 dark:text-white hover:text-gold-500 transition-colors min-w-[80px]"
                >
                  {o.ticker}
                </Link>

                <span className={`text-xs font-semibold px-2 py-0.5 rounded ${CLASS_COLORS[o.classification]}`}>
                  {CLASS_LABELS[o.classification]}
                </span>

                <span className={`text-lg font-bold ${scoreColor(o.opportunity_score)}`}>
                  {o.opportunity_score}
                </span>

                <div className="flex gap-4 text-xs text-slate-400 ml-auto">
                  <span title="Short-term (1-4 weeks)">Short:{o.short_score}</span>
                  <span title="Medium-term (1-6 months)">Med:{o.medium_score}</span>
                  <span title="Long-term (6-24 months)">Long:{o.long_score}</span>
                </div>

                {o.entry_readiness ? (
                  <span
                    className={`text-xs font-medium ${
                      o.entry_readiness.entry_bias === "STRONG_ENTRY" || o.entry_readiness.entry_bias === "FAVORABLE"
                        ? "text-emerald-400"
                        : o.entry_readiness.entry_bias === "NEUTRAL"
                        ? "text-amber-400"
                        : "text-red-400"
                    }`}
                    title={o.entry_readiness.explanation}
                  >
                    Entry: {o.entry_readiness.entry_score}
                  </span>
                ) : (
                  <span className={`text-xs font-medium ${ENTRY_COLORS[o.entry.readiness]}`}>
                    {ENTRY_LABELS[o.entry.readiness]}
                  </span>
                )}

                <span className="text-xs text-slate-500">
                  RS: {o.rs_classification.replace(/_/g, " ")}
                </span>

                {o.data_quality < 60 && (
                  <span className="text-xs text-amber-400" title="Low data quality">⚠ DQ:{o.data_quality}%</span>
                )}

                <svg
                  className={`w-4 h-4 text-slate-400 transition-transform ${expanded === o.ticker ? "rotate-180" : ""}`}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {/* Expanded detail */}
              {expanded === o.ticker && (
                <div className="border-t border-slate-200 dark:border-navy-700 p-4 space-y-4">
                  {/* Score bars */}
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <span className="text-slate-400">Short</span>
                      <span className={`ml-2 font-bold ${scoreColor(o.short_score)}`}>{o.short_score}</span>
                      <ScoreBar score={o.short_score} />
                    </div>
                    <div>
                      <span className="text-slate-400">Medium</span>
                      <span className={`ml-2 font-bold ${scoreColor(o.medium_score)}`}>{o.medium_score}</span>
                      <ScoreBar score={o.medium_score} />
                    </div>
                    <div>
                      <span className="text-slate-400">Long</span>
                      <span className={`ml-2 font-bold ${scoreColor(o.long_score)}`}>{o.long_score}</span>
                      <ScoreBar score={o.long_score} />
                    </div>
                  </div>

                  {/* Setup tags */}
                  {o.setup_tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {o.setup_tags.map(tag => (
                        <span key={tag} className="text-xs px-2 py-0.5 rounded-full bg-navy-700 text-slate-300">
                          {tag.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Categories */}
                  {o.categories && o.categories.length > 0 && (
                    <div>
                      <h4 className="text-slate-400 font-semibold text-xs uppercase mb-2">Categories</h4>
                      <div className="flex flex-wrap gap-2">
                        {o.categories.map(cat => (
                          <span
                            key={cat.type}
                            className="text-xs px-2.5 py-1 rounded-lg bg-gold-500/15 text-gold-400 border border-gold-500/30"
                            title={`${cat.confidence}% confidence — ${cat.reasons.join("; ")}`}
                          >
                            {CATEGORY_LABELS[cat.type]} ({cat.confidence}%)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Strengths / Concerns / Wait for */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <h4 className="text-emerald-400 font-semibold text-xs uppercase mb-1">Strengths</h4>
                      <ul className="space-y-0.5 text-slate-300">
                        {(o.strengths ?? o.reasons).map((r, i) => <li key={i} className="text-xs">+ {r}</li>)}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-red-400 font-semibold text-xs uppercase mb-1">Concerns</h4>
                      <ul className="space-y-0.5 text-slate-300">
                        {o.concerns.map((r, i) => <li key={i} className="text-xs">- {r}</li>)}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-blue-400 font-semibold text-xs uppercase mb-1">Entry Timing</h4>
                      {o.entry_readiness ? (
                        <>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs font-bold ${scoreColor(o.entry_readiness.entry_score)}`}>
                              {o.entry_readiness.entry_score}
                            </span>
                            <span className={`text-xs font-medium ${
                              o.entry_readiness.entry_bias === "STRONG_ENTRY" || o.entry_readiness.entry_bias === "FAVORABLE"
                                ? "text-emerald-400"
                                : o.entry_readiness.entry_bias === "NEUTRAL"
                                ? "text-amber-400"
                                : "text-red-400"
                            }`}>
                              {o.entry_readiness.entry_bias.replace(/_/g, " ")}
                            </span>
                            <span className="text-xs text-slate-500">({o.entry_readiness.confidence}% conf)</span>
                          </div>
                          <ScoreBar score={o.entry_readiness.entry_score} />
                          <p className="text-xs text-slate-400 mt-1">{o.entry_readiness.explanation}</p>
                        </>
                      ) : (
                        <>
                          <p className={`text-xs font-medium mb-1 ${ENTRY_COLORS[o.entry.readiness]}`}>
                            {ENTRY_LABELS[o.entry.readiness]}
                          </p>
                          <p className="text-xs text-slate-400">{o.entry.guidance}</p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && !error && opportunities.length === 0 && meta === null && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">Select a universe and click Scan to find opportunities.</p>
          <p className="text-sm">The scanner evaluates stocks using technical, fundamental, and relative strength signals.</p>
        </div>
      )}

      {!loading && meta && sorted.length === 0 && (
        <div className="text-center py-12 text-slate-400">
          No opportunities match the current filters.
        </div>
      )}
    </main>
  );
}
