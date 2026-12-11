"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { formatINR, signPrefix, CALL_COLORS } from "@/lib/format";
import ErrorBanner from "@/components/ErrorBanner";

interface WatchlistItem {
  symbol: string;
  kind: "stock" | "crypto";
  name?: string;
}

interface WatchlistStock {
  symbol: string; name: string; price: number; change_pct: number;
  recommendation: string; recommendation_score: number; category: string;
  priority: string; opportunities: string[]; risks: string[];
  reasons_to_buy: string[]; reasons_to_sell: string[]; reasons_to_monitor: string[];
  sector: string; tags: string[]; folder_id: number | null; notes: string;
}

interface WatchlistHealth { score: number; rating: string; diversification: number; quality_avg: number; opportunity_count: number; risk_count: number; insights: string[]; }
interface WatchlistSummary { total: number; buy_rated: number; sell_rated: number; hold_rated: number; avg_score: number; health: WatchlistHealth; sector_breakdown: { sector: string; count: number; pct: number }[]; }

type FilterMode = "all" | "BUY" | "SELL" | "HOLD";

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [managerStocks, setManagerStocks] = useState<WatchlistStock[]>([]);
  const [summary, setSummary] = useState<WatchlistSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [kind, setKind] = useState<"stock" | "crypto">("stock");
  const [filter, setFilter] = useState<FilterMode>("all");

  // Add form autocomplete
  const [searchResults, setSearchResults] = useState<{ symbol: string; yahoo: string; name: string; exchange: string }[]>([]);
  const [showSearchDrop, setShowSearchDrop] = useState(false);
  const [searchHighlight, setSearchHighlight] = useState(0);
  const [addRec, setAddRec] = useState<{ call: string; combined_score: number; confidence: number; reasoning: string } | null>(null);
  const [addRecLoading, setAddRecLoading] = useState(false);
  const [addRecTicker, setAddRecTicker] = useState("");
  const searchDebounce = useRef<ReturnType<typeof setTimeout>>();
  const recDebounce = useRef<ReturnType<typeof setTimeout>>();
  const addFormRef = useRef<HTMLDivElement>(null);

  // Manager detail panel
  const [selected, setSelected] = useState<WatchlistStock | null>(null);

  const ADD_CALL_COLOR: Record<string, string> = {
    Buy:  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400",
    Hold: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
    Sell: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  };

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      // Fetch basic watchlist
      const listRes = await fetch("/api/markets/watchlist");
      const listData = listRes.ok ? await listRes.json() : [];
      setItems(listData);

      // Fetch manager analysis
      const mgrRes = await fetch("/api/watchlist-manager");
      const mgrData = mgrRes.ok ? await mgrRes.json() : {};
      setManagerStocks(mgrData.stocks ?? []);
      setSummary(mgrData.summary ?? null);

      setError(null);
    } catch (e: any) {
      setError(e.message || "Failed to load watchlist");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Close search dropdown on outside click
  useEffect(() => {
    function onOut(e: MouseEvent) {
      if (addFormRef.current && !addFormRef.current.contains(e.target as Node)) setShowSearchDrop(false);
    }
    document.addEventListener("mousedown", onOut);
    return () => document.removeEventListener("mousedown", onOut);
  }, []);

  // Symbol search debounce (stocks only)
  useEffect(() => {
    clearTimeout(searchDebounce.current);
    const q = symbol.trim();
    if (q.length < 2 || kind === "crypto") { setSearchResults([]); setShowSearchDrop(false); return; }
    searchDebounce.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          const list = (Array.isArray(data) ? data : []).slice(0, 6);
          setSearchResults(list);
          setShowSearchDrop(list.length > 0);
          setSearchHighlight(0);
        }
      } catch {}
    }, 300);
    return () => clearTimeout(searchDebounce.current);
  }, [symbol, kind]);

  // Live recommendation debounce
  useEffect(() => {
    clearTimeout(recDebounce.current);
    const t = symbol.trim().toUpperCase();
    if (t.length < 2 || kind === "crypto") { setAddRec(null); setAddRecTicker(""); return; }
    recDebounce.current = setTimeout(() => setAddRecTicker(t), 800);
    return () => clearTimeout(recDebounce.current);
  }, [symbol, kind]);

  useEffect(() => {
    if (!addRecTicker) { setAddRec(null); return; }
    setAddRecLoading(true);
    setAddRec(null);
    fetch(`/api/recommend?ticker=${encodeURIComponent(addRecTicker)}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        const r = Array.isArray(data) ? data[0] : data;
        if (r?.call) setAddRec({ call: r.call, combined_score: r.combined_score ?? 0, confidence: r.confidence ?? 0, reasoning: r.reasoning ?? "" });
      })
      .catch(() => {})
      .finally(() => setAddRecLoading(false));
  }, [addRecTicker]);

  function pickSearchResult(r: { symbol: string; exchange: string }) {
    setSymbol(r.symbol);
    setShowSearchDrop(false);
    setSearchResults([]);
    setAddRecTicker(r.symbol);
  }

  function onSymbolKeyDown(e: React.KeyboardEvent) {
    if (!showSearchDrop || searchResults.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setSearchHighlight(h => Math.min(h + 1, searchResults.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSearchHighlight(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter" && showSearchDrop) { e.preventDefault(); pickSearchResult(searchResults[searchHighlight]); }
    else if (e.key === "Escape") setShowSearchDrop(false);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const sym = symbol.toUpperCase().trim();
    if (!sym) return;
    setAdding(true);
    try {
      const res = await fetch("/api/markets/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: sym, kind }),
      });
      if (!res.ok) throw new Error(`Failed to add ${sym} (${res.status})`);
      setSymbol(""); setAddRec(null); setAddRecTicker("");
      await fetchAll();
    } catch (e: any) {
      setError(e.message || "Failed to add to watchlist");
    }
    setAdding(false);
  }

  async function handleRemove(symbol: string, itemKind: "stock" | "crypto" = "stock") {
    try {
      const res = await fetch("/api/markets/watchlist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, kind: itemKind }),
      });
      if (!res.ok) throw new Error(`Failed to remove ${symbol} (${res.status})`);
      setItems(prev => prev.filter(w => !(w.symbol.toUpperCase() === symbol.toUpperCase() && w.kind === itemKind)));
      setManagerStocks(prev => prev.filter(s => s.symbol.toUpperCase() !== symbol.toUpperCase()));
      if (selected?.symbol.toUpperCase() === symbol.toUpperCase()) setSelected(null);
      await fetchAll();
    } catch (e: any) {
      setError(e.message || "Failed to remove from watchlist");
    }
  }

  const filtered = filter === "all" ? managerStocks : managerStocks.filter(s => s.recommendation === filter);

  return (
    <main className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-navy-950 dark:text-white mb-2">Watchlist Manager</h1>
        <p className="text-sm text-slate-400">Add stocks, track recommendations, health scores, and AI analysis.</p>
      </div>

      {error && <div className="mb-6"><ErrorBanner message={error} onRetry={fetchAll} /></div>}

      {/* Add Form */}
      <form
        onSubmit={handleAdd}
        className="mb-8 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card"
      >
        <div className="flex items-end gap-3 flex-wrap" ref={addFormRef}>
          <div className="flex flex-col gap-1 relative">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Symbol</label>
            <input
              placeholder="e.g. RELIANCE"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              onKeyDown={onSymbolKeyDown}
              onFocus={() => searchResults.length > 0 && setShowSearchDrop(true)}
              autoComplete="off"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-44 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
            />
            {showSearchDrop && searchResults.length > 0 && (
              <div className="absolute top-full mt-1 left-0 z-50 w-72 bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-600 shadow-lg overflow-hidden">
                {searchResults.map((r, i) => (
                  <button key={r.yahoo} type="button"
                    onClick={() => pickSearchResult(r)}
                    onMouseEnter={() => setSearchHighlight(i)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-sm transition-colors ${i === searchHighlight ? "bg-slate-100 dark:bg-navy-800" : ""}`}>
                    <div className="min-w-0">
                      <div className="font-medium text-navy-950 dark:text-slate-100 truncate">{r.name}</div>
                      <div className="text-xs text-slate-400">{r.symbol}</div>
                    </div>
                    <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-navy-700 text-slate-500 dark:text-slate-400">{r.exchange}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="submit" disabled={adding}
            className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50">
            {adding ? "Adding…" : "+ Add"}
          </button>
        </div>

        {/* Live recommendation preview */}
        {(addRecLoading || addRec) && (
          <div className="mt-3 flex items-start gap-3 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-600">
            {addRecLoading ? (
              <span className="text-xs text-slate-400 animate-pulse">Fetching recommendation for {addRecTicker}…</span>
            ) : addRec ? (
              <>
                <span className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded-full ${ADD_CALL_COLOR[addRec.call] ?? ""}`}>
                  {addRec.call}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>Score <strong className="text-slate-700 dark:text-slate-200">{addRec.combined_score}</strong>/100</span>
                    <span>Confidence <strong className="text-slate-700 dark:text-slate-200">{addRec.confidence}%</strong></span>
                  </div>
                  {addRec.reasoning && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{addRec.reasoning}</p>
                  )}
                </div>
              </>
            ) : null}
          </div>
        )}
      </form>

      {/* Summary Stats */}
      {summary && (
        <>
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

          {summary.health.insights.length > 0 && (
            <div className="mb-6 bg-gold-500/10 border border-gold-500/20 rounded-xl p-4">
              <div className="text-xs font-semibold text-gold-500 mb-2">AI Insights</div>
              {summary.health.insights.map((ins, i) => <div key={i} className="text-sm text-slate-300">- {ins}</div>)}
            </div>
          )}
        </>
      )}

      {/* Filter Buttons */}
      {managerStocks.length > 0 && (
        <div className="flex gap-2 mb-6">
          {(["all", "BUY", "SELL", "HOLD"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${filter === f ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
              {f === "all" ? "All" : f} {f !== "all" && `(${managerStocks.filter(s => s.recommendation === f).length})`}
            </button>
          ))}
        </div>
      )}

      {/* Watchlist with Detail Panel */}
      {items.length > 0 && (
        <div className="mb-6 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-3.5">
          <div className="text-xs font-semibold text-slate-400 mb-2">
            Saved Watchlist ({items.length}) — click × to remove
          </div>
          <div className="flex flex-wrap gap-1.5">
            {items.map((w) => (
              <span
                key={`${w.kind}:${w.symbol}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-slate-100 dark:bg-navy-800 border border-slate-200 dark:border-navy-600 text-navy-950 dark:text-slate-200"
              >
                <Link href={`/stock/${encodeURIComponent(w.symbol)}`} className="hover:text-gold-400 font-medium">
                  {w.symbol}
                </Link>
                <button
                  type="button"
                  onClick={() => handleRemove(w.symbol, w.kind)}
                  title={`Remove ${w.symbol} from watchlist`}
                  aria-label={`Remove ${w.symbol} from watchlist`}
                  className="text-slate-400 hover:text-red-400 font-bold leading-none"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-slate-400">Loading watchlist…</div>
      ) : managerStocks.length === 0 ? (
        <div className="text-center py-12 text-slate-400">No stocks in your watchlist. Add one above to get started.</div>
      ) : (
        <div className="grid md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-2">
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
                      <div className="text-sm font-medium text-navy-950 dark:text-white">{formatINR(stock.price)}</div>
                      <div className={`text-xs ${stock.change_pct >= 0 ? "text-green-400" : "text-red-400"}`}>{stock.change_pct >= 0 ? "+" : ""}{stock.change_pct.toFixed(2)}%</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); void handleRemove(stock.symbol, "stock"); }}
                      className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-xs font-medium text-red-400"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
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
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-navy-950 dark:text-white">{selected.symbol}</h3>
                      <p className="text-xs text-slate-400">{selected.name} — {selected.sector}</p>
                    </div>
                    <button onClick={() => handleRemove(selected.symbol, "stock")}
                      className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs text-red-400 font-medium">
                      Remove from Watchlist
                    </button>
                  </div>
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
      )}
    </main>
  );
}
