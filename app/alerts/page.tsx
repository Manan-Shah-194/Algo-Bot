"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import TickerAutocomplete from "@/components/TickerAutocomplete";

/* ── Types ── */
type AlertCategory = "technical" | "recommendation" | "portfolio";
type AlertPriority = "critical" | "warning" | "info";

interface AlertRule {
  id: string; ticker: string | null; category: AlertCategory; condition: string;
  threshold: number; cooldown_hours: number; enabled: boolean; created_at: string; last_triggered: string | null;
}

interface AlertEvent {
  id: string; rule_id: string | null; ticker: string; category: AlertCategory;
  priority: AlertPriority; title: string; description: string; triggered_value: number | null;
  threshold: number | null; suggested_action: string; timestamp: string; read: boolean; acknowledged: boolean;
}

/* ── Constants ── */
const PRIORITY_DOT: Record<AlertPriority, string> = { critical: "bg-red-500", warning: "bg-amber-500", info: "bg-blue-500" };
const PRIORITY_BORDER: Record<AlertPriority, string> = { critical: "border-l-red-500", warning: "border-l-amber-500", info: "border-l-blue-500" };
const CATEGORY_BADGE: Record<AlertCategory, string> = { technical: "bg-blue-500/20 text-blue-400", recommendation: "bg-purple-500/20 text-purple-400", portfolio: "bg-emerald-500/20 text-emerald-400" };

const CONDITIONS_BY_CATEGORY: Record<AlertCategory, { value: string; label: string }[]> = {
  technical: [
    { value: "price_above", label: "Price Above" }, { value: "price_below", label: "Price Below" },
    { value: "rsi_above", label: "RSI Above" }, { value: "rsi_below", label: "RSI Below" },
    { value: "daily_drop", label: "Daily Drop %" }, { value: "volume_surge", label: "Volume Surge" },
  ],
  recommendation: [
    { value: "call_change", label: "Call Change" }, { value: "confidence_drop", label: "Confidence Drop" },
  ],
  portfolio: [
    { value: "concentration_high", label: "Concentration High" }, { value: "risk_alert", label: "Risk Alert" },
  ],
};

const COOLDOWNS = [
  { value: 1, label: "1 hour" }, { value: 6, label: "6 hours" }, { value: 12, label: "12 hours" },
  { value: 24, label: "1 day" }, { value: 72, label: "3 days" }, { value: 168, label: "1 week" },
];

function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/* ── Component ── */
export default function AlertsPage() {
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [catFilter, setCatFilter] = useState<string>("all");
  const [prioFilter, setPrioFilter] = useState<string>("all");
  const [rulesOpen, setRulesOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // New rule form
  const [formTicker, setFormTicker] = useState("");
  const [formCategory, setFormCategory] = useState<AlertCategory>("technical");
  const [formCondition, setFormCondition] = useState("price_above");
  const [formThreshold, setFormThreshold] = useState<number>(0);
  const [formCooldown, setFormCooldown] = useState<number>(24);
  const [formEnabled, setFormEnabled] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [feedRes, rulesRes] = await Promise.all([
        fetch("/api/alerts?action=feed"),
        fetch("/api/alerts?action=rules"),
      ]);
      if (feedRes.ok) { const d = await feedRes.json(); setEvents(d.events ?? []); }
      if (rulesRes.ok) { const d = await rulesRes.json(); setRules(d.rules ?? []); }
    } catch { /* silent */ }
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Reset condition when category changes
  useEffect(() => {
    setFormCondition(CONDITIONS_BY_CATEGORY[formCategory][0].value);
  }, [formCategory]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await fetch("/api/alerts?action=generate", { method: "POST" });
      await fetchData();
    } catch { /* silent */ }
    setGenerating(false);
  };

  const handleCreateRule = async () => {
    await fetch("/api/alerts?action=create-rule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticker: formTicker.trim() || null,
        category: formCategory,
        condition: formCondition,
        threshold: formThreshold,
        cooldown_hours: formCooldown,
        enabled: formEnabled,
      }),
    });
    setShowForm(false);
    setFormTicker("");
    setFormThreshold(0);
    await fetchData();
  };

  const handleDeleteRule = async (id: string) => {
    await fetch(`/api/alerts?action=delete-rule&id=${id}`, { method: "DELETE" });
    await fetchData();
  };

  const handleToggleRule = async (rule: AlertRule) => {
    await fetch(`/api/alerts?action=update-rule&id=${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    await fetchData();
  };

  const handleAck = async (id: string) => {
    await fetch(`/api/alerts?action=acknowledge&id=${id}`, { method: "POST" });
    setEvents(prev => prev.map(e => e.id === id ? { ...e, acknowledged: true, read: true } : e));
  };

  // Counts
  const unreadCritical = events.filter(e => !e.read && e.priority === "critical").length;
  const unreadWarning = events.filter(e => !e.read && e.priority === "warning").length;
  const unreadInfo = events.filter(e => !e.read && e.priority === "info").length;

  // Filtered events
  const filtered = events.filter(e => {
    if (catFilter !== "all" && e.category !== catFilter) return false;
    if (prioFilter !== "all" && e.priority !== prioFilter) return false;
    return true;
  });

  if (loading) return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Alerts</h1>
      <div className="text-center py-12 text-slate-400">
        <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
        Loading alerts...
      </div>
    </main>
  );

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Alerts</h1>
        <button onClick={handleGenerate} disabled={generating}
          className="px-4 py-2 rounded-lg bg-gold-500 text-navy-950 text-sm font-semibold hover:bg-gold-400 disabled:opacity-50 transition-colors">
          {generating ? "Scanning..." : "Generate Alerts"}
        </button>
      </div>
      <p className="text-sm text-slate-400 mb-6">Unified alert system -- rule-based and AI-generated alerts for your portfolio.</p>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
          <div className="text-xs text-slate-400 mb-1">Critical</div>
          <div className="text-3xl font-bold text-red-400">{unreadCritical}</div>
          <div className="text-[10px] text-slate-500">unread</div>
        </div>
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
          <div className="text-xs text-slate-400 mb-1">Warnings</div>
          <div className="text-3xl font-bold text-amber-400">{unreadWarning}</div>
          <div className="text-[10px] text-slate-500">unread</div>
        </div>
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4 text-center">
          <div className="text-xs text-slate-400 mb-1">Info</div>
          <div className="text-3xl font-bold text-blue-400">{unreadInfo}</div>
          <div className="text-[10px] text-slate-500">unread</div>
        </div>
      </div>

      {/* Alert Rules (collapsible) */}
      <div className="mb-6">
        <button onClick={() => setRulesOpen(!rulesOpen)}
          className="flex items-center gap-2 text-sm font-semibold text-navy-950 dark:text-white mb-3">
          <span className={`transition-transform ${rulesOpen ? "rotate-90" : ""}`}>&#9654;</span>
          Alert Rules ({rules.length})
        </button>

        {rulesOpen && (
          <div className="space-y-3">
            <button onClick={() => setShowForm(!showForm)}
              className="px-3 py-1.5 rounded-lg bg-navy-700 text-slate-200 text-xs hover:bg-navy-600 transition-colors">
              {showForm ? "Cancel" : "+ Add Rule"}
            </button>

            {showForm && (
              <div className="p-4 rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase block mb-1">Ticker (optional)</label>
                    <TickerAutocomplete value={formTicker} onChange={v => setFormTicker(v.toUpperCase())}
                      placeholder="e.g. RELIANCE" className="w-full px-3 py-2 rounded-lg bg-navy-900 border border-navy-700 text-white text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase block mb-1">Category</label>
                    <select value={formCategory} onChange={e => setFormCategory(e.target.value as AlertCategory)}
                      className="w-full px-3 py-2 rounded-lg bg-navy-900 border border-navy-700 text-white text-sm">
                      <option value="technical">Technical</option>
                      <option value="recommendation">Recommendation</option>
                      <option value="portfolio">Portfolio</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase block mb-1">Condition</label>
                    <select value={formCondition} onChange={e => setFormCondition(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-navy-900 border border-navy-700 text-white text-sm">
                      {CONDITIONS_BY_CATEGORY[formCategory].map(c => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase block mb-1">Threshold</label>
                    <input type="number" value={formThreshold} onChange={e => setFormThreshold(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-navy-900 border border-navy-700 text-white text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase block mb-1">Cooldown</label>
                    <select value={formCooldown} onChange={e => setFormCooldown(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-navy-900 border border-navy-700 text-white text-sm">
                      {COOLDOWNS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={formEnabled} onChange={e => setFormEnabled(e.target.checked)}
                        className="rounded" />
                      Enabled
                    </label>
                  </div>
                </div>
                <button onClick={handleCreateRule}
                  className="px-4 py-2 rounded-lg bg-gold-500 text-navy-950 text-sm font-semibold hover:bg-gold-400 transition-colors">
                  Create Rule
                </button>
              </div>
            )}

            {rules.length === 0 && !showForm && (
              <div className="text-sm text-slate-500 py-4">No rules configured yet.</div>
            )}

            {rules.map(rule => (
              <div key={rule.id} className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] px-2 py-0.5 rounded ${CATEGORY_BADGE[rule.category]}`}>{rule.category}</span>
                    {rule.ticker && <span className="text-[10px] px-2 py-0.5 rounded-full bg-navy-700 text-gold-400">{rule.ticker}</span>}
                    <span className="text-xs text-slate-300">{rule.condition.replace(/_/g, " ")} {rule.threshold}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    Cooldown: {rule.cooldown_hours}h
                    {rule.last_triggered && ` | Last: ${timeAgo(rule.last_triggered)}`}
                  </div>
                </div>
                <button onClick={() => handleToggleRule(rule)}
                  className={`text-[10px] px-2 py-1 rounded ${rule.enabled ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-600/20 text-slate-500"}`}>
                  {rule.enabled ? "ON" : "OFF"}
                </button>
                <button onClick={() => handleDeleteRule(rule.id)}
                  className="text-[10px] px-2 py-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30">
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(["all", "technical", "recommendation", "portfolio"] as const).map(c => (
          <button key={c} onClick={() => setCatFilter(c)}
            className={`text-xs px-3 py-1.5 rounded-full transition-colors ${catFilter === c ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
            {c === "all" ? "All" : c.charAt(0).toUpperCase() + c.slice(1)}
          </button>
        ))}
        <select value={prioFilter} onChange={e => setPrioFilter(e.target.value)}
          className="text-xs px-3 py-1.5 rounded-full bg-navy-800 text-slate-300 border-0 ml-auto">
          <option value="all">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>
      </div>

      {/* Alert Feed */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="text-center py-8 text-slate-400">
            No alerts found. Click &quot;Generate Alerts&quot; to scan your portfolio.
          </div>
        )}
        {filtered.map(evt => (
          <div key={evt.id}
            className={`rounded-xl border border-slate-200 dark:border-navy-700 border-l-4 p-4 transition-all ${PRIORITY_BORDER[evt.priority]} ${!evt.read ? "bg-white dark:bg-navy-800" : "bg-white/50 dark:bg-navy-800/50"}`}>
            <div className="flex items-start gap-3">
              <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ${PRIORITY_DOT[evt.priority]}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className={`text-[10px] px-2 py-0.5 rounded ${CATEGORY_BADGE[evt.category]}`}>{evt.category}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-navy-700 text-gold-400">{evt.ticker}</span>
                  {evt.triggered_value != null && evt.threshold != null && (
                    <span className="text-[10px] text-slate-500">{evt.triggered_value} / {evt.threshold}</span>
                  )}
                  <span className="text-[10px] text-slate-500 ml-auto">{timeAgo(evt.timestamp)}</span>
                </div>
                <h4 className={`text-sm mb-1 text-navy-950 dark:text-white ${!evt.read ? "font-bold" : "font-medium"}`}>{evt.title}</h4>
                <p className="text-xs text-slate-400 mb-2">{evt.description}</p>

                {evt.suggested_action && (
                  <div className="p-2 rounded-lg bg-navy-900/50 border border-navy-700 mb-2">
                    <div className="text-[10px] text-slate-500 uppercase mb-0.5">Suggested Action</div>
                    <p className="text-xs text-slate-300">{evt.suggested_action}</p>
                  </div>
                )}

                {!evt.acknowledged && (
                  <button onClick={() => handleAck(evt.id)}
                    className="text-[10px] px-3 py-1 rounded bg-navy-700 text-slate-300 hover:bg-navy-600 transition-colors">
                    Acknowledge
                  </button>
                )}
                {evt.acknowledged && (
                  <span className="text-[10px] text-emerald-500">Acknowledged</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
