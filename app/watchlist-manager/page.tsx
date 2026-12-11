"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface WatchlistStock {
  symbol: string; name: string; price: number; change_pct: number;
  recommendation: string; recommendation_score: number; category: string;
  priority: string; opportunities: string[]; risks: string[];
  reasons_to_buy: string[]; reasons_to_sell: string[]; reasons_to_monitor: string[];
  sector: string; tags: string[]; folder_id: number | null; notes: string;
}

interface RawWatchlistItem {
  symbol: string;
  kind: "stock" | "crypto";
}

interface WatchlistHealth { score: number; rating: string; diversification: number; quality_avg: number; opportunity_count: number; risk_count: number; insights: string[]; }
interface WatchlistSummary { total: number; buy_rated: number; sell_rated: number; hold_rated: number; avg_score: number; health: WatchlistHealth; sector_breakdown: { sector: string; count: number; pct: number }[]; }
interface Folder { id: number; name: string; description: string; color: string | null; }

export default function WatchlistManagerPage() {
  const [stocks, setStocks] = useState<WatchlistStock[]>([]);
  const [rawItems, setRawItems] = useState<RawWatchlistItem[]>([]);
  const [summary, setSummary] = useState<WatchlistSummary | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "BUY" | "SELL" | "HOLD">("all");
  const [selected, setSelected] = useState<WatchlistStock | null>(null);
  const [newTicker, setNewTicker] = useState("");
  const [adding, setAdding] = useState(false);
  const [removingSymbol, setRemovingSymbol] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mgrRes, rawRes] = await Promise.all([
        fetch("/api/watchlist-manager").then(
          (r): Promise<{ stocks?: WatchlistStock[]; summary?: WatchlistSummary | null; folders?: Folder[] }> =>
            r.ok ? r.json() : Promise.resolve({})
        ),
        fetch("/api/markets/watchlist").then(r => (r.ok ? r.json() : [])),
      ]);
      setStocks(mgrRes.stocks ?? []);
      setSummary(mgrRes.summary ?? null);
      setFolders(mgrRes.folders ?? []);
      setRawItems(Array.isArray(rawRes) ? rawRes : []);
    } catch {
      // keep existing state on error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const sym = newTicker.trim().toUpperCase();
    if (!sym) return;
    setAdding(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/markets/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: sym, kind: "stock" }),
      });
      if (!res.ok) throw new Error(`Failed to add ${sym}`);
      setNewTicker("");
      setActionMsg(`Added ${sym} to watchlist.`);
      await loadData();
    } catch (err: any) {
      setActionMsg(String(err?.message || err));
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(sym: string, kind: "stock" | "crypto" = "stock") {
    const clean = sym.toUpperCase();
    setRemovingSymbol(clean);
    setActionMsg(null);
    try {
      const res = await fetch("/api/markets/watchlist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: clean, kind }),
      });
      if (!res.ok) throw new Error(`Failed to remove ${clean}`);
      setStocks(prev => prev.filter(s => s.symbol.toUpperCase() !== clean));
      setRawItems(prev => prev.filter(w => !(w.symbol.toUpperCase() === clean && w.kind === kind)));
      if (selected?.symbol.toUpperCase() === clean) setSelected(null);
      setActionMsg(`Removed ${clean} from watchlist.`);
    } catch (err: any) {
      setActionMsg(String(err?.message || err));
    } finally {
      setRemovingSymbol(null);
    }
  }

  const filtered = filter === "all" ? stocks : stocks.filter(s => s.recommendation === filter);

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">AI Watchlist Manager</h1>
          <p className="text-sm text-slate-400">Add or remove watchlist stocks, priority ranking, health scoring, and AI summaries.</p>
        </div>

        <form onSubmit={handleAdd} className="flex gap-2 w-full sm:w-auto">
          <div className="flex-1 sm:w-56">
            <TickerAutocomplete
              value={newTicker}
              onChange={setNewTicker}
              placeholder="Add stock (e.g. RELIANCE)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm text-navy-950 dark:text-white w-full"
            />
          </div>
          <button
            type="submit"
            disabled={adding}
            className="px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-sm font-bold disabled:opacity-50"
          >
            {adding ? "Adding…" : "+ Add"}
          </button>
        </form>
      </div>

      {actionMsg && (
        <div className="mb-4 px-3.5 py-2 rounded-lg bg-gold-500/10 border border-gold-500/25 text-xs text-gold-300">
          {actionMsg}
        </div>
      )}

      {rawItems.length > 0 && (
        <div className="mb-5 bg-white dark:bg-navy-800/70 rounded-xl border border-slate-200 dark:border-navy-700 p-3.5">
          <div className="text-xs font-semibold text-slate-400 mb-2">
            Saved Watchlist Tickers ({rawItems.length}) — click × to remove
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rawItems.map((item) => {
              const key = `${item.kind}:${item.symbol}`;
              const isRemoving = removingSymbol === item.symbol.toUpperCase();
              return (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-navy-600 text-navy-950 dark:text-slate-200"
                >
                  <Link href={`/stock/${encodeURIComponent(item.symbol)}`} className="hover:text-gold-400 font-medium">
                    {item.symbol}
                  </Link>
                  {item.kind === "crypto" && <span className="text-[10px] text-slate-500">crypto</span>}
                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={() => handleRemove(item.symbol, item.kind)}
                    title={`Remove ${item.symbol} from watchlist`}
                    aria-label={`Remove ${item.symbol} from watchlist`}
                    className="ml-0.5 text-slate-400 hover:text-red-400 font-bold leading-none disabled:opacity-40"
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700">
            <div className="text-2xl font-bold text-navy-950 dark:text-white">{summary.total}</div>
            <div className="text-xs text-slate-400">Total Stocks</div>
          </div>
          <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700">
            <div className="text-2xl font-bold text-green-400">{summary.buy_rated}</div>
            <div className="text-xs text-slate-400">Buy Rated</div>
          </div>
          <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700">
            <div className="text-2xl font-bold text-red-400">{summary.sell_rated}</div>
            <div className="text-xs text-slate-400">Sell Rated</div>
          </div>
          <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700">
            <div className="text-2xl font-bold text-gold-500">{summary.avg_score}</div>
            <div className="text-xs text-slate-400">Avg Score</div>
          </div>
          <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700">
            <div className={`text-2xl font-bold ${summary.health.score >= 60 ? "text-green-400" : summary.health.score >= 40 ? "text-yellow-400" : "text-red-400"}`}>{summary.health.score}</div>
            <div className="text-xs text-slate-400">Health Score</div>
          </div>
        </div>
      )}

      {summary?.health.insights.length ? (
        <div className="mb-6 bg-gold-500/10 border border-gold-500/20 rounded-xl p-4">
          <div className="text-xs font-semibold text-gold-500 mb-2">AI Insights</div>
          {summary.health.insights.map((ins, i) => <div key={i} className="text-sm text-slate-300">- {ins}</div>)}
        </div>
      ) : null}

      <div className="flex gap-2 mb-4">
        {(["all", "BUY", "SELL", "HOLD"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${filter === f ? "bg-gold-500 text-navy-950 font-bold" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
            {f === "all" ? "All" : f} {f !== "all" && `(${stocks.filter(s => s.recommendation === f).length})`}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-2">
          {loading && <div className="text-center py-8 text-slate-400">Loading watchlist analysis…</div>}
          {!loading && filtered.length === 0 && <div className="text-center py-8 text-slate-400">No stocks in watchlist.</div>}
          {filtered.map(stock => (
            <div
              key={stock.symbol}
              role="button"
              tabIndex={0}
              onClick={() => setSelected(stock)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(stock); } }}
              className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${selected?.symbol === stock.symbol ? "bg-gold-500/10 border-gold-500/30" : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700 hover:border-gold-500/20"}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-navy-950 dark:text-white text-sm">{stock.symbol}</div>
                  <div className="text-[10px] text-slate-400">{stock.name}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-sm font-medium text-navy-950 dark:text-white">₹{stock.price.toFixed(2)}</div>
                    <div className={`text-xs ${stock.change_pct >= 0 ? "text-green-400" : "text-red-400"}`}>{stock.change_pct >= 0 ? "+" : ""}{stock.change_pct.toFixed(2)}%</div>
                  </div>
                  <button
                    type="button"
                    disabled={removingSymbol === stock.symbol.toUpperCase()}
                    onClick={(e) => { e.stopPropagation(); void handleRemove(stock.symbol, "stock"); }}
                    className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-xs font-medium text-red-400 transition-colors disabled:opacity-40"
                  >
                    {removingSymbol === stock.symbol.toUpperCase() ? "…" : "Remove"}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${stock.recommendation === "BUY" ? "bg-green-500/20 text-green-400" : stock.recommendation === "SELL" ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>{stock.recommendation}</span>
                <span className="text-[10px] text-slate-500">Score: {stock.recommendation_score}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${stock.priority === "high" ? "bg-red-500/10 text-red-400" : stock.priority === "medium" ? "bg-gold-500/10 text-gold-500" : "bg-navy-700 text-slate-400"}`}>{stock.priority}</span>
              </div>
            </div>
          ))}
        </div>

        <div>
          {selected ? (
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5 sticky top-20 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-navy-950 dark:text-white">{selected.symbol}</h3>
                  <p className="text-xs text-slate-400">{selected.name} — {selected.sector}</p>
                </div>
                <button
                  type="button"
                  disabled={removingSymbol === selected.symbol.toUpperCase()}
                  onClick={() => handleRemove(selected.symbol, "stock")}
                  className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-medium text-red-400"
                >
                  Remove from Watchlist
                </button>
              </div>
              {selected.opportunities.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-green-400 mb-1">Opportunities</div>
                  {selected.opportunities.map((o, i) => <div key={i} className="text-xs text-slate-300">+ {o}</div>)}
                </div>
              )}
              {selected.risks.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-red-400 mb-1">Risks</div>
                  {selected.risks.map((r, i) => <div key={i} className="text-xs text-slate-300">- {r}</div>)}
                </div>
              )}
              {selected.reasons_to_buy.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-gold-500 mb-1">Reasons to Buy</div>
                  {selected.reasons_to_buy.map((r, i) => <div key={i} className="text-xs text-slate-300">{r}</div>)}
                </div>
              )}
              {selected.reasons_to_monitor.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-400 mb-1">Monitor</div>
                  {selected.reasons_to_monitor.map((r, i) => <div key={i} className="text-xs text-slate-300">{r}</div>)}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-8 text-center text-slate-400 text-sm">
              Select a stock to see AI analysis
            </div>
          )}

          {summary && summary.sector_breakdown.length > 0 && (
            <div className="mt-4 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="text-xs font-semibold text-slate-400 mb-2">Sector Exposure</div>
              {summary.sector_breakdown.slice(0, 6).map(s => (
                <div key={s.sector} className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-300">{s.sector}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 bg-navy-700 rounded-full overflow-hidden">
                      <div className="h-full bg-gold-500 rounded-full" style={{ width: `${s.pct}%` }} />
                    </div>
                    <span className="text-[10px] text-slate-500">{s.pct}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
