"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { ExitReviewResult, ExitClassification, TrendClassification } from "@/lib/exit-review";

interface ReviewMeta {
  scanned: number;
  successful: number;
  failed_tickers: string[];
  market_regime: { regime: string; confidence: number; evidence: string[] };
  generated_at: string;
}

const CLASS_COLORS: Record<ExitClassification, string> = {
  EXIT_REVIEW: "bg-red-600 text-white",
  REDUCE_REVIEW: "bg-orange-500 text-white",
  WATCH_CLOSELY: "bg-amber-500 text-white",
  HOLD: "bg-emerald-600 text-white",
};

const CLASS_LABELS: Record<ExitClassification, string> = {
  EXIT_REVIEW: "Exit Review",
  REDUCE_REVIEW: "Reduce Review",
  WATCH_CLOSELY: "Watch Closely",
  HOLD: "Hold",
};

const TREND_LABELS: Record<TrendClassification, string> = {
  IMPROVING: "↑ Improving",
  STABLE: "→ Stable",
  DETERIORATING: "↓ Deteriorating",
  SHARPLY_DETERIORATING: "↓↓ Sharp Decline",
  INSUFFICIENT_HISTORY: "— No History",
};

const TREND_COLORS: Record<TrendClassification, string> = {
  IMPROVING: "text-emerald-400",
  STABLE: "text-slate-300",
  DETERIORATING: "text-orange-400",
  SHARPLY_DETERIORATING: "text-red-400",
  INSUFFICIENT_HISTORY: "text-slate-500",
};

function scoreColor(score: number): string {
  if (score >= 65) return "text-emerald-400";
  if (score >= 50) return "text-amber-400";
  if (score >= 35) return "text-orange-400";
  return "text-red-400";
}

type GroupKey = ExitClassification;
const GROUP_ORDER: GroupKey[] = ["EXIT_REVIEW", "REDUCE_REVIEW", "WATCH_CLOSELY", "HOLD"];
const GROUP_DESCRIPTIONS: Record<GroupKey, string> = {
  EXIT_REVIEW: "Multiple deterioration signals suggest reviewing this position for exit.",
  REDUCE_REVIEW: "Several concerns warrant considering reducing exposure.",
  WATCH_CLOSELY: "Minor concerns flagged — monitor closely.",
  HOLD: "Position looks healthy. No action needed.",
};

interface RecHistoryEntry {
  id: number;
  ticker: string;
  call: string;
  combined_score: number;
  confidence: number | null;
  created_at: string;
}

export default function PortfolioReviewPage() {
  const [reviews, setReviews] = useState<ExitReviewResult[]>([]);
  const [meta, setMeta] = useState<ReviewMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, RecHistoryEntry[]>>({});

  // Load past recommendation history for holdings
  useEffect(() => {
    (async () => {
      try {
        const holdingsRes = await fetch("/api/holdings");
        if (!holdingsRes.ok) return;
        const holdings: { ticker: string }[] = await holdingsRes.json();
        const histMap: Record<string, RecHistoryEntry[]> = {};
        await Promise.allSettled(
          holdings.map(async (h) => {
            const res = await fetch(`/api/rec-history?ticker=${encodeURIComponent(h.ticker)}`);
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data) && data.length > 0) histMap[h.ticker] = data.slice(0, 5);
            }
          })
        );
        setHistory(histMap);
      } catch {}
    })();
  }, []);

  async function runReview() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/exit-review");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Review failed (${res.status})`);
      }
      const data = await res.json();
      setReviews(data.reviews);
      setMeta(data.meta);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  const grouped = GROUP_ORDER.map(key => ({
    key,
    items: reviews.filter(r => r.classification === key),
  })).filter(g => g.items.length > 0);

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Portfolio Review</h1>
      <p className="text-sm text-slate-400 mb-6">
        Reviews current holdings for exit signals based on technical, fundamental, and relative strength deterioration.
      </p>

      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={runReview}
          disabled={loading}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50 transition-colors"
        >
          {loading ? "Reviewing…" : "Run Review"}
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
              {meta.successful}/{meta.scanned} reviewed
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
          Reviewing portfolio holdings… This may take a minute.
        </div>
      )}

      {/* Grouped results */}
      {!loading && grouped.length > 0 && (
        <div className="space-y-6">
          {grouped.map(group => (
            <div key={group.key}>
              <div className="flex items-center gap-3 mb-3">
                <span className={`text-xs font-bold px-2.5 py-1 rounded ${CLASS_COLORS[group.key]}`}>
                  {CLASS_LABELS[group.key]}
                </span>
                <span className="text-xs text-slate-500">
                  {group.items.length} holding{group.items.length !== 1 ? "s" : ""}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-500 italic ml-2">
                  {GROUP_DESCRIPTIONS[group.key]}
                </span>
              </div>

              <div className="space-y-2">
                {group.items.map(r => (
                  <div
                    key={r.ticker}
                    className="rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 overflow-hidden"
                  >
                    <button
                      onClick={() => setExpanded(expanded === r.ticker ? null : r.ticker)}
                      className="w-full text-left p-4 flex flex-wrap items-center gap-3"
                    >
                      <Link
                        href={`/stock/${r.ticker}`}
                        onClick={e => e.stopPropagation()}
                        className="font-bold text-lg text-navy-950 dark:text-white hover:text-gold-500 transition-colors min-w-[80px]"
                      >
                        {r.ticker}
                      </Link>

                      <span className={`text-xs font-semibold px-2 py-0.5 rounded ${CLASS_COLORS[r.classification]}`}>
                        {CLASS_LABELS[r.classification]}
                      </span>

                      <span className={`text-sm font-medium ${TREND_COLORS[r.trend]}`}>
                        {TREND_LABELS[r.trend]}
                      </span>

                      <div className="flex gap-3 text-xs text-slate-400 ml-auto">
                        <span title="Medium-term score (1-6 months)">Med: <span className={scoreColor(r.medium_score)}>{r.medium_score}</span></span>
                        <span title="Long-term score (6-24 months)">Long: <span className={scoreColor(r.long_score)}>{r.long_score}</span></span>
                      </div>

                      <span className="text-xs text-slate-500">
                        RS: {r.rs_classification.replace(/_/g, " ")}
                      </span>

                      {r.thesis_invalidated && (
                        <span className="text-xs text-red-400 font-semibold">Thesis Invalidated</span>
                      )}

                      {r.data_quality < 60 && (
                        <span className="text-xs text-amber-400">⚠ DQ:{r.data_quality}%</span>
                      )}

                      <svg
                        className={`w-4 h-4 text-slate-400 transition-transform ${expanded === r.ticker ? "rotate-180" : ""}`}
                        fill="none" stroke="currentColor" viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {expanded === r.ticker && (
                      <div className="border-t border-slate-200 dark:border-navy-700 p-4 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                          <div>
                            <h4 className="text-amber-400 font-semibold text-xs uppercase mb-1">What Changed</h4>
                            {r.what_changed.length > 0 ? (
                              <ul className="space-y-0.5 text-slate-300">
                                {r.what_changed.map((c, i) => <li key={i} className="text-xs">• {c}</li>)}
                              </ul>
                            ) : (
                              <p className="text-xs text-slate-500">No significant changes</p>
                            )}
                          </div>
                          <div>
                            <h4 className="text-red-400 font-semibold text-xs uppercase mb-1">Why Flagged</h4>
                            <ul className="space-y-0.5 text-slate-300">
                              {r.risks.map((risk, i) => <li key={i} className="text-xs">- {risk}</li>)}
                            </ul>
                          </div>
                          <div>
                            <h4 className="text-emerald-400 font-semibold text-xs uppercase mb-1">What Would Improve</h4>
                            <ul className="space-y-0.5 text-slate-300">
                              {r.what_would_improve.map((w, i) => <li key={i} className="text-xs">+ {w}</li>)}
                            </ul>
                          </div>
                        </div>

                        {r.reasons.length > 0 && (
                          <div>
                            <h4 className="text-slate-400 font-semibold text-xs uppercase mb-1">Evidence</h4>
                            <ul className="flex flex-wrap gap-2">
                              {r.reasons.map((reason, i) => (
                                <li key={i} className="text-xs px-2 py-0.5 rounded-full bg-navy-700 text-slate-300">
                                  {reason}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {history[r.ticker] && history[r.ticker].length > 0 && (
                          <div>
                            <h4 className="text-slate-400 font-semibold text-xs uppercase mb-1">Past Signals</h4>
                            <div className="flex flex-wrap gap-2">
                              {history[r.ticker].map((h) => (
                                <span key={h.id} className="text-xs px-2 py-1 rounded bg-navy-700 text-slate-300">
                                  <span className={`font-bold ${h.call === "Buy" ? "text-emerald-400" : h.call === "Sell" ? "text-red-400" : "text-amber-400"}`}>
                                    {h.call}
                                  </span>
                                  {" "}{h.combined_score}/100 · {new Date(h.created_at).toLocaleDateString("en-IN")}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && reviews.length === 0 && meta === null && (
        <div>
          <div className="text-center py-10 text-slate-400 mb-8">
            <p className="text-lg mb-2">Click Run Review to evaluate your portfolio holdings.</p>
            <p className="text-sm">Each holding is assessed for exit signals across technical, fundamental, and relative strength dimensions.</p>
          </div>

          {Object.keys(history).length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Past Recommendation History</h2>
              <div className="space-y-3">
                {Object.entries(history).map(([ticker, entries]) => (
                  <div key={ticker} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                    <Link href={`/stock/${ticker}`} className="font-bold text-navy-950 dark:text-white hover:text-gold-500">{ticker}</Link>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {entries.map((h) => (
                        <span key={h.id} className="text-xs px-2 py-1 rounded bg-slate-100 dark:bg-navy-700 text-slate-600 dark:text-slate-300">
                          <span className={`font-bold ${h.call === "Buy" ? "text-emerald-600 dark:text-emerald-400" : h.call === "Sell" ? "text-red-500 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                            {h.call}
                          </span>
                          {" "}{h.combined_score}/100
                          {h.confidence != null && <span className="text-slate-400"> · {h.confidence}%</span>}
                          {" · "}{new Date(h.created_at).toLocaleDateString("en-IN")}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
