"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

interface StrategyRule { field: string; operator: string; value: number; }
interface ConditionGroup { logic: "AND" | "OR"; rules: StrategyRule[]; }
interface SavedStrategy {
  id: number; name: string; description: string;
  rules: ConditionGroup[]; last_run_at: string | null;
  last_result_count: number | null; created_at: string; updated_at: string;
}
interface StrategyResult { ticker: string; name: string; price: number; matched_values: Record<string, number>; recommendation_action?: string; }
interface RunResult { strategy_id: number; strategy_name: string; matches: StrategyResult[]; total_scanned: number; ran_at: string; }

const RULE_FIELDS = [
  { value: "price", label: "Price", unit: "INR" },
  { value: "pe_trailing", label: "P/E Ratio", unit: "x" },
  { value: "price_to_book", label: "P/B Ratio", unit: "x" },
  { value: "market_cap", label: "Market Cap", unit: "Cr" },
  { value: "dividend_yield", label: "Dividend Yield", unit: "%" },
  { value: "revenue_growth", label: "Revenue Growth", unit: "%" },
  { value: "roe", label: "ROE", unit: "%" },
  { value: "debt_to_equity", label: "Debt/Equity", unit: "x" },
  { value: "eps_trailing", label: "EPS", unit: "INR" },
  { value: "rsi", label: "RSI", unit: "" },
  { value: "recommendation_score", label: "Rec Score", unit: "/100" },
  { value: "change_pct", label: "Day Change", unit: "%" },
  { value: "volume", label: "Volume", unit: "" },
];

const OPERATORS = [
  { value: "gt", label: ">" }, { value: "gte", label: ">=" },
  { value: "lt", label: "<" }, { value: "lte", label: "<=" },
  { value: "eq", label: "=" },
];

export default function StrategyBuilderView() {
  const [strategies, setStrategies] = useState<SavedStrategy[]>([]);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [editId, setEditId] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groups, setGroups] = useState<ConditionGroup[]>([{ logic: "AND", rules: [{ field: "pe_trailing", operator: "lt", value: 25 }] }]);

  useEffect(() => { loadStrategies(); }, []);

  async function loadStrategies() {
    const res = await fetch("/api/strategies");
    const data = await res.json();
    setStrategies(data.strategies ?? []);
    setLoading(false);
  }

  function addRule(gi: number) {
    const ng = [...groups];
    ng[gi].rules.push({ field: "price", operator: "gt", value: 0 });
    setGroups(ng);
  }

  function removeRule(gi: number, ri: number) {
    const ng = [...groups];
    ng[gi].rules.splice(ri, 1);
    if (ng[gi].rules.length === 0) ng.splice(gi, 1);
    setGroups(ng.length ? ng : [{ logic: "AND", rules: [{ field: "price", operator: "gt", value: 0 }] }]);
  }

  function updateRule(gi: number, ri: number, patch: Partial<StrategyRule>) {
    const ng = [...groups];
    ng[gi].rules[ri] = { ...ng[gi].rules[ri], ...patch };
    setGroups(ng);
  }

  function toggleLogic(gi: number) {
    const ng = [...groups];
    ng[gi].logic = ng[gi].logic === "AND" ? "OR" : "AND";
    setGroups(ng);
  }

  function addGroup() {
    setGroups([...groups, { logic: "AND", rules: [{ field: "price", operator: "gt", value: 0 }] }]);
  }

  async function saveStrategy() {
    const body = { name: name || "Untitled Strategy", description, rules: groups, ...(editId ? { id: editId } : {}) };
    await fetch("/api/strategies", {
      method: editId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBuilding(false);
    resetForm();
    loadStrategies();
  }

  function resetForm() {
    setName(""); setDescription(""); setEditId(null);
    setGroups([{ logic: "AND", rules: [{ field: "pe_trailing", operator: "lt", value: 25 }] }]);
  }

  function editStrategy(s: SavedStrategy) {
    setName(s.name);
    setDescription(s.description);
    setGroups(s.rules);
    setEditId(s.id);
    setBuilding(true);
    setRunResult(null);
  }

  async function runStrategy(id: number) {
    setRunning(true);
    setRunResult(null);
    try {
      const res = await fetch(`/api/strategies?run=${id}`);
      const data = await res.json();
      setRunResult(data);
    } catch { /* ignore */ }
    setRunning(false);
  }

  async function deleteStrategy(id: number) {
    await fetch(`/api/strategies?id=${id}`, { method: "DELETE" });
    loadStrategies();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-navy-950 dark:text-white">Strategy Builder</h2>
          <p className="text-sm text-slate-400">Build custom rule-based screening strategies, save them, and run on demand.</p>
        </div>
        <button onClick={() => { resetForm(); setBuilding(true); setRunResult(null); }}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-4 py-2 rounded-xl text-sm transition-colors">
          + New Strategy
        </button>
      </div>

      {building && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Strategy name"
              className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Description (optional)"
              className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
          </div>

          {groups.map((group, gi) => (
            <div key={gi} className="bg-navy-900 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Group {gi + 1}</span>
                <button onClick={() => toggleLogic(gi)} className="text-xs px-2 py-0.5 rounded bg-navy-700 text-gold-500 hover:bg-navy-600">
                  {group.logic}
                </button>
                {groups.length > 1 && gi > 0 && (
                  <span className="text-[10px] text-slate-500 ml-auto">AND with above</span>
                )}
              </div>

              {group.rules.map((rule, ri) => (
                <div key={ri} className="flex items-center gap-2">
                  <select value={rule.field} onChange={e => updateRule(gi, ri, { field: e.target.value })}
                    className="px-2 py-1.5 bg-navy-800 border border-navy-700 text-slate-200 rounded-lg text-xs flex-1">
                    {RULE_FIELDS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                  <select value={rule.operator} onChange={e => updateRule(gi, ri, { operator: e.target.value })}
                    className="px-2 py-1.5 bg-navy-800 border border-navy-700 text-slate-200 rounded-lg text-xs w-16">
                    {OPERATORS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <input type="number" value={rule.value} onChange={e => updateRule(gi, ri, { value: Number(e.target.value) })}
                    className="px-2 py-1.5 bg-navy-800 border border-navy-700 text-slate-200 rounded-lg text-xs w-24" />
                  <span className="text-[10px] text-slate-500 w-8">{RULE_FIELDS.find(f => f.value === rule.field)?.unit}</span>
                  <button onClick={() => removeRule(gi, ri)} className="text-red-400 hover:text-red-300 text-xs px-1">x</button>
                </div>
              ))}

              <button onClick={() => addRule(gi)} className="text-xs text-gold-500 hover:text-gold-400">+ Add Rule</button>
            </div>
          ))}

          <button onClick={addGroup} className="text-xs text-slate-400 hover:text-slate-300">+ Add Condition Group (AND)</button>

          <div className="flex gap-3 pt-2">
            <button onClick={saveStrategy} disabled={!name.trim()}
              className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-5 py-2 rounded-xl text-sm">
              {editId ? "Update Strategy" : "Save Strategy"}
            </button>
            <button onClick={() => { setBuilding(false); resetForm(); }}
              className="px-5 py-2 rounded-xl text-sm text-slate-400 hover:text-white">Cancel</button>
          </div>
        </div>
      )}

      {runResult && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-navy-950 dark:text-white">{runResult.strategy_name} — Results</h3>
              <div className="text-xs text-slate-400 mt-1">
                {runResult.matches.length} matches from {runResult.total_scanned} stocks scanned
              </div>
            </div>
            <button onClick={() => setRunResult(null)} className="text-xs px-3 py-1 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600">Close</button>
          </div>

          {runResult.matches.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">No stocks matched your criteria.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-700">
                    <th className="text-left py-2 px-3 text-xs text-slate-400 font-medium">Ticker</th>
                    <th className="text-left py-2 px-3 text-xs text-slate-400 font-medium">Name</th>
                    <th className="text-right py-2 px-3 text-xs text-slate-400 font-medium">Price</th>
                    <th className="text-left py-2 px-3 text-xs text-slate-400 font-medium">Recommendation</th>
                    <th className="text-left py-2 px-3 text-xs text-slate-400 font-medium">Matched Values</th>
                  </tr>
                </thead>
                <tbody>
                  {runResult.matches.map((m, i) => (
                    <tr key={i} className="border-b border-navy-700/50">
                      <td className="py-2 px-3 font-medium">
                        <Link href={`/stock/${encodeURIComponent(m.ticker)}`} className="text-gold-500 hover:underline">
                          {m.ticker}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-slate-300">{m.name}</td>
                      <td className="py-2 px-3 text-slate-300 text-right">{m.price.toFixed(2)}</td>
                      <td className="py-2 px-3">
                        <span className={`text-xs px-2 py-0.5 rounded ${
                          m.recommendation_action === "BUY" ? "bg-green-500/20 text-green-400" :
                          m.recommendation_action === "SELL" ? "bg-red-500/20 text-red-400" :
                          "bg-yellow-500/20 text-yellow-400"
                        }`}>{m.recommendation_action ?? "—"}</span>
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(m.matched_values).slice(0, 4).map(([k, v]) => (
                            <span key={k} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-900 text-slate-400">
                              {RULE_FIELDS.find(f => f.value === k)?.label ?? k}: {typeof v === "number" ? v.toFixed(2) : v}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div>
        <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Saved Strategies</h3>
        {loading && <div className="text-center py-8 text-slate-400">Loading…</div>}
        {!loading && strategies.length === 0 && <div className="text-center py-8 text-slate-400">No strategies yet. Build one to start screening stocks.</div>}
        <div className="space-y-2">
          {strategies.map(s => (
            <div key={s.id} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-sm text-navy-950 dark:text-white">{s.name}</div>
                  {s.description && <div className="text-xs text-slate-400 mt-0.5">{s.description}</div>}
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] text-slate-500">{s.rules.reduce((a, g) => a + g.rules.length, 0)} rules</span>
                    {s.last_run_at && (
                      <span className="text-[10px] text-slate-500">Last run: {new Date(s.last_run_at).toLocaleDateString("en-IN")} ({s.last_result_count} matches)</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => runStrategy(s.id)} disabled={running}
                    className="text-xs px-3 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold disabled:opacity-50">
                    {running ? "…" : "Run"}
                  </button>
                  <button onClick={() => editStrategy(s)} className="text-xs px-3 py-1.5 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600">Edit</button>
                  <button onClick={() => deleteStrategy(s.id)} className="text-xs px-3 py-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">Delete</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
