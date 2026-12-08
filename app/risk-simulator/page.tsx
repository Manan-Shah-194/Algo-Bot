"use client";

import { useState, useEffect } from "react";

interface ScenarioDefinition {
  id: string; name: string; description: string; category: string;
  parameters: { name: string; label: string; type: string; default_value: number; min?: number; max?: number }[];
}
interface HoldingImpact { ticker: string; current_value: number; projected_value: number; impact_pct: number; impact_amount: number; sector: string; sensitivity: string; }
interface SectorImpactResult { sector: string; weight_pct: number; impact_pct: number; impact_amount: number; holdings_affected: number; }
interface StressScore { score: number; rating: string; explanation: string; }
interface RecoveryEstimate { estimated_days: number; confidence: number; factors: string[]; }
interface DiversificationEffectiveness { pre_stress_score: number; post_stress_score: number; cushion_pct: number; effective: boolean; explanation: string; }
interface SimulationResult {
  data_quality: string; assumptions: string[];
  scenario: ScenarioDefinition; parameter_values: Record<string, number>;
  portfolio_impact_pct: number; portfolio_impact_amount: number; expected_drawdown_pct: number;
  holdings_impacts: HoldingImpact[]; sector_impacts: SectorImpactResult[];
  stress_score: StressScore; recovery: RecoveryEstimate; diversification: DiversificationEffectiveness;
  worst_affected: string[]; least_affected: string[];
}

const STRESS_COLORS: Record<string, string> = { RESILIENT: "text-emerald-400", MODERATE: "text-amber-400", VULNERABLE: "text-orange-400", CRITICAL: "text-red-400" };
const STRESS_BG: Record<string, string> = { RESILIENT: "bg-emerald-500", MODERATE: "bg-amber-500", VULNERABLE: "bg-orange-500", CRITICAL: "bg-red-500" };
const SENSITIVITY_COLORS: Record<string, string> = { high: "text-red-400", medium: "text-amber-400", low: "text-emerald-400" };
const CATEGORY_ICONS: Record<string, string> = { market: "📉", macro: "🌍", sector: "🏭", event: "⚡" };

export default function RiskSimulatorPage() {
  const [scenarios, setScenarios] = useState<ScenarioDefinition[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [params, setParams] = useState<Record<string, number>>({});
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/risk-simulator").then(r => r.json()).then(d => {
      if (d.scenarios) { setScenarios(d.scenarios); if (d.scenarios.length > 0) selectScenario(d.scenarios[0]); }
    }).catch(() => {});
  }, []);

  function selectScenario(s: ScenarioDefinition) {
    setSelected(s.id);
    const defaults: Record<string, number> = {};
    for (const p of s.parameters) defaults[p.name] = p.default_value;
    setParams(defaults);
    setResult(null);
  }

  async function simulate() {
    if (!selected) return;
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ scenario: selected });
      for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
      const res = await fetch(`/api/risk-simulator?${qs}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Failed (${res.status})`);
      setResult(await res.json());
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }

  const activeScenario = scenarios.find(s => s.id === selected);

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Portfolio Risk Simulator</h1>
      <p className="text-sm text-slate-400 mb-6">"What happens if…" — scenario analysis using your actual portfolio.</p>

      {/* Scenario Selection */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {scenarios.map(s => (
          <button key={s.id} onClick={() => selectScenario(s)}
            className={`p-3 rounded-xl border text-left transition-all ${
              selected === s.id
                ? "bg-gold-500/10 border-gold-500/30 text-gold-500"
                : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700 text-slate-600 dark:text-slate-300 hover:border-gold-500/30"
            }`}>
            <span className="text-lg">{CATEGORY_ICONS[s.category] ?? "📊"}</span>
            <div className="text-sm font-medium mt-1">{s.name}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{s.description}</div>
          </button>
        ))}
      </div>

      {/* Parameters */}
      {activeScenario && (
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 mb-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Scenario Parameters</h3>
          <div className="flex flex-wrap items-end gap-4">
            {activeScenario.parameters.map(p => (
              <div key={p.name}>
                <label className="text-xs text-slate-400 block mb-1">{p.label}</label>
                <input type="number" value={params[p.name] ?? p.default_value}
                  onChange={e => setParams({ ...params, [p.name]: Number(e.target.value) })}
                  min={p.min} max={p.max}
                  className="w-32 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-lg text-sm" />
              </div>
            ))}
            <button onClick={simulate} disabled={loading}
              className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-xl text-sm disabled:opacity-50 transition-colors">
              {loading ? "Simulating…" : "Run Simulation"}
            </button>
          </div>
        </div>
      )}

      {error && <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>}
      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />Simulating scenario…
        </div>
      )}

      {result && !loading && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
            <p className="text-sm font-semibold">Scenario estimate — not a prediction</p>
            {result.assumptions?.map((a, i) => <p key={i} className="text-xs mt-1">• {a}</p>)}
          </div>
          {/* Impact Overview */}
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
              <div className="text-xs text-slate-400 mb-1">Portfolio Impact</div>
              <div className={`text-2xl font-bold ${result.portfolio_impact_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {result.portfolio_impact_pct >= 0 ? "+" : ""}{result.portfolio_impact_pct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500">₹{Math.abs(result.portfolio_impact_amount).toLocaleString("en-IN")}</div>
            </div>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
              <div className="text-xs text-slate-400 mb-1">Max Drawdown</div>
              <div className="text-2xl font-bold text-red-400">{result.expected_drawdown_pct.toFixed(1)}%</div>
            </div>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
              <div className="text-xs text-slate-400 mb-1">Stress Score</div>
              <div className={`text-2xl font-bold ${STRESS_COLORS[result.stress_score.rating]}`}>{result.stress_score.score}</div>
              <div className={`text-xs font-bold ${STRESS_COLORS[result.stress_score.rating]}`}>{result.stress_score.rating}</div>
            </div>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
              <div className="text-xs text-slate-400 mb-1">Recovery Est.</div>
              <div className="text-2xl font-bold text-blue-400">{result.recovery.estimated_days}d</div>
              <div className="text-xs text-slate-500">{result.recovery.confidence}% conf</div>
            </div>
          </div>

          {/* Stress Explanation */}
          <div className="p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
            <p className="text-sm text-slate-300">{result.stress_score.explanation}</p>
          </div>

          {/* Sector Impact */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Sector Impact</h3>
            <div className="space-y-2">
              {result.sector_impacts.map(s => (
                <div key={s.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="font-medium text-navy-950 dark:text-white">{s.sector}</span>
                      <span className="text-xs text-slate-400 ml-2">{s.weight_pct.toFixed(0)}% of portfolio</span>
                    </div>
                    <span className={`font-bold ${s.impact_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {s.impact_pct >= 0 ? "+" : ""}{s.impact_pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div className={`h-2 rounded-full ${s.impact_pct >= 0 ? "bg-emerald-500" : "bg-red-500"}`}
                      style={{ width: `${Math.min(Math.abs(s.impact_pct) * 2, 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Holdings Impact Table */}
          <div>
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Holdings Impact</h3>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Ticker</th>
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Sector</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Current</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Projected</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Impact</th>
                  <th className="text-center px-4 py-2.5 text-xs text-slate-400 font-medium">Sensitivity</th>
                </tr></thead>
                <tbody>
                  {result.holdings_impacts.map(h => (
                    <tr key={h.ticker} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0">
                      <td className="px-4 py-2.5 font-medium text-navy-950 dark:text-white">{h.ticker}</td>
                      <td className="px-4 py-2.5 text-slate-400">{h.sector}</td>
                      <td className="px-4 py-2.5 text-right text-slate-300">₹{h.current_value.toLocaleString("en-IN")}</td>
                      <td className="px-4 py-2.5 text-right text-slate-300">₹{Math.round(h.projected_value).toLocaleString("en-IN")}</td>
                      <td className={`px-4 py-2.5 text-right font-medium ${h.impact_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {h.impact_pct >= 0 ? "+" : ""}{h.impact_pct.toFixed(1)}%
                      </td>
                      <td className={`px-4 py-2.5 text-center text-xs font-bold ${SENSITIVITY_COLORS[h.sensitivity]}`}>
                        {h.sensitivity.toUpperCase()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Diversification Effectiveness */}
          <div className="p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-2">Diversification Effectiveness</h3>
            <div className="grid sm:grid-cols-3 gap-3 mb-3">
              <div className="text-center">
                <div className="text-xs text-slate-400">Pre-Stress Score</div>
                <div className="text-lg font-bold text-blue-400">{result.diversification.pre_stress_score}</div>
              </div>
              <div className="text-center">
                <div className="text-xs text-slate-400">Post-Stress Score</div>
                <div className="text-lg font-bold text-slate-300">{result.diversification.post_stress_score}</div>
              </div>
              <div className="text-center">
                <div className="text-xs text-slate-400">Cushion</div>
                <div className={`text-lg font-bold ${result.diversification.effective ? "text-emerald-400" : "text-red-400"}`}>
                  {result.diversification.cushion_pct.toFixed(1)}%
                </div>
              </div>
            </div>
            <p className="text-sm text-slate-300">{result.diversification.explanation}</p>
          </div>

          {/* Recovery */}
          {result.recovery.factors.length > 0 && (
            <div className="p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-2">Recovery Factors</h3>
              <ul className="space-y-1">
                {result.recovery.factors.map((f, i) => <li key={i} className="text-xs text-slate-400">• {f}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
