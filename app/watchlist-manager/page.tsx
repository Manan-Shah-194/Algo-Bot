"use client";

import { useState, useEffect } from "react";

interface WatchlistStock {
  symbol: string; name: string; price: number; change_pct: number;
  recommendation: string; recommendation_score: number; category: string;
  priority: string; opportunities: string[]; risks: string[];
  reasons_to_buy: string[]; reasons_to_sell: string[]; reasons_to_monitor: string[];
  sector: string; tags: string[]; folder_id: number | null; notes: string;
}

interface WatchlistHealth { score: number; rating: string; diversification: number; quality_avg: number; opportunity_count: number; risk_count: number; insights: string[]; }
interface WatchlistSummary { total: number; buy_rated: number; sell_rated: number; hold_rated: number; avg_score: number; health: WatchlistHealth; sector_breakdown: { sector: string; count: number; pct: number }[]; }
interface Folder { id: number; name: string; description: string; color: string | null; }

export default function WatchlistManagerPage() {
  const [stocks, setStocks] = useState<WatchlistStock[]>([]);
  const [summary, setSummary] = useState<WatchlistSummary | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "BUY" | "SELL" | "HOLD">("all");
  const [selected, setSelected] = useState<WatchlistStock | null>(null);

  useEffect(() => {
    fetch("/api/watchlist-manager").then(r => r.json()).then(data => {
      setStocks(data.stocks ?? []);
      setSummary(data.summary ?? null);
      setFolders(data.folders ?? []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const filtered = filter === "all" ? stocks : stocks.filter(s => s.recommendation === filter);

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white">AI Watchlist Manager</h1>
        <p className="text-sm text-slate-400">Intelligent watchlist with priority ranking, health scoring, and AI summaries.</p>
      </div>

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
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${filter === f ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
            {f === "all" ? "All" : f} {f !== "all" && `(${stocks.filter(s => s.recommendation === f).length})`}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-2">
          {loading && <div className="text-center py-8 text-slate-400">Loading watchlist analysis…</div>}
          {!loading && filtered.length === 0 && <div className="text-center py-8 text-slate-400">No stocks in watchlist.</div>}
          {filtered.map(stock => (
            <button key={stock.symbol} onClick={() => setSelected(stock)}
              className={`w-full text-left p-4 rounded-xl border transition-all ${selected?.symbol === stock.symbol ? "bg-gold-500/10 border-gold-500/30" : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700 hover:border-gold-500/20"}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="font-medium text-navy-950 dark:text-white text-sm">{stock.symbol}</div>
                    <div className="text-[10px] text-slate-400">{stock.name}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium text-navy-950 dark:text-white">₹{stock.price.toFixed(2)}</div>
                  <div className={`text-xs ${stock.change_pct >= 0 ? "text-green-400" : "text-red-400"}`}>{stock.change_pct >= 0 ? "+" : ""}{stock.change_pct.toFixed(2)}%</div>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${stock.recommendation === "BUY" ? "bg-green-500/20 text-green-400" : stock.recommendation === "SELL" ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>{stock.recommendation}</span>
                <span className="text-[10px] text-slate-500">Score: {stock.recommendation_score}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${stock.priority === "high" ? "bg-red-500/10 text-red-400" : stock.priority === "medium" ? "bg-gold-500/10 text-gold-500" : "bg-navy-700 text-slate-400"}`}>{stock.priority}</span>
              </div>
            </button>
          ))}
        </div>

        <div>
          {selected ? (
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5 sticky top-20 space-y-4">
              <div>
                <h3 className="font-bold text-navy-950 dark:text-white">{selected.symbol}</h3>
                <p className="text-xs text-slate-400">{selected.name} — {selected.sector}</p>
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
