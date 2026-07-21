"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { formatINR, signPrefix, CALL_COLORS } from "@/lib/format";
import ErrorBanner from "@/components/ErrorBanner";

interface WatchlistItem {
  symbol: string;
  kind: "stock" | "crypto";
}

interface QuoteData {
  ltp: number;
  change_pct: number;
  name: string;
  day_high?: number;
  day_low?: number;
  week52_high?: number;
  week52_low?: number;
}

interface CryptoData {
  ltp: number;
  change_pct_24h: number;
  name: string;
  high_24h?: number;
  low_24h?: number;
  market_cap?: number;
}

type FilterMode = "all" | "stock" | "crypto";

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [prices, setPrices] = useState<Record<string, QuoteData | CryptoData>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [kind, setKind] = useState<"stock" | "crypto">("stock");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [recs, setRecs] = useState<Record<string, { call: string; score: number; confidence: number }>>({});
  const [recsLoading, setRecsLoading] = useState(false);

  // add-form: search autocomplete + live rec preview
  const [searchResults, setSearchResults] = useState<{ symbol: string; yahoo: string; name: string; exchange: string }[]>([]);
  const [showSearchDrop, setShowSearchDrop] = useState(false);
  const [searchHighlight, setSearchHighlight] = useState(0);
  const [addRec, setAddRec] = useState<{ call: string; combined_score: number; confidence: number; reasoning: string } | null>(null);
  const [addRecLoading, setAddRecLoading] = useState(false);
  const [addRecTicker, setAddRecTicker] = useState("");
  const searchDebounce = useRef<ReturnType<typeof setTimeout>>();
  const recDebounce = useRef<ReturnType<typeof setTimeout>>();
  const addFormRef = useRef<HTMLDivElement>(null);

  const ADD_CALL_COLOR: Record<string, string> = {
    Buy:  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400",
    Hold: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
    Sell: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  };

  const fetchList = useCallback(async () => {
    try {
      const res = await fetch("/api/markets/watchlist");
      if (!res.ok) throw new Error(`Failed to load watchlist (${res.status})`);
      const data = await res.json();
      setItems(data);
      setError(null);
      setLoading(false);
      return data as WatchlistItem[];
    } catch (e: any) {
      setError(e.message || "Failed to load watchlist");
      setLoading(false);
      return [] as WatchlistItem[];
    }
  }, []);

  const fetchPrices = useCallback(async (list: WatchlistItem[]) => {
    const results: Record<string, QuoteData | CryptoData> = {};
    await Promise.allSettled(
      list.map(async (item) => {
        try {
          const endpoint = item.kind === "crypto"
            ? `/api/markets/crypto?sym=${encodeURIComponent(item.symbol)}`
            : `/api/markets/quote?sym=${encodeURIComponent(item.symbol)}`;
          const res = await fetch(endpoint);
          if (res.ok) results[`${item.kind}:${item.symbol}`] = await res.json();
        } catch {}
      })
    );
    setPrices(results);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const list = await fetchList();
    if (list.length) await fetchPrices(list);
  }, [fetchList, fetchPrices]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // close search dropdown on outside click
  useEffect(() => {
    function onOut(e: MouseEvent) {
      if (addFormRef.current && !addFormRef.current.contains(e.target as Node)) setShowSearchDrop(false);
    }
    document.addEventListener("mousedown", onOut);
    return () => document.removeEventListener("mousedown", onOut);
  }, []);

  // symbol search debounce (stocks only)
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

  // live recommendation debounce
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

  useEffect(() => {
    const id = setInterval(async () => {
      if (!items.length) return;
      await fetchPrices(items);
    }, 120_000);
    return () => clearInterval(id);
  }, [items, fetchPrices]);

  async function fetchRecs() {
    setRecsLoading(true);
    try {
      const res = await fetch("/api/recommend?universe=watchlist");
      if (!res.ok) return;
      const data = await res.json();
      const arr = Array.isArray(data) ? data : [];
      const map: Record<string, { call: string; score: number; confidence: number }> = {};
      for (const r of arr) {
        if (r.ticker && r.call) {
          map[r.ticker] = { call: r.call, score: r.combined_score ?? 0, confidence: r.confidence ?? 0 };
        }
      }
      setRecs(map);
    } catch {}
    setRecsLoading(false);
  }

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
      const list = await fetchList();
      await fetchPrices(list);
    } catch (e: any) {
      setError(e.message || "Failed to add to watchlist");
    }
    setAdding(false);
  }

  async function handleRemove(item: WatchlistItem) {
    if (!confirm(`Remove ${item.symbol} from watchlist?`)) return;
    try {
      const res = await fetch("/api/markets/watchlist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: item.symbol, kind: item.kind }),
      });
      if (!res.ok) throw new Error(`Failed to remove ${item.symbol} (${res.status})`);
      const list = await fetchList();
      await fetchPrices(list);
    } catch (e: any) {
      setError(e.message || "Failed to remove from watchlist");
    }
  }

  const filtered = filter === "all" ? items : items.filter((i) => i.kind === filter);
  const stocks = filtered.filter((i) => i.kind === "stock");
  const crypto = filtered.filter((i) => i.kind === "crypto");
  const stockCount = items.filter((i) => i.kind === "stock").length;
  const cryptoCount = items.filter((i) => i.kind === "crypto").length;

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 font-sans">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-slate-100">Watchlist</h1>
        <button onClick={fetchRecs} disabled={recsLoading}
          className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50">
          {recsLoading ? "Analysing…" : "Analyse All"}
        </button>
      </div>

      {error && <div className="mb-6"><ErrorBanner message={error} onRetry={loadAll} /></div>}

      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-3 mb-8 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card"
      >
        <div className="flex items-end gap-3 flex-wrap" ref={addFormRef}>
          <div className="flex flex-col gap-1 relative">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Symbol</label>
            <input
              placeholder="e.g. RELIANCE or BTC"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              onKeyDown={onSymbolKeyDown}
              onFocus={() => searchResults.length > 0 && setShowSearchDrop(true)}
              autoComplete="off"
              required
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
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Type</label>
            <select value={kind} onChange={(e) => setKind(e.target.value as "stock" | "crypto")}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500">
              <option value="stock">Stock</option>
              <option value="crypto">Crypto</option>
            </select>
          </div>
          <button type="submit" disabled={adding}
            className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50">
            {adding ? "Adding…" : "+ Add"}
          </button>
        </div>

        {/* Live recommendation preview */}
        {(addRecLoading || addRec) && (
          <div className="flex items-start gap-3 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-600">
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

      {/* Filter tabs */}
      {items.length > 0 && (
        <div className="flex items-center gap-2 mb-6">
          <span className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide">Filter:</span>
          {([
            { key: "all" as FilterMode, label: `All (${items.length})` },
            { key: "stock" as FilterMode, label: `Stocks (${stockCount})` },
            { key: "crypto" as FilterMode, label: `Crypto (${cryptoCount})` },
          ]).map((opt) => (
            <button
              key={opt.key}
              onClick={() => setFilter(opt.key)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filter === opt.key
                  ? "bg-navy-800 text-white"
                  : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white dark:bg-navy-900 rounded-xl p-4 border border-slate-200 dark:border-navy-700 shadow-card animate-pulse">
              <div className="h-5 w-28 bg-slate-200 dark:bg-navy-700 rounded mb-2" />
              <div className="h-4 w-48 bg-slate-100 dark:bg-navy-800 rounded" />
            </div>
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg">No symbols in your watchlist</p>
        </div>
      ) : (
        <div className="space-y-8">
          {stocks.length > 0 && (
            <WatchlistSection title="Stocks" items={stocks} prices={prices} recs={recs} onRemove={handleRemove} />
          )}
          {crypto.length > 0 && (
            <WatchlistSection title="Crypto" items={crypto} prices={prices} recs={recs} onRemove={handleRemove} />
          )}
          {filtered.length === 0 && (
            <div className="text-center py-12 text-slate-400">No items match this filter.</div>
          )}
        </div>
      )}
    </main>
  );
}

function WatchlistSection({
  title,
  items,
  prices,
  recs,
  onRemove,
}: {
  title: string;
  items: WatchlistItem[];
  prices: Record<string, QuoteData | CryptoData>;
  recs: Record<string, { call: string; score: number; confidence: number }>;
  onRemove: (item: WatchlistItem) => void;
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">{title}</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => {
          const key = `${item.kind}:${item.symbol}`;
          const data = prices[key];
          const price = data ? data.ltp : null;
          const changePct = data
            ? "change_pct" in data ? data.change_pct : (data as CryptoData).change_pct_24h
            : null;
          const rec = recs[item.symbol];

          return (
            <div
              key={key}
              className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  {item.kind === "stock" ? (
                    <Link
                      href={`/stock/${encodeURIComponent(item.symbol)}`}
                      className="font-bold text-navy-950 dark:text-slate-100 hover:text-navy-600 dark:hover:text-gold-400"
                    >
                      {item.symbol}
                    </Link>
                  ) : (
                    <div className="font-bold text-navy-950 dark:text-slate-100">{item.symbol}</div>
                  )}
                  {rec && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${CALL_COLORS[rec.call]?.bg || ""} ${CALL_COLORS[rec.call]?.text || ""} ${CALL_COLORS[rec.call]?.border || ""}`}>
                      {rec.call} {rec.score}
                    </span>
                  )}
                </div>
                {price !== null ? (
                  <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                    <span className="text-sm font-semibold dark:text-slate-200">{formatINR(price, 2)}</span>
                    {changePct !== null && (
                      <span className={`text-xs font-medium ${changePct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                        {signPrefix(changePct)}{changePct.toFixed(2)}%
                      </span>
                    )}
                    {item.kind === "stock" && data && "week52_high" in data && data.week52_high && price >= data.week52_high * 0.95 && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400">▲ 52W high</span>
                    )}
                    {item.kind === "stock" && data && "week52_low" in data && data.week52_low && price <= data.week52_low * 1.05 && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400">▼ 52W low</span>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-slate-300 dark:text-slate-600 mt-1">—</div>
                )}
              </div>
              <button
                onClick={() => onRemove(item)}
                className="text-xs text-slate-400 hover:text-red-500 transition-colors ml-2"
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
