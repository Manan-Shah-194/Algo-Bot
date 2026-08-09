"use client";

import { useState } from "react";
import Link from "next/link";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface QuarterlyResult {
  quarter: string;
  revenue: number | null;
  net_income: number | null;
  eps: number | null;
  operating_margin: number | null;
  profit_margin: number | null;
  revenue_growth_yoy: number | null;
  profit_growth_yoy: number | null;
  eps_growth_yoy: number | null;
}

interface EarningsSurprise {
  metric: string;
  expected: number | null;
  actual: number;
  surprise_pct: number | null;
  direction: "beat" | "miss" | "inline";
}

interface EarningsTrend {
  metric: string;
  values: { quarter: string; value: number }[];
  direction: "improving" | "declining" | "stable" | "volatile";
}

interface EarningsSignal {
  type: "positive" | "negative";
  category: string;
  message: string;
  severity: "high" | "medium" | "low";
}

interface EarningsQuality {
  score: number;
  rating: string;
  revenue_quality: number;
  profit_quality: number;
  consistency: number;
  margin_trend: number;
  factors: string[];
}

interface EarningsImpact {
  recommendation_alignment: string;
  impact_summary: string;
  key_takeaways: string[];
}

interface EarningsReport {
  ticker: string;
  company_name: string;
  latest_quarter: QuarterlyResult | null;
  quarterly_history: QuarterlyResult[];
  surprises: EarningsSurprise[];
  trends: EarningsTrend[];
  quality: EarningsQuality;
  positive_signals: EarningsSignal[];
  negative_signals: EarningsSignal[];
  impact: EarningsImpact;
  summary: string;
  generated_at: string;
}

const QUALITY_COLORS: Record<string, string> = {
  EXCELLENT: "text-emerald-400",
  GOOD: "text-blue-400",
  FAIR: "text-amber-400",
  POOR: "text-red-400",
};

const DIRECTION_COLORS: Record<string, string> = {
  improving: "text-emerald-400",
  declining: "text-red-400",
  stable: "text-slate-400",
  volatile: "text-amber-400",
};

const SURPRISE_COLORS: Record<string, string> = {
  beat: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  miss: "bg-red-500/10 text-red-400 border-red-500/30",
  inline: "bg-slate-500/10 text-slate-400 border-slate-500/30",
};

const ALIGNMENT_COLORS: Record<string, string> = {
  supports: "text-emerald-400",
  contradicts: "text-red-400",
  neutral: "text-slate-400",
};

function scoreColor(s: number): string {
  if (s >= 65) return "text-emerald-400";
  if (s >= 45) return "text-amber-400";
  return "text-red-400";
}

function fmtNum(n: number | null, suffix = ""): string {
  if (n == null) return "—";
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(1)}Cr${suffix}`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(1)}L${suffix}`;
  return `${n.toFixed(1)}${suffix}`;
}

export default function EarningsPage() {
  const [ticker, setTicker] = useState("");
  const [report, setReport] = useState<EarningsReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(t?: string) {
    const sym = (t ?? ticker).toUpperCase().trim();
    if (!sym) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/earnings?ticker=${encodeURIComponent(sym)}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Failed (${res.status})`);
      setReport(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Earnings Intelligence</h1>
      <p className="text-sm text-slate-400 mb-6">AI-powered quarterly earnings analysis — revenue, profits, margins, EPS trends, and impact on recommendations.</p>

      <form onSubmit={e => { e.preventDefault(); run(); }} className="flex gap-3 mb-6">
        <div className="flex-1 max-w-xs">
          <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. RELIANCE)"
            className="w-full px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm" />
        </div>
        <button type="submit" disabled={loading || !ticker.trim()}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2.5 rounded-xl text-sm disabled:opacity-50 transition-colors">
          {loading ? "Analysing…" : "Analyse Earnings"}
        </button>
      </form>

      {error && <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Analysing {ticker.toUpperCase()} earnings…
        </div>
      )}

      {report && !loading && (
        <div className="space-y-6">
          {/* Header */}
          <div className="p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
            <div className="flex flex-wrap items-center gap-4">
              <Link href={`/stock/${report.ticker}`} className="text-2xl font-bold text-navy-950 dark:text-white hover:text-gold-500">{report.ticker}</Link>
              <span className="text-sm text-slate-400">{report.company_name}</span>
              <div className="ml-auto flex items-center gap-3">
                <span className={`text-lg font-bold ${scoreColor(report.quality.score)}`}>{report.quality.score}/100</span>
                <span className={`text-sm font-semibold ${QUALITY_COLORS[report.quality.rating]}`}>{report.quality.rating}</span>
              </div>
            </div>
            <p className="text-sm text-slate-300 mt-3">{report.summary}</p>
          </div>

          {/* Impact */}
          <div className="p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-semibold text-slate-400 uppercase">Recommendation Impact</span>
              <span className={`text-sm font-bold ${ALIGNMENT_COLORS[report.impact.recommendation_alignment]}`}>
                {report.impact.recommendation_alignment.toUpperCase()}
              </span>
            </div>
            <p className="text-sm text-slate-300 mb-3">{report.impact.impact_summary}</p>
            <div className="space-y-1">
              {report.impact.key_takeaways.map((t, i) => (
                <div key={i} className="text-xs text-slate-400 flex gap-2"><span className="text-gold-500 shrink-0">•</span>{t}</div>
              ))}
            </div>
          </div>

          {/* Surprises */}
          {report.surprises.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Earnings Surprises</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {report.surprises.map((s, i) => (
                  <div key={i} className={`p-4 rounded-xl border ${SURPRISE_COLORS[s.direction]}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium">{s.metric}</span>
                      <span className="text-xs font-bold uppercase">{s.direction}</span>
                    </div>
                    <div className="text-sm">Actual: {fmtNum(s.actual)} {s.expected != null && <span className="text-slate-500 ml-2">Expected: {fmtNum(s.expected)}</span>}</div>
                    {s.surprise_pct != null && <div className="text-xs mt-1">{s.surprise_pct > 0 ? "+" : ""}{s.surprise_pct.toFixed(1)}%</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quality Breakdown */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Earnings Quality Breakdown</h3>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-3">
              {[
                { label: "Revenue Quality", value: report.quality.revenue_quality },
                { label: "Profit Quality", value: report.quality.profit_quality },
                { label: "Consistency", value: report.quality.consistency },
                { label: "Margin Trend", value: report.quality.margin_trend },
              ].map(({ label, value }) => (
                <div key={label}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-slate-400">{label}</span>
                    <span className={scoreColor(value)}>{value}/100</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div className={`h-2 rounded-full ${value >= 65 ? "bg-emerald-500" : value >= 45 ? "bg-amber-500" : "bg-red-500"}`}
                      style={{ width: `${value}%` }} />
                  </div>
                </div>
              ))}
              {report.quality.factors.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-navy-700">
                  {report.quality.factors.map((f, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-navy-700 text-slate-300">{f}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Trends */}
          {report.trends.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Earnings Trends</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {report.trends.map(t => (
                  <div key={t.metric} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-navy-950 dark:text-white">{t.metric}</span>
                      <span className={`text-xs font-bold ${DIRECTION_COLORS[t.direction]}`}>{t.direction.toUpperCase()}</span>
                    </div>
                    <div className="flex items-end gap-1 h-12">
                      {t.values.slice().reverse().map((v, i) => {
                        const max = Math.max(...t.values.map(x => Math.abs(x.value)));
                        const height = max > 0 ? (Math.abs(v.value) / max) * 100 : 50;
                        return (
                          <div key={i} className="flex-1 flex flex-col items-center">
                            <div className={`w-full rounded-t ${v.value >= 0 ? "bg-emerald-500/60" : "bg-red-500/60"}`}
                              style={{ height: `${Math.max(height, 10)}%` }} />
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                      {t.values.slice().reverse().map((v, i) => (
                        <span key={i}>{v.quarter.slice(0, 5)}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Signals */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-semibold text-emerald-400 uppercase mb-3">Positive Signals ({report.positive_signals.length})</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-2">
                {report.positive_signals.length === 0 && <p className="text-xs text-slate-500">No positive signals detected</p>}
                {report.positive_signals.map((s, i) => (
                  <div key={i} className="flex gap-2 text-xs">
                    <span className={`shrink-0 font-bold ${s.severity === "high" ? "text-emerald-400" : "text-emerald-500/60"}`}>+</span>
                    <span className="text-slate-300">{s.message}</span>
                    <span className="ml-auto text-[10px] text-slate-500">{s.category}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-400 uppercase mb-3">Negative Signals ({report.negative_signals.length})</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-2">
                {report.negative_signals.length === 0 && <p className="text-xs text-slate-500">No negative signals detected</p>}
                {report.negative_signals.map((s, i) => (
                  <div key={i} className="flex gap-2 text-xs">
                    <span className={`shrink-0 font-bold ${s.severity === "high" ? "text-red-400" : "text-red-500/60"}`}>-</span>
                    <span className="text-slate-300">{s.message}</span>
                    <span className="ml-auto text-[10px] text-slate-500">{s.category}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Quarterly History Table */}
          {report.quarterly_history.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Quarterly History</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-navy-700">
                      <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Quarter</th>
                      <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Revenue</th>
                      <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Net Income</th>
                      <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">EPS</th>
                      <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">OPM%</th>
                      <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Rev Growth</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.quarterly_history.slice(0, 8).map((q, i) => (
                      <tr key={i} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0">
                        <td className="px-4 py-2.5 text-navy-950 dark:text-white font-medium">{q.quarter}</td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{fmtNum(q.revenue)}</td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{fmtNum(q.net_income)}</td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{q.eps?.toFixed(2) ?? "—"}</td>
                        <td className="px-4 py-2.5 text-right text-slate-300">{q.operating_margin?.toFixed(1) ?? "—"}%</td>
                        <td className={`px-4 py-2.5 text-right font-medium ${q.revenue_growth_yoy != null ? (q.revenue_growth_yoy >= 0 ? "text-emerald-400" : "text-red-400") : "text-slate-500"}`}>
                          {q.revenue_growth_yoy != null ? `${q.revenue_growth_yoy >= 0 ? "+" : ""}${q.revenue_growth_yoy.toFixed(1)}%` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {!loading && !report && !error && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">Enter a stock ticker to analyse earnings.</p>
          <p className="text-sm">The engine analyses quarterly results, detects trends, and assesses earnings quality.</p>
        </div>
      )}
    </main>
  );
}
