"use client";

import { useState } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface InsiderAnalysis {
  ticker: string; name: string;
  shareholding: { category: string; pct: number; change: number; quarter: string }[];
  ownership_trends: { category: string; current_pct: number; change_1q: number; change_1y: number; trend: string }[];
  pledge_data: { promoter_pledge_pct: number; change_1q: number; risk_level: string; note: string };
  signals: { type: string; message: string; category: string; significance: string }[];
  confidence_impact: string; ai_summary: string;
}

export default function InsiderPage() {
  const [ticker, setTicker] = useState("");
  const [analysis, setAnalysis] = useState<InsiderAnalysis | null>(null);
  const [loading, setLoading] = useState(false);

  async function analyze() {
    if (!ticker.trim()) return;
    setLoading(true);
    const res = await fetch(`/api/insider?ticker=${ticker.trim().toUpperCase()}`);
    setAnalysis(await res.json());
    setLoading(false);
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Insider Activity Intelligence</h1>
        <p className="text-sm text-slate-400">Track promoter, FII, DII, and institutional ownership changes.</p>
      </div>

      <div className="flex gap-2 mb-6">
        <div className="w-48">
          <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. RELIANCE)"
            className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm w-full" />
        </div>
        <button onClick={analyze} disabled={loading} className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-5 py-2.5 rounded-xl text-sm">
          {loading ? "Analyzing…" : "Analyze"}
        </button>
      </div>

      {analysis && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
            <h2 className="text-xl font-bold text-navy-950 dark:text-white mb-1">{analysis.ticker}</h2>
            <p className="text-sm text-slate-400 mb-4">{analysis.name}</p>
            <p className="text-sm text-slate-300 mb-4">{analysis.ai_summary}</p>
            <p className="text-xs text-gold-500">{analysis.confidence_impact}</p>
          </div>

          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
            <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Shareholding Pattern</h3>
            <div className="space-y-3">
              {analysis.shareholding.map(s => (
                <div key={s.category} className="flex items-center gap-3">
                  <span className="text-sm text-slate-300 w-28 capitalize">{s.category.replace("_", " ")}</span>
                  <div className="flex-1 h-4 bg-navy-900 rounded-full overflow-hidden">
                    <div className="h-full bg-gold-500 rounded-full transition-all" style={{ width: `${s.pct}%` }} />
                  </div>
                  <span className="text-sm text-slate-300 w-14 text-right">{s.pct.toFixed(1)}%</span>
                  <span className={`text-xs w-14 text-right ${s.change >= 0 ? "text-green-400" : "text-red-400"}`}>{s.change >= 0 ? "+" : ""}{s.change.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
              <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Ownership Trends</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-navy-700">
                    <th className="text-left py-2 text-xs text-slate-400">Category</th>
                    <th className="text-right py-2 text-xs text-slate-400">Current</th>
                    <th className="text-right py-2 text-xs text-slate-400">1Q Change</th>
                    <th className="text-left py-2 text-xs text-slate-400">Trend</th>
                  </tr></thead>
                  <tbody>{analysis.ownership_trends.map(t => (
                    <tr key={t.category} className="border-b border-navy-700/50">
                      <td className="py-2 text-slate-300 capitalize">{t.category.replace("_", " ")}</td>
                      <td className="py-2 text-slate-300 text-right">{t.current_pct.toFixed(1)}%</td>
                      <td className={`py-2 text-right ${t.change_1q >= 0 ? "text-green-400" : "text-red-400"}`}>{t.change_1q >= 0 ? "+" : ""}{t.change_1q.toFixed(1)}%</td>
                      <td className="py-2"><span className={`text-xs px-1.5 py-0.5 rounded ${t.trend === "increasing" ? "bg-green-500/20 text-green-400" : t.trend === "decreasing" ? "bg-red-500/20 text-red-400" : "bg-navy-700 text-slate-400"}`}>{t.trend}</span></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
              <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Pledge Data</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-300">Promoter Pledge</span>
                  <span className={`text-lg font-bold ${analysis.pledge_data.risk_level === "high" ? "text-red-400" : analysis.pledge_data.risk_level === "medium" ? "text-yellow-400" : "text-green-400"}`}>{analysis.pledge_data.promoter_pledge_pct.toFixed(1)}%</span>
                </div>
                <div className={`text-xs px-3 py-2 rounded-lg ${analysis.pledge_data.risk_level === "high" ? "bg-red-500/10 text-red-400" : analysis.pledge_data.risk_level === "medium" ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400"}`}>
                  Risk: {analysis.pledge_data.risk_level} — {analysis.pledge_data.note}
                </div>
              </div>

              <h3 className="font-semibold text-navy-950 dark:text-white mt-6 mb-3">Signals</h3>
              <div className="space-y-2">
                {analysis.signals.map((s, i) => (
                  <div key={i} className={`text-xs px-3 py-2 rounded-lg border-l-2 ${s.type === "bullish" ? "border-green-400 bg-green-500/5 text-green-300" : s.type === "bearish" ? "border-red-400 bg-red-500/5 text-red-300" : "border-slate-500 bg-navy-900 text-slate-300"}`}>
                    <span className={`text-[10px] px-1 py-0.5 rounded mr-1 ${s.significance === "high" ? "bg-gold-500/20 text-gold-500" : "bg-navy-700 text-slate-400"}`}>{s.significance}</span>
                    {s.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
