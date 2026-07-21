"use client";

import { useState } from "react";
import Link from "next/link";
import { formatINR } from "@/lib/format";

interface RebalanceAction {
  ticker: string;
  action: "BUY" | "SELL" | "REDUCE" | "HOLD" | "REPLACE";
  current_weight_pct: number;
  target_weight_pct: number;
  current_value: number;
  delta_value: number;
  delta_shares: number;
  conviction: number;
  confidence: number;
  reasons: string[];
  replacement?: string;
}

interface SectorAdjustment {
  sector: string;
  current_pct: number;
  target_pct: number;
  status: "overweight" | "underweight" | "balanced";
  adjustment_pct: number;
  affected_tickers: string[];
}

interface RebalancePlan {
  portfolio_score: number;
  actions: RebalanceAction[];
  sector_adjustments: SectorAdjustment[];
  diversification: { current_score: number; projected_score: number; improvement: number; current_hhi: number; projected_hhi: number };
  risk: { current_risk_score: number; projected_risk_score: number; improvement: number; current_high_risk_count: number; projected_high_risk_count: number };
  confidence: { current_avg_score: number; projected_avg_score: number; improvement: number };
  cash_allocation: { current_cash: number; suggested_deployment: number; deployment_targets: { ticker: string; amount: number; reason: string }[]; retain_cash: number; retain_reason: string } | null;
  explanation: string[];
  generated_at: string;
}

const ACTION_COLORS: Record<string, string> = {
  BUY: "bg-emerald-600 text-white",
  SELL: "bg-red-600 text-white",
  REDUCE: "bg-orange-500 text-white",
  HOLD: "bg-slate-500 text-white",
  REPLACE: "bg-purple-600 text-white",
};

const SECTOR_STATUS_COLORS: Record<string, string> = {
  overweight: "text-red-400",
  underweight: "text-amber-400",
  balanced: "text-emerald-400",
};

function scoreColor(score: number): string {
  if (score >= 70) return "text-emerald-500 dark:text-emerald-400";
  if (score >= 50) return "text-amber-500 dark:text-amber-400";
  return "text-red-500 dark:text-red-400";
}

export default function RebalancePage() {
  const [plan, setPlan] = useState<RebalancePlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cash, setCash] = useState("");
  const [maxPos, setMaxPos] = useState("15");
  const [maxSector, setMaxSector] = useState("30");

  async function runRebalance() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (cash) params.set("cash", cash);
      if (maxPos) params.set("max_position", maxPos);
      if (maxSector) params.set("max_sector", maxSector);
      const res = await fetch(`/api/rebalance?${params}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Rebalancing failed (${res.status})`);
      }
      setPlan(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const buys = plan?.actions.filter(a => a.action === "BUY") ?? [];
  const sells = plan?.actions.filter(a => a.action === "SELL" || a.action === "REPLACE") ?? [];
  const reduces = plan?.actions.filter(a => a.action === "REDUCE") ?? [];
  const holds = plan?.actions.filter(a => a.action === "HOLD") ?? [];

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Portfolio Rebalancing</h1>
      <p className="text-sm text-slate-400 mb-6">
        AI-driven allocation optimization using existing recommendation, risk, and opportunity data.
      </p>

      {/* Controls */}
      <div className="flex flex-wrap items-end gap-3 mb-6 p-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Available Cash (₹)</label>
          <input type="number" value={cash} onChange={e => setCash(e.target.value)} placeholder="0"
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-lg w-32 text-sm" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Max Position %</label>
          <input type="number" value={maxPos} onChange={e => setMaxPos(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-lg w-20 text-sm" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Max Sector %</label>
          <input type="number" value={maxSector} onChange={e => setMaxSector(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-lg w-20 text-sm" />
        </div>
        <button onClick={runRebalance} disabled={loading}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50 transition-colors">
          {loading ? "Analysing…" : "Generate Plan"}
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Analysing portfolio and running optimization… This may take a minute.
        </div>
      )}

      {plan && !loading && (
        <div className="space-y-6">
          {/* Portfolio Score & Improvements */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <ScoreCard label="Portfolio Score" value={plan.portfolio_score} suffix="/100" color={scoreColor(plan.portfolio_score)} />
            <ImprovementCard label="Diversification" current={plan.diversification.current_score} projected={plan.diversification.projected_score} />
            <ImprovementCard label="Risk Score" current={plan.risk.current_risk_score} projected={plan.risk.projected_risk_score} invert />
            <ImprovementCard label="Avg Conviction" current={plan.confidence.current_avg_score} projected={plan.confidence.projected_avg_score} />
          </div>

          {/* Explanation */}
          <div className="p-4 rounded-xl bg-navy-800/50 border border-navy-700">
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-2">Plan Summary</h3>
            <ul className="space-y-1">
              {plan.explanation.map((line, i) => (
                <li key={i} className="text-sm text-slate-300">{line}</li>
              ))}
            </ul>
          </div>

          {/* Actions */}
          {sells.length > 0 && <ActionGroup title="Exit / Replace" actions={sells} />}
          {reduces.length > 0 && <ActionGroup title="Reduce" actions={reduces} />}
          {buys.length > 0 && <ActionGroup title="Buy / Add" actions={buys} />}
          {holds.length > 0 && <ActionGroup title="Hold" actions={holds} defaultCollapsed />}

          {/* Sector Adjustments */}
          {plan.sector_adjustments.filter(s => s.status !== "balanced").length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Sector Adjustments</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {plan.sector_adjustments.filter(s => s.status !== "balanced").map(s => (
                  <div key={s.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-navy-950 dark:text-white">{s.sector}</span>
                      <span className={`text-xs font-semibold ${SECTOR_STATUS_COLORS[s.status]}`}>
                        {s.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {s.current_pct.toFixed(1)}% → {s.target_pct.toFixed(1)}%
                      <span className="ml-2">({s.adjustment_pct > 0 ? "+" : ""}{s.adjustment_pct.toFixed(1)}%)</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{s.affected_tickers.join(", ")}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cash Allocation */}
          {plan.cash_allocation && plan.cash_allocation.suggested_deployment > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3">Cash Deployment</h3>
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="flex flex-wrap gap-4 text-sm mb-3">
                  <span className="text-slate-400">Available: <span className="text-white font-medium">{formatINR(plan.cash_allocation.current_cash)}</span></span>
                  <span className="text-slate-400">Deploy: <span className="text-emerald-400 font-medium">{formatINR(plan.cash_allocation.suggested_deployment)}</span></span>
                  <span className="text-slate-400">Retain: <span className="text-amber-400 font-medium">{formatINR(plan.cash_allocation.retain_cash)}</span></span>
                </div>
                <div className="space-y-2">
                  {plan.cash_allocation.deployment_targets.map(t => (
                    <div key={t.ticker} className="flex items-center justify-between text-sm">
                      <Link href={`/stock/${t.ticker}`} className="font-medium text-navy-950 dark:text-white hover:text-gold-500">{t.ticker}</Link>
                      <span className="text-slate-400">{t.reason}</span>
                      <span className="text-emerald-400 font-medium">{formatINR(t.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!loading && !plan && !error && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">Configure constraints and click Generate Plan.</p>
          <p className="text-sm">The engine will analyse your holdings using recommendation, risk, and opportunity signals.</p>
        </div>
      )}
    </main>
  );
}

function ScoreCard({ label, value, suffix, color }: { label: string; value: number; suffix: string; color: string }) {
  return (
    <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
      <div className="text-xs text-slate-400 mb-1">{label}</div>
      <div className={`text-2xl font-bold ${color}`}>{value}{suffix}</div>
    </div>
  );
}

function ImprovementCard({ label, current, projected, invert }: { label: string; current: number; projected: number; invert?: boolean }) {
  const diff = projected - current;
  const improved = invert ? diff < 0 : diff > 0;
  return (
    <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
      <div className="text-xs text-slate-400 mb-1">{label}</div>
      <div className="text-lg font-bold text-navy-950 dark:text-white">{current} → {projected}</div>
      {diff !== 0 && (
        <div className={`text-xs font-medium ${improved ? "text-emerald-400" : "text-red-400"}`}>
          {diff > 0 ? "+" : ""}{diff} {improved ? "improvement" : ""}
        </div>
      )}
    </div>
  );
}

function ActionGroup({ title, actions, defaultCollapsed }: { title: string; actions: RebalanceAction[]; defaultCollapsed?: boolean }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed ?? false);
  return (
    <div>
      <button onClick={() => setCollapsed(!collapsed)} className="flex items-center gap-2 mb-3 group">
        <h3 className="text-sm font-semibold text-slate-400 uppercase">{title} ({actions.length})</h3>
        <svg className={`w-3.5 h-3.5 text-slate-400 transition-transform ${collapsed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {!collapsed && (
        <div className="space-y-2">
          {actions.map(a => (
            <div key={a.ticker} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <Link href={`/stock/${a.ticker}`} className="font-bold text-lg text-navy-950 dark:text-white hover:text-gold-500">{a.ticker}</Link>
                <span className={`text-xs font-bold px-2.5 py-1 rounded ${ACTION_COLORS[a.action]}`}>{a.action}</span>
                <span className="text-xs text-slate-400">
                  {a.current_weight_pct.toFixed(1)}% → {a.target_weight_pct.toFixed(1)}%
                </span>
                {a.delta_value !== 0 && (
                  <span className={`text-sm font-medium ml-auto ${a.delta_value > 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {a.delta_value > 0 ? "+" : ""}{formatINR(a.delta_value)} ({a.delta_shares > 0 ? "+" : ""}{a.delta_shares} shares)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-slate-400">
                <span>Conviction: <span className={scoreColor(a.conviction)}>{a.conviction}</span></span>
                {a.replacement && <span className="text-purple-400">Replace with: {a.replacement}</span>}
              </div>
              <ul className="mt-2 space-y-0.5">
                {a.reasons.map((r, i) => <li key={i} className="text-xs text-slate-400">• {r}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
