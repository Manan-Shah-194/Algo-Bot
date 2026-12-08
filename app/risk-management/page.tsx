"use client";

import { useEffect, useState, useCallback } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";

type Tab = "metrics" | "sizing" | "recovery" | "stress";

const TABS: { key: Tab; label: string }[] = [
  { key: "metrics", label: "Risk Metrics" },
  { key: "sizing", label: "Position Sizing" },
  { key: "recovery", label: "Drawdown Recovery" },
  { key: "stress", label: "Stress Testing" },
];

function fmt(n: number, decimals = 2): string {
  return (n * 100).toFixed(decimals) + "%";
}

function fmtRatio(n: number): string {
  if (!isFinite(n)) return "N/A";
  return n.toFixed(2);
}

function fmtINR(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}

// ── Metrics Tab ───────────────────────────────────────────────────────

function MetricsTab() {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/risk-management?tab=metrics")
      .then((r) => r.json())
      .then(setMetrics)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton />;
  if (!metrics) return <p className="text-slate-400 text-center py-8">Failed to load metrics</p>;

  if (metrics.data_status === "insufficient_history") {
    return <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
      <p className="font-semibold">Risk metrics are not ready yet</p>
      <p className="text-sm mt-1">Only {metrics.snapshot_count ?? 0} portfolio snapshot(s) found. Capture at least 5 daily snapshots before VaR, Sharpe and drawdown metrics are displayed.</p>
    </div>;
  }

  const cards = [
    { label: "Value at Risk (95%)", value: fmt(metrics.var_95), desc: "Max expected daily loss at 95% confidence", color: metrics.var_95 < -0.02 ? "text-red-500" : "text-emerald-500" },
    { label: "CVaR (95%)", value: fmt(metrics.cvar_95), desc: "Expected loss in worst 5% of days", color: "text-red-500" },
    { label: "Sharpe Ratio", value: fmtRatio(metrics.sharpe), desc: "Risk-adjusted return (higher = better)", color: metrics.sharpe > 1 ? "text-emerald-500" : metrics.sharpe > 0 ? "text-amber-500" : "text-red-500" },
    { label: "Sortino Ratio", value: fmtRatio(metrics.sortino), desc: "Downside-adjusted return", color: metrics.sortino > 1 ? "text-emerald-500" : "text-amber-500" },
    { label: "Calmar Ratio", value: fmtRatio(metrics.calmar), desc: "Return relative to max drawdown", color: metrics.calmar > 1 ? "text-emerald-500" : "text-amber-500" },
    { label: "Max Drawdown", value: fmt(metrics.max_drawdown), desc: "Largest peak-to-trough decline", color: metrics.max_drawdown < -0.15 ? "text-red-500" : "text-amber-500" },
    { label: "Daily Volatility", value: fmt(metrics.daily_volatility), desc: "Standard deviation of daily returns", color: "text-slate-300" },
    { label: "Annualized Volatility", value: fmt(metrics.annualized_volatility), desc: "Annualized standard deviation", color: metrics.annualized_volatility > 0.25 ? "text-red-500" : "text-amber-500" },
  ];

  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <div key={c.label} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <p className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide">{c.label}</p>
          <p className={`text-2xl font-bold mt-1 ${c.color}`}>{c.value}</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{c.desc}</p>
        </div>
      ))}
    </div>
  );
}

// ── Sizing Tab ────────────────────────────────────────────────────────

function SizingTab() {
  const [ticker, setTicker] = useState("");
  const [accountValue, setAccountValue] = useState("100000");
  const [riskPct, setRiskPct] = useState("1");
  const [entryPrice, setEntryPrice] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function calculate() {
    if (!ticker.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        tab: "sizing",
        ticker: ticker.trim().toUpperCase(),
        account_value: accountValue,
        risk_pct: riskPct,
      });
      if (entryPrice) qs.set("entry_price", entryPrice);
      if (stopLoss) qs.set("stop_loss", stopLoss);
      const res = await fetch(`/api/risk-management?${qs}`);
      if (!res.ok) throw new Error("Failed to compute sizing");
      setResult(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-3">
        <div className="lg:col-span-2">
          <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. RELIANCE)"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-navy-950 dark:text-slate-100 text-sm" />
        </div>
        {[{ label: "Account value", value: accountValue, set: setAccountValue, placeholder: "₹ 100000" }, { label: "Risk / trade %", value: riskPct, set: setRiskPct, placeholder: "1" }, { label: "Entry (optional)", value: entryPrice, set: setEntryPrice, placeholder: "Latest quote" }, { label: "Stop-loss", value: stopLoss, set: setStopLoss, placeholder: "Entry × 95%" }].map((field) => (
          <label key={field.label} className="text-xs text-slate-400">
            {field.label}
            <input type="number" min="0" step="any" value={field.value} onChange={(e) => field.set(e.target.value)} placeholder={field.placeholder}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-navy-950 dark:text-slate-100 text-sm" />
          </label>
        ))}
      </div>
      <div className="flex justify-end mb-6">
        <button
          onClick={calculate}
          disabled={loading || !ticker.trim()}
          className="px-4 py-2 bg-navy-800 text-white rounded-lg text-sm font-medium hover:bg-navy-700 disabled:opacity-50"
        >
          {loading ? "Computing..." : "Calculate"}
        </button>
      </div>
      {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
      {result && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
            <div className="grid sm:grid-cols-4 gap-3">
              <div><p className="text-xs text-slate-400">Recommended quantity</p><p className="text-xl font-bold text-navy-950 dark:text-slate-100">{result.recommendedQuantity.toLocaleString("en-IN")}</p></div>
              <div><p className="text-xs text-slate-400">Position value</p><p className="text-xl font-bold text-navy-950 dark:text-slate-100">{fmtINR(result.positionValue)}</p></div>
              <div><p className="text-xs text-slate-400">Max loss at stop</p><p className="text-xl font-bold text-red-500">{fmtINR(result.maxLoss)}</p></div>
              <div><p className="text-xs text-slate-400">Allocation</p><p className="text-xl font-bold text-navy-950 dark:text-slate-100">{(result.allocationPct * 100).toFixed(2)}%</p></div>
            </div>
            <p className="text-xs text-slate-500 mt-3">Entry ₹{result.entryPrice?.toFixed(2) || "—"} · Stop ₹{result.stopLoss?.toFixed(2) || "—"} · Risk budget {fmtINR(result.riskBudget)}</p>
            {result.assumptions?.map((a: string) => <p key={a} className="text-xs text-amber-600 dark:text-amber-400 mt-1">⚠ {a}</p>)}
          </div>
          {[
            { label: "Kelly Criterion", value: (result.kellySize * 100).toFixed(1) + "%", desc: "Mathematically optimal — aggressive" },
            { label: "Half Kelly (Recommended)", value: (result.halfKellySize * 100).toFixed(1) + "%", desc: "Conservative Kelly — safer for real use" },
            { label: "Volatility-Based", value: (result.volatilityBasedSize * 100).toFixed(1) + "%", desc: "Size inversely proportional to stock volatility" },
            { label: "Risk Parity", value: (result.riskParitySize * 100).toFixed(1) + "%", desc: "Equal risk contribution per holding" },
          ].map((c) => (
            <div key={c.label} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
              <p className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide">{c.label}</p>
              <p className="text-2xl font-bold text-navy-950 dark:text-slate-100 mt-1">{c.value}</p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{c.desc}</p>
            </div>
          ))}
          <div className="sm:col-span-2 bg-gold-500/10 border border-gold-500/30 rounded-xl p-4">
            <p className="text-sm font-medium text-navy-950 dark:text-gold-400">
              Recommended: Allocate {(result.recommended * 100).toFixed(1)}% of portfolio to {result.ticker}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Theoretical models are capped at 5%; quantity above is based on your account risk and stop-loss.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Recovery Tab ──────────────────────────────────────────────────────

function RecoveryTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/risk-management?tab=recovery")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton />;
  if (!data) return <p className="text-slate-400 text-center py-8">Failed to load recovery data</p>;

  if (data.data_status === "no_history") {
    return <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
      <p className="font-semibold">Drawdown history is not available yet</p>
      <p className="text-sm mt-1">Capture a portfolio snapshot first. Without portfolio history, current drawdown and recovery numbers cannot be calculated.</p>
    </div>;
  }

  return (
    <div>
      {/* Current Status */}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <p className="text-xs text-slate-400 uppercase">Current Drawdown</p>
          <p className={`text-2xl font-bold mt-1 ${data.current_drawdown_pct < -5 ? "text-red-500" : data.current_drawdown_pct < 0 ? "text-amber-500" : "text-emerald-500"}`}>
            {data.current_drawdown_pct.toFixed(2)}%
          </p>
        </div>
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <p className="text-xs text-slate-400 uppercase">Peak Value</p>
          <p className="text-2xl font-bold text-navy-950 dark:text-slate-100 mt-1">{fmtINR(data.peak_value)}</p>
        </div>
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
          <p className="text-xs text-slate-400 uppercase">Max Historical DD</p>
          <p className="text-red-500 text-2xl font-bold mt-1">{data.max_historical_drawdown_pct.toFixed(2)}%</p>
        </div>
      </div>

      {/* Current Recovery Scenarios */}
      {data.current_drawdown_pct < 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-navy-950 dark:text-slate-100 mb-3">Recovery from Current Drawdown ({data.current_drawdown_pct.toFixed(1)}%)</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            {data.scenarios.map((s: any) => (
              <div key={s.label} className="bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-700 p-3">
                <p className="text-xs text-slate-400 uppercase">{s.label} ({s.annual_return_pct}% annual)</p>
                <p className="text-lg font-bold text-navy-950 dark:text-slate-100 mt-1">{s.days_to_recovery} days</p>
                <p className="text-xs text-slate-400">~{s.months_to_recovery} months</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preset Drawdown Scenarios */}
      <h3 className="text-sm font-semibold text-navy-950 dark:text-slate-100 mb-3">Recovery Time by Drawdown Level</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-navy-700">
              <th className="text-left py-2 text-slate-400 font-medium">Drawdown</th>
              <th className="text-center py-2 text-slate-400 font-medium">Pessimistic (8%)</th>
              <th className="text-center py-2 text-slate-400 font-medium">Base (12%)</th>
              <th className="text-center py-2 text-slate-400 font-medium">Optimistic (18%)</th>
            </tr>
          </thead>
          <tbody>
            {data.presets.map((p: any) => (
              <tr key={p.drawdown_pct} className="border-b border-slate-100 dark:border-navy-800">
                <td className="py-2 font-medium text-red-500">{p.drawdown_pct}%</td>
                {p.scenarios.map((s: any) => (
                  <td key={s.label} className="py-2 text-center text-navy-950 dark:text-slate-200">
                    {s.months_to_recovery} mo ({s.days_to_recovery}d)
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Stress Tab ────────────────────────────────────────────────────────

function StressTab() {
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/risk-management?tab=stress")
      .then((r) => r.json())
      .then((d) => setScenarios(d.scenarios || []))
      .catch(() => {});
  }, []);

  async function runScenario(id: string) {
    setSelected(id);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/risk-management?tab=stress&scenario=${id}`);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Stress test failed");
      setResult(payload);
    } catch (e: any) { setError(e.message || "Stress test failed"); }
    setLoading(false);
  }

  const CATEGORY_COLORS: Record<string, string> = {
    market: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    macro: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    sector: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
    event: "bg-red-500/10 text-red-600 dark:text-red-400",
  };

  return (
    <div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
        {scenarios.map((s: any) => (
          <button
            key={s.id}
            onClick={() => runScenario(s.id)}
            className={`text-left p-3 rounded-xl border transition-colors ${
              selected === s.id
                ? "border-navy-600 bg-navy-800/10 dark:bg-navy-800/30"
                : "border-slate-200 dark:border-navy-700 hover:border-slate-300 dark:hover:border-navy-600"
            } bg-white dark:bg-navy-900`}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${CATEGORY_COLORS[s.category] || ""}`}>
                {s.category}
              </span>
            </div>
            <p className="text-sm font-medium text-navy-950 dark:text-slate-100">{s.name}</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{s.description}</p>
          </button>
        ))}
      </div>

      {loading && <Skeleton />}
      {error && <p className="mb-4 text-sm text-red-500">{error}</p>}

      {result && !loading && (
        <div>
          <div className="mb-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
            <p className="text-sm font-semibold">Scenario estimate — not a prediction</p>
            {result.assumptions?.map((a: string) => <p key={a} className="text-xs mt-1">• {a}</p>)}
          </div>
          <div className="grid sm:grid-cols-3 gap-4 mb-4">
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
              <p className="text-xs text-slate-400 uppercase">Portfolio Impact</p>
              <p className={`text-2xl font-bold mt-1 ${result.portfolio_impact_pct < 0 ? "text-red-500" : "text-emerald-500"}`}>
                {result.portfolio_impact_pct > 0 ? "+" : ""}{result.portfolio_impact_pct}%
              </p>
              <p className="text-xs text-slate-400">{fmtINR(result.portfolio_impact_amount)}</p>
            </div>
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
              <p className="text-xs text-slate-400 uppercase">Stress Score</p>
              <p className={`text-2xl font-bold mt-1 ${
                result.stress_score.rating === "CRITICAL" ? "text-red-500" :
                result.stress_score.rating === "VULNERABLE" ? "text-amber-500" :
                result.stress_score.rating === "MODERATE" ? "text-blue-500" : "text-emerald-500"
              }`}>
                {result.stress_score.score}/100
              </p>
              <p className="text-xs text-slate-400">{result.stress_score.rating}</p>
            </div>
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
              <p className="text-xs text-slate-400 uppercase">Recovery Estimate</p>
              <p className="text-2xl font-bold text-navy-950 dark:text-slate-100 mt-1">~{result.recovery.estimated_days} days</p>
              <p className="text-xs text-slate-400">{result.stress_score.explanation}</p>
            </div>
          </div>

          {/* Holdings Impact Table */}
          {result.holdings_impacts?.length > 0 && (
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4 overflow-x-auto">
              <h4 className="text-sm font-semibold text-navy-950 dark:text-slate-100 mb-3">Holdings Impact</h4>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-navy-700 text-slate-400 text-xs">
                    <th className="text-left py-2">Ticker</th>
                    <th className="text-left py-2">Sector</th>
                    <th className="text-right py-2">Current</th>
                    <th className="text-right py-2">Impact</th>
                    <th className="text-right py-2">Projected</th>
                    <th className="text-center py-2">Sensitivity</th>
                  </tr>
                </thead>
                <tbody>
                  {result.holdings_impacts.map((h: any) => (
                    <tr key={h.ticker} className="border-b border-slate-100 dark:border-navy-800">
                      <td className="py-2 font-medium text-navy-950 dark:text-slate-100">{h.ticker}</td>
                      <td className="py-2 text-slate-500">{h.sector}</td>
                      <td className="py-2 text-right">{fmtINR(h.current_value)}</td>
                      <td className={`py-2 text-right font-medium ${h.impact_pct < 0 ? "text-red-500" : "text-emerald-500"}`}>
                        {h.impact_pct > 0 ? "+" : ""}{h.impact_pct}%
                      </td>
                      <td className="py-2 text-right">{fmtINR(h.projected_value)}</td>
                      <td className="py-2 text-center">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${
                          h.sensitivity === "high" ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400" :
                          h.sensitivity === "medium" ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400" :
                          "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                        }`}>
                          {h.sensitivity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Shared ────────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4 animate-pulse">
          <div className="h-3 w-20 bg-slate-200 dark:bg-navy-700 rounded mb-2" />
          <div className="h-7 w-16 bg-slate-200 dark:bg-navy-700 rounded" />
        </div>
      ))}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────

export default function RiskManagementPage() {
  const [tab, setTab] = useState<Tab>("metrics");

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-sans">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-slate-100 mb-6">Risk Management</h1>

      <div className="flex gap-1 mb-6 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.key
                ? "bg-navy-800 text-white"
                : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "metrics" && <MetricsTab />}
      {tab === "sizing" && <SizingTab />}
      {tab === "recovery" && <RecoveryTab />}
      {tab === "stress" && <StressTab />}
    </main>
  );
}
