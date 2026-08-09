"use client";

import { useState } from "react";
import Link from "next/link";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface FactorContribution {
  factor: string;
  score: number;
  weight: number;
  weighted_contribution: number;
  available: boolean;
  strengths: string[];
  weaknesses: string[];
  verdict: "strong" | "moderate" | "weak" | "unavailable";
}

interface ScoreBreakdown {
  horizon: string;
  call: string;
  total_score: number;
  confidence: number;
  factors: FactorContribution[];
}

interface ReasoningNode {
  label: string;
  score: number;
  children: ReasoningNode[];
  evidence: string[];
}

interface ChangeItem {
  metric: string;
  previous: number | string | null;
  current: number | string;
  direction: "improved" | "worsened" | "unchanged";
  significance: "high" | "medium" | "low";
}

interface ExplainabilityReport {
  ticker: string;
  call: string;
  score: number;
  confidence: number;
  data_quality: number;
  top_reasons: string[];
  score_breakdowns: ScoreBreakdown[];
  reasoning_tree: ReasoningNode;
  changes_since_last: ChangeItem[];
  technical_contribution: FactorContribution;
  fundamental_contribution: FactorContribution;
  valuation_contribution: FactorContribution;
  sentiment_contribution: FactorContribution;
  risk_contribution: FactorContribution;
  strengths: string[];
  weaknesses: string[];
  confidence_explanation: string;
  generated_at: string;
}

const VERDICT_COLORS: Record<string, string> = {
  strong: "text-emerald-400",
  moderate: "text-amber-400",
  weak: "text-red-400",
  unavailable: "text-slate-500",
};

const VERDICT_BG: Record<string, string> = {
  strong: "bg-emerald-500",
  moderate: "bg-amber-500",
  weak: "bg-red-500",
  unavailable: "bg-slate-600",
};

const CALL_COLORS: Record<string, string> = {
  Buy: "bg-emerald-600 text-white",
  Hold: "bg-amber-500 text-white",
  Sell: "bg-red-600 text-white",
};

const CHANGE_COLORS: Record<string, string> = {
  improved: "text-emerald-400",
  worsened: "text-red-400",
  unchanged: "text-slate-400",
};

function scoreColor(score: number): string {
  if (score >= 65) return "text-emerald-400";
  if (score >= 50) return "text-amber-400";
  if (score >= 35) return "text-orange-400";
  return "text-red-400";
}

export default function ExplainPage() {
  const [ticker, setTicker] = useState("");
  const [report, setReport] = useState<ExplainabilityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runExplain(t?: string) {
    const sym = (t ?? ticker).toUpperCase().trim();
    if (!sym) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/explain?ticker=${encodeURIComponent(sym)}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Failed (${res.status})`);
      }
      setReport(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const allFactors = report ? [
    report.technical_contribution,
    report.fundamental_contribution,
    report.valuation_contribution,
    report.sentiment_contribution,
    report.risk_contribution,
  ] : [];

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Recommendation Explainer</h1>
      <p className="text-sm text-slate-400 mb-6">
        Understand WHY the AI produced a specific recommendation — factor contributions, reasoning tree, and what changed.
      </p>

      <form onSubmit={e => { e.preventDefault(); runExplain(); }} className="flex gap-3 mb-6">
        <div className="flex-1 max-w-xs">
          <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. RELIANCE)"
            className="w-full px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm" />
        </div>
        <button type="submit" disabled={loading || !ticker.trim()}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2.5 rounded-xl text-sm disabled:opacity-50 transition-colors">
          {loading ? "Analysing…" : "Explain"}
        </button>
      </form>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Analysing {ticker.toUpperCase()}…
        </div>
      )}

      {report && !loading && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center gap-4 p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
            <Link href={`/stock/${report.ticker}`} className="text-2xl font-bold text-navy-950 dark:text-white hover:text-gold-500">
              {report.ticker}
            </Link>
            <span className={`text-sm font-bold px-3 py-1 rounded ${CALL_COLORS[report.call]}`}>{report.call}</span>
            <span className={`text-2xl font-bold ${scoreColor(report.score)}`}>{report.score}/100</span>
            <span className="text-sm text-slate-400">Confidence: {report.confidence}%</span>
            <span className="text-sm text-slate-400">Data Quality: {report.data_quality}%</span>
          </div>

          {/* Top 5 Reasons */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Top Reasons</h3>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <ol className="space-y-2">
                {report.top_reasons.map((r, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="text-gold-500 font-bold shrink-0">{i + 1}.</span>
                    <span className="text-slate-300">{r}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Factor Contributions — Visual */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Factor Contributions</h3>
            <div className="space-y-3">
              {allFactors.map(f => (
                <div key={f.factor} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-navy-950 dark:text-white">{f.factor}</span>
                      <span className={`text-xs font-semibold ${VERDICT_COLORS[f.verdict]}`}>{f.verdict.toUpperCase()}</span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className={scoreColor(f.score)}>{f.score}/100</span>
                      <span className="text-slate-500">×{f.weight}%</span>
                      <span className="text-slate-400">= {f.weighted_contribution.toFixed(1)}</span>
                    </div>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2 mb-2">
                    <div className={`h-2 rounded-full ${VERDICT_BG[f.verdict]}`}
                      style={{ width: `${f.score}%` }} />
                  </div>
                  {f.available && (
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        {f.strengths.slice(0, 3).map((s, i) => (
                          <div key={i} className="text-emerald-400">+ {s}</div>
                        ))}
                      </div>
                      <div>
                        {f.weaknesses.slice(0, 3).map((w, i) => (
                          <div key={i} className="text-red-400">- {w}</div>
                        ))}
                      </div>
                    </div>
                  )}
                  {!f.available && <div className="text-xs text-slate-500">Data not available for this factor</div>}
                </div>
              ))}
            </div>
          </div>

          {/* Horizon Breakdown */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Horizon Breakdown</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              {report.score_breakdowns.map(sb => (
                <div key={sb.horizon} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-navy-950 dark:text-white capitalize">{sb.horizon}-term</span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded ${CALL_COLORS[sb.call]}`}>{sb.call}</span>
                  </div>
                  <div className={`text-2xl font-bold mb-1 ${scoreColor(sb.total_score)}`}>{sb.total_score}</div>
                  <div className="text-xs text-slate-400">Confidence: {sb.confidence}%</div>
                  <div className="mt-3 space-y-1">
                    {sb.factors.filter(f => f.available).map(f => (
                      <div key={f.factor} className="flex justify-between text-xs">
                        <span className="text-slate-400">{f.factor}</span>
                        <span className={scoreColor(f.score)}>{f.score} × {f.weight}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* What Changed */}
          {report.changes_since_last.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">What Changed Since Last Analysis</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="space-y-2">
                  {report.changes_since_last.map((c, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="text-slate-300">{c.metric}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">{c.previous ?? "—"}</span>
                        <span className="text-slate-600">→</span>
                        <span className={CHANGE_COLORS[c.direction]}>{c.current}</span>
                        {c.significance === "high" && <span className="text-[10px] text-amber-400 font-bold">HIGH</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Strengths & Weaknesses */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-semibold text-emerald-400 uppercase mb-3">Strengths</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <ul className="space-y-1">
                  {report.strengths.map((s, i) => (
                    <li key={i} className="text-xs text-slate-300">+ {s}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-400 uppercase mb-3">Weaknesses</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <ul className="space-y-1">
                  {report.weaknesses.map((w, i) => (
                    <li key={i} className="text-xs text-slate-300">- {w}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Confidence Explanation */}
          <div className="p-4 rounded-xl bg-navy-800/50 border border-navy-700">
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-2">Confidence Explanation</h3>
            <p className="text-sm text-slate-300">{report.confidence_explanation}</p>
          </div>
        </div>
      )}

      {!loading && !report && !error && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">Enter a stock ticker to see a detailed explanation.</p>
          <p className="text-sm">The engine breaks down exactly why the AI scored and recommended each stock.</p>
        </div>
      )}
    </main>
  );
}
