"use client";

import { useState, useEffect } from "react";

interface SectorPerformance {
  sector: string; tickers: string[]; avg_return_1w: number; avg_return_1m: number;
  avg_return_3m: number; avg_return_6m: number; avg_score: number;
  momentum_score: number; relative_strength: number; trend: string; rank: number;
}
interface SectorMomentum { sector: string; short_term: number; medium_term: number; long_term: number; acceleration: number; signal: string; }
interface RotationSignal { from_sector: string; to_sector: string; confidence: number; evidence: string[]; }
interface SectorLeadership { leaders: SectorPerformance[]; laggards: SectorPerformance[]; improving: string[]; deteriorating: string[]; }
interface IndustryPerformance { industry: string; sector: string; avg_return_1m: number; avg_score: number; ticker_count: number; trend: string; }
interface SectorHeatmapEntry { sector: string; period: string; value: number; }
interface SectorOutlook { sector: string; outlook: string; reasoning: string; catalysts: string[]; risks: string[]; }
interface SectorRotationReport {
  sectors: SectorPerformance[]; momentum: SectorMomentum[]; rotation_signals: RotationSignal[];
  leadership: SectorLeadership; top_industries: IndustryPerformance[]; weakening_industries: IndustryPerformance[];
  heatmap: SectorHeatmapEntry[]; outlooks: SectorOutlook[]; market_phase: string; generated_at: string;
}

const TREND_COLORS: Record<string, string> = { bullish: "text-emerald-400", bearish: "text-red-400", neutral: "text-slate-400" };
const SIGNAL_COLORS: Record<string, string> = { strengthening: "text-emerald-400", weakening: "text-red-400", stable: "text-slate-400" };
const PHASE_COLORS: Record<string, string> = { expansion: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30", peak: "bg-amber-500/10 text-amber-400 border-amber-500/30", contraction: "bg-red-500/10 text-red-400 border-red-500/30", recovery: "bg-blue-500/10 text-blue-400 border-blue-500/30" };

function heatColor(v: number): string {
  if (v >= 5) return "bg-emerald-600";
  if (v >= 2) return "bg-emerald-500/70";
  if (v >= 0) return "bg-emerald-500/30";
  if (v >= -2) return "bg-red-500/30";
  if (v >= -5) return "bg-red-500/70";
  return "bg-red-600";
}

export default function SectorRotationPage() {
  const [data, setData] = useState<SectorRotationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/sector-rotation");
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Failed (${res.status})`);
        setData(await res.json());
      } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Sector Rotation Intelligence</h1>
      <div className="text-center py-12 text-slate-400">
        <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />Loading sector data…
      </div>
    </main>
  );
  if (error || !data) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Sector Rotation Intelligence</h1>
      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error || "No data"}</div>
    </main>
  );

  const periods = ["1W", "1M", "3M", "6M"];

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Sector Rotation Intelligence</h1>
      <p className="text-sm text-slate-400 mb-6">Sector momentum, capital rotation, leadership changes, and AI-generated outlooks.</p>

      {/* Market Phase */}
      <div className={`mb-6 p-4 rounded-xl border ${PHASE_COLORS[data.market_phase] ?? ""}`}>
        <span className="text-sm font-bold uppercase">Market Phase: {data.market_phase}</span>
      </div>

      {/* Leadership */}
      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        <div>
          <h3 className="text-sm font-semibold text-emerald-400 uppercase mb-3">Sector Leaders</h3>
          <div className="space-y-2">
            {data.leadership.leaders.map(s => (
              <div key={s.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-3 flex items-center justify-between">
                <div>
                  <span className="font-medium text-navy-950 dark:text-white">{s.sector}</span>
                  <span className="text-xs text-slate-400 ml-2">#{s.rank}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className={s.avg_return_1w >= 0 ? "text-emerald-400" : "text-red-400"}>{s.avg_return_1w >= 0 ? "+" : ""}{s.avg_return_1w.toFixed(1)}%</span>
                  <span className="text-slate-400">Score: {s.avg_score}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-red-400 uppercase mb-3">Sector Laggards</h3>
          <div className="space-y-2">
            {data.leadership.laggards.map(s => (
              <div key={s.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-3 flex items-center justify-between">
                <div>
                  <span className="font-medium text-navy-950 dark:text-white">{s.sector}</span>
                  <span className="text-xs text-slate-400 ml-2">#{s.rank}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className={s.avg_return_1w >= 0 ? "text-emerald-400" : "text-red-400"}>{s.avg_return_1w >= 0 ? "+" : ""}{s.avg_return_1w.toFixed(1)}%</span>
                  <span className="text-slate-400">Score: {s.avg_score}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Sector Heatmap</h3>
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left px-3 py-2 text-xs text-slate-400 font-medium">Sector</th>
                {periods.map(p => <th key={p} className="text-center px-3 py-2 text-xs text-slate-400 font-medium">{p}</th>)}
                <th className="text-center px-3 py-2 text-xs text-slate-400 font-medium">Score</th>
                <th className="text-center px-3 py-2 text-xs text-slate-400 font-medium">Trend</th>
              </tr>
            </thead>
            <tbody>
              {data.sectors.map(s => {
                const entries = data.heatmap.filter(h => h.sector === s.sector);
                return (
                  <tr key={s.sector} className="border-t border-slate-100 dark:border-navy-700/50">
                    <td className="px-3 py-2 font-medium text-navy-950 dark:text-white">{s.sector}</td>
                    {periods.map(p => {
                      const e = entries.find(x => x.period === p);
                      const v = e?.value ?? 0;
                      return (
                        <td key={p} className="px-3 py-2 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium text-white ${heatColor(v)}`}>
                            {v >= 0 ? "+" : ""}{v.toFixed(1)}%
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-center text-sm font-medium text-slate-300">{s.avg_score}</td>
                    <td className={`px-3 py-2 text-center text-xs font-bold ${TREND_COLORS[s.trend]}`}>{s.trend.toUpperCase()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Momentum */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Sector Momentum</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.momentum.map(m => (
            <div key={m.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-navy-950 dark:text-white">{m.sector}</span>
                <span className={`text-xs font-bold ${SIGNAL_COLORS[m.signal]}`}>{m.signal.toUpperCase()}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div><span className="text-slate-500">Short</span><div className={m.short_term >= 0 ? "text-emerald-400" : "text-red-400"}>{m.short_term.toFixed(1)}%</div></div>
                <div><span className="text-slate-500">Medium</span><div className={m.medium_term >= 0 ? "text-emerald-400" : "text-red-400"}>{m.medium_term.toFixed(1)}%</div></div>
                <div><span className="text-slate-500">Long</span><div className={m.long_term >= 0 ? "text-emerald-400" : "text-red-400"}>{m.long_term.toFixed(1)}%</div></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Rotation Signals */}
      {data.rotation_signals.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Capital Rotation Detected</h3>
          <div className="space-y-2">
            {data.rotation_signals.map((r, i) => (
              <div key={i} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-red-400 font-medium">{r.from_sector}</span>
                  <span className="text-slate-500">→</span>
                  <span className="text-emerald-400 font-medium">{r.to_sector}</span>
                  <span className="ml-auto text-xs text-slate-400">{r.confidence}% confidence</span>
                </div>
                <ul className="space-y-1">
                  {r.evidence.map((e, j) => <li key={j} className="text-xs text-slate-400">• {e}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sector Outlooks */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Sector Outlooks</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          {data.outlooks.map(o => (
            <div key={o.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-navy-950 dark:text-white">{o.sector}</span>
                <span className={`text-xs font-bold ${TREND_COLORS[o.outlook]}`}>{o.outlook.toUpperCase()}</span>
              </div>
              <p className="text-xs text-slate-400 mb-2">{o.reasoning}</p>
              {o.catalysts.length > 0 && <div className="text-xs text-emerald-400 mb-1">{o.catalysts.map((c, i) => <span key={i}>+ {c} </span>)}</div>}
              {o.risks.length > 0 && <div className="text-xs text-red-400">{o.risks.map((r, i) => <span key={i}>- {r} </span>)}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Top Industries */}
      {data.top_industries.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Top Industries</h3>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 dark:border-navy-700">
                <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Industry</th>
                <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Sector</th>
                <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">1M Return</th>
                <th className="text-center px-4 py-2.5 text-xs text-slate-400 font-medium">Trend</th>
              </tr></thead>
              <tbody>
                {data.top_industries.map((ind, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0">
                    <td className="px-4 py-2.5 text-navy-950 dark:text-white font-medium">{ind.industry}</td>
                    <td className="px-4 py-2.5 text-slate-400">{ind.sector}</td>
                    <td className={`px-4 py-2.5 text-right font-medium ${ind.avg_return_1m >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {ind.avg_return_1m >= 0 ? "+" : ""}{ind.avg_return_1m.toFixed(1)}%
                    </td>
                    <td className={`px-4 py-2.5 text-center text-xs font-bold ${TREND_COLORS[ind.trend]}`}>{ind.trend.toUpperCase()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
