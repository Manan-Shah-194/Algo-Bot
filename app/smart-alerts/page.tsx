"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

type SmartAlertPriority = "critical" | "high" | "medium" | "low";
interface SmartAlert {
  id: string; category: string; priority: SmartAlertPriority; title: string;
  message: string; reason: string; affected_tickers: string[];
  suggested_action: string; confidence: number; created_at: string; read: boolean;
}
interface SmartAlertSummary {
  total: number; by_priority: Record<SmartAlertPriority, number>;
  by_category: Record<string, number>; critical_count: number; unread_count: number;
}
interface SmartAlertResponse { alerts: SmartAlert[]; summary: SmartAlertSummary; generated_at: string; }

const PRIORITY_COLORS: Record<string, string> = {
  critical: "border-l-red-500 bg-red-500/5",
  high: "border-l-orange-500 bg-orange-500/5",
  medium: "border-l-amber-500 bg-amber-500/5",
  low: "border-l-slate-500 bg-slate-500/5",
};
const PRIORITY_BADGE: Record<string, string> = {
  critical: "bg-red-500 text-white",
  high: "bg-orange-500 text-white",
  medium: "bg-amber-500 text-navy-950",
  low: "bg-slate-600 text-white",
};
const CATEGORY_LABELS: Record<string, string> = {
  recommendation_change: "Rec Change", confidence_shift: "Confidence", fundamental_deterioration: "Fundamentals",
  valuation_opportunity: "Valuation", sector_rotation: "Sector", risk_increase: "Risk",
  diversification_warning: "Diversification", earnings_event: "Earnings", macro_impact: "Macro",
  unusual_opportunity: "Opportunity",
};

export default function SmartAlertsPage() {
  const [data, setData] = useState<SmartAlertResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/smart-alerts");
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Failed (${res.status})`);
        setData(await res.json());
      } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Smart Alerts</h1>
      <div className="text-center py-12 text-slate-400">
        <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
        Scanning for intelligent alerts…
      </div>
    </main>
  );

  if (error || !data) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Smart Alerts</h1>
      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error || "No data"}</div>
    </main>
  );

  const filteredAlerts = filter === "all" ? data.alerts : data.alerts.filter(a => a.priority === filter || a.category === filter);
  const categories = Object.keys(data.summary.by_category);

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Smart Alerts</h1>
      <p className="text-sm text-slate-400 mb-6">AI-detected investment events — recommendation changes, risk shifts, opportunities, and more.</p>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-3 text-center">
          <div className="text-xs text-slate-400">Total</div>
          <div className="text-2xl font-bold text-navy-950 dark:text-white">{data.summary.total}</div>
        </div>
        {(["critical", "high", "medium", "low"] as const).map(p => (
          <button key={p} onClick={() => setFilter(filter === p ? "all" : p)}
            className={`rounded-xl border p-3 text-center transition-all ${
              filter === p ? "border-gold-500/50 bg-gold-500/10" : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700"
            }`}>
            <div className="text-xs text-slate-400 capitalize">{p}</div>
            <div className={`text-2xl font-bold ${p === "critical" ? "text-red-400" : p === "high" ? "text-orange-400" : p === "medium" ? "text-amber-400" : "text-slate-400"}`}>
              {data.summary.by_priority[p]}
            </div>
          </button>
        ))}
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        <button onClick={() => setFilter("all")}
          className={`text-xs px-3 py-1.5 rounded-full transition-colors ${filter === "all" ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
          All
        </button>
        {categories.map(c => (
          <button key={c} onClick={() => setFilter(filter === c ? "all" : c)}
            className={`text-xs px-3 py-1.5 rounded-full transition-colors ${filter === c ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
            {CATEGORY_LABELS[c] ?? c} ({data.summary.by_category[c]})
          </button>
        ))}
      </div>

      {/* Alerts List */}
      <div className="space-y-3">
        {filteredAlerts.length === 0 && (
          <div className="text-center py-8 text-slate-400">No alerts matching this filter.</div>
        )}
        {filteredAlerts.map(alert => (
          <div key={alert.id} className={`rounded-xl border border-slate-200 dark:border-navy-700 border-l-4 p-4 ${PRIORITY_COLORS[alert.priority]}`}>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${PRIORITY_BADGE[alert.priority]}`}>{alert.priority}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-navy-700 text-slate-300">{CATEGORY_LABELS[alert.category] ?? alert.category}</span>
                  <span className="text-[10px] text-slate-500 ml-auto">{alert.confidence}% conf</span>
                </div>
                <h4 className="text-sm font-semibold text-navy-950 dark:text-white mb-1">{alert.title}</h4>
                <p className="text-xs text-slate-400 mb-2">{alert.message}</p>

                {alert.affected_tickers.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {alert.affected_tickers.map(t => (
                      <Link key={t} href={`/stock/${t}`}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-navy-700 text-gold-400 hover:bg-navy-600">{t}</Link>
                    ))}
                  </div>
                )}

                <div className="p-2 rounded-lg bg-navy-900/50 border border-navy-700">
                  <div className="text-[10px] text-slate-500 uppercase mb-0.5">Suggested Action</div>
                  <p className="text-xs text-slate-300">{alert.suggested_action}</p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
