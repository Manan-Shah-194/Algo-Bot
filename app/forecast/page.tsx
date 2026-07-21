"use client";

import { useState } from "react";
import { formatINR } from "@/lib/format";

interface ForecastScenario {
  label: string;
  annual_return_pct: number;
  projected_value: number;
  probability_pct: number;
}

interface MonteCarloResult {
  simulations: number;
  horizon_months: number;
  percentiles: Record<string, number>;
  expected_value: number;
  probability_of_loss: number;
  probability_of_beating_nifty: number;
  distribution: { bucket_min: number; bucket_max: number; count: number }[];
}

interface ConfidenceInterval {
  horizon_months: number;
  low: number;
  mid: number;
  high: number;
  confidence_level: number;
}

interface PerformanceProjection {
  month: number;
  best_case: number;
  expected: number;
  worst_case: number;
}

interface PortfolioForecast {
  current_value: number;
  expected_annual_return_pct: number;
  expected_volatility_pct: number;
  max_drawdown_estimate_pct: number;
  scenarios: ForecastScenario[];
  monte_carlo: MonteCarloResult;
  confidence_intervals: ConfidenceInterval[];
  projections: PerformanceProjection[];
  risk_metrics: { sharpe_ratio: number | null; beta: number | null; var_95: number; cvar_95: number };
  explanation: string[];
  generated_at: string;
}

const SCENARIO_COLORS: Record<string, string> = {
  "Best Case": "text-emerald-400",
  Optimistic: "text-emerald-300",
  "Base Case": "text-blue-400",
  Pessimistic: "text-orange-400",
  "Worst Case": "text-red-400",
};

const SCENARIO_BG: Record<string, string> = {
  "Best Case": "bg-emerald-500",
  Optimistic: "bg-emerald-400",
  "Base Case": "bg-blue-500",
  Pessimistic: "bg-orange-500",
  "Worst Case": "bg-red-500",
};

export default function ForecastPage() {
  const [forecast, setForecast] = useState<PortfolioForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [horizon, setHorizon] = useState("12");

  async function runForecast() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/forecast?horizon=${horizon}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Forecast failed (${res.status})`);
      }
      setForecast(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Portfolio Forecast</h1>
      <p className="text-sm text-slate-400 mb-6">
        Monte Carlo simulation and scenario analysis based on your portfolio's historical performance.
      </p>

      <div className="flex flex-wrap items-end gap-3 mb-6">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Horizon (months)</label>
          <select value={horizon} onChange={e => setHorizon(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm">
            <option value="3">3 months</option>
            <option value="6">6 months</option>
            <option value="12">12 months</option>
            <option value="24">24 months</option>
            <option value="36">36 months</option>
          </select>
        </div>
        <button onClick={runForecast} disabled={loading}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50 transition-colors">
          {loading ? "Simulating…" : "Run Forecast"}
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Running {forecast?.monte_carlo.simulations ?? 5000} Monte Carlo simulations…
        </div>
      )}

      {forecast && !loading && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard label="Current Value" value={formatINR(forecast.current_value)} />
            <MetricCard label="Expected Return" value={`${forecast.expected_annual_return_pct.toFixed(1)}% p.a.`}
              color={forecast.expected_annual_return_pct >= 0 ? "text-emerald-400" : "text-red-400"} />
            <MetricCard label="Volatility" value={`${forecast.expected_volatility_pct.toFixed(1)}%`} />
            <MetricCard label="Max Drawdown Est." value={`${forecast.max_drawdown_estimate_pct.toFixed(1)}%`} color="text-red-400" />
          </div>

          {/* Scenario Analysis */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Scenarios ({horizon} months)</h3>
            <div className="grid sm:grid-cols-5 gap-3">
              {forecast.scenarios.map(s => (
                <div key={s.label} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
                  <div className={`text-xs font-semibold mb-1 ${SCENARIO_COLORS[s.label] ?? "text-slate-400"}`}>{s.label}</div>
                  <div className="text-lg font-bold text-navy-950 dark:text-white">{formatINR(s.projected_value)}</div>
                  <div className="text-xs text-slate-400 mt-1">{s.annual_return_pct.toFixed(1)}% return</div>
                  <div className="mt-2">
                    <div className="w-full bg-slate-700 rounded-full h-1.5">
                      <div className={`h-1.5 rounded-full ${SCENARIO_BG[s.label] ?? "bg-slate-500"}`}
                        style={{ width: `${Math.min(s.probability_pct * 2, 100)}%` }} />
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{s.probability_pct}% probability</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Monte Carlo Results */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">
              Monte Carlo Simulation ({forecast.monte_carlo.simulations.toLocaleString()} runs)
            </h3>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                <div>
                  <div className="text-xs text-slate-400">Expected Value</div>
                  <div className="text-lg font-bold text-navy-950 dark:text-white">{formatINR(forecast.monte_carlo.expected_value)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Loss Probability</div>
                  <div className={`text-lg font-bold ${forecast.monte_carlo.probability_of_loss > 30 ? "text-red-400" : "text-emerald-400"}`}>
                    {forecast.monte_carlo.probability_of_loss}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Beat NIFTY Probability</div>
                  <div className={`text-lg font-bold ${forecast.monte_carlo.probability_of_beating_nifty > 50 ? "text-emerald-400" : "text-amber-400"}`}>
                    {forecast.monte_carlo.probability_of_beating_nifty}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Median Outcome</div>
                  <div className="text-lg font-bold text-navy-950 dark:text-white">{formatINR(forecast.monte_carlo.percentiles.p50)}</div>
                </div>
              </div>

              {/* Percentile table */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-navy-700">
                      {["5th", "10th", "25th", "50th", "75th", "90th", "95th"].map(p => (
                        <th key={p} className="text-center px-3 py-2 text-xs text-slate-400 font-medium">{p}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      {Object.values(forecast.monte_carlo.percentiles).map((v, i) => (
                        <td key={i} className="text-center px-3 py-2 font-medium text-navy-950 dark:text-slate-100">
                          {formatINR(v)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Distribution */}
              {forecast.monte_carlo.distribution.length > 0 && (
                <div className="mt-4">
                  <div className="text-xs text-slate-400 mb-2">Distribution</div>
                  <div className="flex items-end gap-px h-24">
                    {forecast.monte_carlo.distribution.map((b, i) => {
                      const maxCount = Math.max(...forecast.monte_carlo.distribution.map(d => d.count));
                      const height = maxCount > 0 ? (b.count / maxCount) * 100 : 0;
                      const isMedian = b.bucket_min <= forecast.monte_carlo.percentiles.p50 && b.bucket_max >= forecast.monte_carlo.percentiles.p50;
                      return (
                        <div key={i} className="flex-1 flex flex-col justify-end"
                          title={`${formatINR(b.bucket_min)} - ${formatINR(b.bucket_max)}: ${b.count} simulations`}>
                          <div className={`rounded-t ${isMedian ? "bg-gold-500" : "bg-navy-600 dark:bg-navy-500"}`}
                            style={{ height: `${height}%`, minHeight: b.count > 0 ? "2px" : "0" }} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Confidence Intervals */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Confidence Intervals (95%)</h3>
            <div className="overflow-x-auto bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-navy-700">
                    <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Horizon</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Low (2.5%)</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Expected</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">High (97.5%)</th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.confidence_intervals.map(ci => (
                    <tr key={ci.horizon_months} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0">
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{ci.horizon_months} months</td>
                      <td className="px-4 py-2.5 text-right text-red-400">{formatINR(ci.low)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-navy-950 dark:text-slate-100">{formatINR(ci.mid)}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-400">{formatINR(ci.high)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Risk Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard label="Sharpe Ratio" value={forecast.risk_metrics.sharpe_ratio?.toFixed(2) ?? "—"} />
            <MetricCard label="Portfolio Beta" value={forecast.risk_metrics.beta?.toFixed(2) ?? "—"} />
            <MetricCard label="VaR (95%)" value={formatINR(forecast.risk_metrics.var_95)} color="text-red-400" />
            <MetricCard label="CVaR (95%)" value={formatINR(forecast.risk_metrics.cvar_95)} color="text-red-400" />
          </div>

          {/* Explanation */}
          <div className="p-4 rounded-xl bg-navy-800/50 border border-navy-700">
            <ul className="space-y-1">
              {forecast.explanation.map((line, i) => (
                <li key={i} className="text-sm text-slate-300">{line}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {!loading && !forecast && !error && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">Select a horizon and click Run Forecast.</p>
          <p className="text-sm">The engine uses Monte Carlo simulation with your portfolio's historical volatility and returns.</p>
        </div>
      )}
    </main>
  );
}

function MetricCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
      <div className="text-xs text-slate-400 mb-1">{label}</div>
      <div className={`text-lg font-bold ${color ?? "text-navy-950 dark:text-white"}`}>{value}</div>
    </div>
  );
}
