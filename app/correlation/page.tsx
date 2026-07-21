"use client";

import { useState, useEffect } from "react";

interface CorrelationPair { ticker_a: string; ticker_b: string; correlation: number; strength: string; period_days: number; }
interface CorrelationMatrix { tickers: string[]; matrix: number[][]; period_days: number; }
interface SectorCorrelation { sector_a: string; sector_b: string; correlation: number; strength: string; }
interface DiversificationInsight { score: number; rating: string; avg_correlation: number; highly_correlated_pairs: CorrelationPair[]; low_correlation_opportunities: CorrelationPair[]; explanation: string; }
interface RollingCorrelation { ticker_a: string; ticker_b: string; windows: { period: string; correlation: number }[]; trend: string; }
interface CorrelationReport {
  matrix: CorrelationMatrix; top_correlated: CorrelationPair[]; least_correlated: CorrelationPair[];
  sector_correlations: SectorCorrelation[]; diversification: DiversificationInsight;
  rolling: RollingCorrelation[]; risk_clusters: string[][]; generated_at: string;
}

const STRENGTH_COLORS: Record<string, string> = {
  strong_positive: "text-red-400", moderate_positive: "text-orange-400",
  weak: "text-slate-400", moderate_negative: "text-blue-400", strong_negative: "text-emerald-400",
};

function corrColor(c: number): string {
  if (c >= 0.7) return "bg-red-500";
  if (c >= 0.4) return "bg-orange-500/70";
  if (c >= 0.1) return "bg-amber-500/40";
  if (c >= -0.1) return "bg-slate-600";
  if (c >= -0.4) return "bg-blue-500/40";
  if (c >= -0.7) return "bg-blue-500/70";
  return "bg-emerald-500";
}

function corrTextColor(c: number): string {
  if (c >= 0.5) return "text-white";
  if (c <= -0.5) return "text-white";
  return "text-slate-200";
}

function scoreColor(s: number): string {
  if (s >= 65) return "text-emerald-400";
  if (s >= 45) return "text-amber-400";
  return "text-red-400";
}

export default function CorrelationPage() {
  const [data, setData] = useState<CorrelationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/correlation");
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Failed (${res.status})`);
        setData(await res.json());
      } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Correlation Intelligence</h1>
      <div className="text-center py-12 text-slate-400">
        <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
        Computing correlations across your holdings…
      </div>
    </main>
  );

  if (error || !data) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Correlation Intelligence</h1>
      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error || "No data"}</div>
    </main>
  );

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Correlation Intelligence</h1>
      <p className="text-sm text-slate-400 mb-6">Measure how your holdings move together — identify concentration risk and diversification opportunities.</p>

      {/* Diversification Score */}
      <div className="mb-6 p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
        <div className="flex flex-wrap items-center gap-4 mb-3">
          <div>
            <span className="text-xs text-slate-400">Diversification Score</span>
            <div className={`text-3xl font-bold ${scoreColor(data.diversification.score)}`}>{data.diversification.score}/100</div>
          </div>
          <span className={`text-sm font-bold ${scoreColor(data.diversification.score)}`}>{data.diversification.rating}</span>
          <div className="ml-auto text-sm text-slate-400">
            Avg Correlation: <span className="text-white font-medium">{data.diversification.avg_correlation.toFixed(3)}</span>
          </div>
        </div>
        <p className="text-sm text-slate-300">{data.diversification.explanation}</p>
      </div>

      {/* Correlation Matrix */}
      {data.matrix.tickers.length <= 15 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Correlation Matrix</h3>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 overflow-x-auto">
            <table className="text-[10px]">
              <thead>
                <tr>
                  <th className="px-1 py-1"></th>
                  {data.matrix.tickers.map(t => (
                    <th key={t} className="px-1 py-1 text-slate-400 font-medium" style={{ writingMode: "vertical-lr", transform: "rotate(180deg)" }}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.matrix.tickers.map((t, i) => (
                  <tr key={t}>
                    <td className="px-2 py-1 text-slate-400 font-medium text-right">{t}</td>
                    {data.matrix.matrix[i]!.map((c, j) => (
                      <td key={j} className="px-0.5 py-0.5">
                        <div className={`w-8 h-6 flex items-center justify-center rounded text-[9px] font-medium ${corrColor(c)} ${corrTextColor(c)}`}>
                          {i === j ? "1.0" : c.toFixed(2)}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Highly Correlated Pairs */}
      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        <div>
          <h3 className="text-sm font-semibold text-red-400 uppercase mb-3">Highly Correlated Pairs</h3>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-2">
            {data.top_correlated.length === 0 && <p className="text-xs text-slate-500">No highly correlated pairs</p>}
            {data.top_correlated.slice(0, 8).map((p, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="text-slate-300">{p.ticker_a} — {p.ticker_b}</span>
                <div className="flex items-center gap-2">
                  <span className={`font-medium ${STRENGTH_COLORS[p.strength]}`}>{p.correlation.toFixed(3)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-emerald-400 uppercase mb-3">Low Correlation (Best Diversifiers)</h3>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-2">
            {data.least_correlated.length === 0 && <p className="text-xs text-slate-500">No low correlation pairs</p>}
            {data.least_correlated.slice(0, 8).map((p, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="text-slate-300">{p.ticker_a} — {p.ticker_b}</span>
                <span className={`font-medium ${STRENGTH_COLORS[p.strength]}`}>{p.correlation.toFixed(3)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Risk Clusters */}
      {data.risk_clusters.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Risk Clusters</h3>
          <div className="flex flex-wrap gap-3">
            {data.risk_clusters.map((cluster, i) => (
              <div key={i} className="bg-white dark:bg-navy-800 rounded-xl border border-red-500/20 p-3">
                <div className="text-[10px] text-red-400 font-bold mb-1">Cluster {i + 1}</div>
                <div className="flex flex-wrap gap-1">
                  {cluster.map(t => (
                    <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-red-500/10 text-red-400">{t}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sector Correlations */}
      {data.sector_correlations.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Sector Correlations</h3>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 dark:border-navy-700">
                <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Sector A</th>
                <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Sector B</th>
                <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Correlation</th>
                <th className="text-center px-4 py-2.5 text-xs text-slate-400 font-medium">Strength</th>
              </tr></thead>
              <tbody>
                {data.sector_correlations.slice(0, 10).map((s, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0">
                    <td className="px-4 py-2.5 text-navy-950 dark:text-white">{s.sector_a}</td>
                    <td className="px-4 py-2.5 text-navy-950 dark:text-white">{s.sector_b}</td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-300">{s.correlation.toFixed(3)}</td>
                    <td className={`px-4 py-2.5 text-center text-xs font-bold ${STRENGTH_COLORS[s.strength]}`}>
                      {s.strength.replace(/_/g, " ").toUpperCase()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rolling Correlations */}
      {data.rolling.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Rolling Correlations</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {data.rolling.slice(0, 8).map((r, i) => (
              <div key={i} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-navy-950 dark:text-white">{r.ticker_a} — {r.ticker_b}</span>
                  <span className={`text-[10px] font-bold ${r.trend === "increasing" ? "text-red-400" : r.trend === "decreasing" ? "text-emerald-400" : "text-slate-400"}`}>
                    {r.trend.toUpperCase()}
                  </span>
                </div>
                <div className="flex gap-3 text-xs">
                  {r.windows.map(w => (
                    <div key={w.period} className="text-center">
                      <div className="text-slate-500">{w.period}</div>
                      <div className={w.correlation >= 0.5 ? "text-red-400 font-medium" : w.correlation <= -0.3 ? "text-emerald-400 font-medium" : "text-slate-300"}>
                        {w.correlation.toFixed(3)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
