"use client";

import { useEffect, useState, useCallback } from "react";
import { formatINR, signPrefix } from "@/lib/format";
import type { Transaction, TransactionType } from "@/lib/types";

const TYPE_COLORS: Record<TransactionType, string> = {
  BUY: "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
  SELL: "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800",
  DIVIDEND: "bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800",
};

export default function TransactionSection() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [migrated, setMigrated] = useState(false);
  const [form, setForm] = useState({
    ticker: "", exchange: "NSE", type: "BUY" as TransactionType,
    quantity: "", price: "", fees: "0", date: new Date().toISOString().slice(0, 10), notes: "",
  });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/transactions");
    if (res.ok) setTransactions(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleMigrate() {
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "migrate" }),
    });
    if (res.ok) {
      const data = await res.json();
      setMigrated(true);
      load();
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        quantity: Number(form.quantity),
        price: Number(form.price),
        fees: Number(form.fees) || 0,
      }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error || "Failed"); return; }
    setShowForm(false);
    setForm({ ticker: "", exchange: "NSE", type: "BUY", quantity: "", price: "", fees: "0", date: new Date().toISOString().slice(0, 10), notes: "" });
    load();
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this transaction?")) return;
    await fetch("/api/transactions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    load();
  }

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-navy-950 dark:text-slate-100">Transactions</h2>
        <div className="flex gap-2">
          {!migrated && transactions.length === 0 && (
            <button onClick={handleMigrate} className="px-3 py-1.5 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-600 text-navy-950 dark:text-slate-100 rounded-lg text-xs font-medium hover:bg-slate-50 dark:hover:bg-navy-800">
              Migrate holdings
            </button>
          )}
          <button onClick={() => setShowForm(!showForm)} className="px-3 py-1.5 bg-navy-800 text-white rounded-lg text-xs font-medium hover:bg-navy-700">
            + Add Transaction
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="mb-4 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card space-y-3">
          {error && <div className="text-sm text-red-600 dark:text-red-400">{error}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input type="text" placeholder="Ticker" value={form.ticker} onChange={e => setForm({ ...form, ticker: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value as TransactionType })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500">
              <option value="BUY">Buy</option>
              <option value="SELL">Sell</option>
              <option value="DIVIDEND">Dividend</option>
            </select>
            <input type="number" min="0.01" step="any" placeholder="Quantity" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            <input type="number" min="0.01" step="any" placeholder="Price ₹" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input type="number" min="0" step="any" placeholder="Fees ₹" value={form.fees} onChange={e => setForm({ ...form, fees: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            <input type="text" placeholder="Notes (optional)" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}
              className="col-span-2 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium">Add</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-slate-500 text-sm">Cancel</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-sm text-slate-400 animate-pulse">Loading transactions…</div>
      ) : transactions.length === 0 ? (
        <div className="text-sm text-slate-400 py-4">No transactions yet. Add your first transaction or migrate existing holdings.</div>
      ) : (
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Date</th>
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Ticker</th>
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Type</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Qty</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden sm:table-cell">Price</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Value</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden md:table-cell">Fees</th>
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden lg:table-cell">Notes</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {transactions.slice(0, 50).map(tx => (
                  <tr key={tx.id} className="border-b border-slate-100 dark:border-navy-800 last:border-0">
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">{tx.date}</td>
                    <td className="px-4 py-2.5">
                      <a href={`/stock/${encodeURIComponent(tx.ticker)}`} className="font-medium text-navy-950 dark:text-slate-100 hover:text-navy-600 dark:hover:text-gold-400">{tx.ticker}</a>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium border ${TYPE_COLORS[tx.type]}`}>{tx.type}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">{tx.quantity}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300 hidden sm:table-cell">{formatINR(tx.price, 2)}</td>
                    <td className="px-4 py-2.5 text-right font-medium text-navy-950 dark:text-slate-100">{formatINR(tx.price * tx.quantity)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-400 hidden md:table-cell">{tx.fees > 0 ? formatINR(tx.fees) : "—"}</td>
                    <td className="px-4 py-2.5 text-slate-400 text-xs max-w-[120px] truncate hidden lg:table-cell">{tx.notes || "—"}</td>
                    <td className="px-4 py-2.5">
                      <button onClick={() => handleDelete(tx.id)} className="text-xs text-red-400 hover:text-red-600">Del</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
