"use client";

import { useEffect, useRef, useState } from "react";

interface AddHoldingFormProps {
  onAdd: (holding: { ticker: string; exchange: string; quantity: number; avg_buy_price: number }) => Promise<void>;
  onCancel: () => void;
}

interface SearchResult {
  symbol: string;
  yahoo: string;
  name: string;
  exchange: string;
}

interface RecPreview {
  call: "Buy" | "Hold" | "Sell";
  combined_score: number;
  confidence: number;
  reasoning: string;
}

const CALL_COLOR: Record<string, string> = {
  Buy:  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400",
  Hold: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
  Sell: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
};

export default function AddHoldingForm({ onAdd, onCancel }: AddHoldingFormProps) {
  const [ticker, setTicker] = useState("");
  const [exchange, setExchange] = useState("NSE");
  const [quantity, setQuantity] = useState("");
  const [avgPrice, setAvgPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // search dropdown
  const [results, setResults] = useState<SearchResult[]>([]);
  const [showDrop, setShowDrop] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [searching, setSearching] = useState(false);

  // recommendation preview
  const [rec, setRec] = useState<RecPreview | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [confirmedTicker, setConfirmedTicker] = useState("");

  const searchDebounce = useRef<ReturnType<typeof setTimeout>>();
  const recDebounce = useRef<ReturnType<typeof setTimeout>>();
  const wrapRef = useRef<HTMLDivElement>(null);

  // close dropdown on outside click
  useEffect(() => {
    function onOut(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setShowDrop(false);
    }
    document.addEventListener("mousedown", onOut);
    return () => document.removeEventListener("mousedown", onOut);
  }, []);

  // symbol search debounce
  useEffect(() => {
    clearTimeout(searchDebounce.current);
    const q = ticker.trim();
    if (q.length < 2) { setResults([]); setShowDrop(false); return; }
    searchDebounce.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          const list = (Array.isArray(data) ? data : []).slice(0, 6);
          setResults(list);
          setShowDrop(list.length > 0);
          setHighlighted(0);
        }
      } catch {}
      setSearching(false);
    }, 300);
    return () => clearTimeout(searchDebounce.current);
  }, [ticker]);

  // recommendation fetch — triggers when confirmedTicker changes
  useEffect(() => {
    clearTimeout(recDebounce.current);
    if (!confirmedTicker) { setRec(null); return; }
    setRecLoading(true);
    setRec(null);
    recDebounce.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/recommend?ticker=${encodeURIComponent(confirmedTicker)}`);
        if (res.ok) {
          const data = await res.json();
          const r = Array.isArray(data) ? data[0] : data;
          if (r?.call) setRec({ call: r.call, combined_score: r.combined_score ?? 0, confidence: r.confidence ?? 0, reasoning: r.reasoning ?? "" });
        }
      } catch {}
      setRecLoading(false);
    }, 200);
    return () => clearTimeout(recDebounce.current);
  }, [confirmedTicker]);

  // also kick off rec fetch when user stops typing (without picking from dropdown)
  useEffect(() => {
    clearTimeout(recDebounce.current);
    const t = ticker.trim().toUpperCase();
    if (t.length < 2) { setRec(null); setConfirmedTicker(""); return; }
    recDebounce.current = setTimeout(() => {
      setConfirmedTicker(t);
    }, 800);
    return () => clearTimeout(recDebounce.current);
  }, [ticker]);

  function pickResult(r: SearchResult) {
    setTicker(r.symbol);
    setShowDrop(false);
    setResults([]);
    setConfirmedTicker(r.symbol);
    if (r.exchange === "BSE" || r.exchange === "NSE") setExchange(r.exchange);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!showDrop || results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlighted(h => Math.min(h + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlighted(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter" && showDrop) { e.preventDefault(); pickResult(results[highlighted]); }
    else if (e.key === "Escape") setShowDrop(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    await onAdd({ ticker: ticker.toUpperCase().trim(), exchange, quantity: Number(quantity), avg_buy_price: Number(avgPrice) });
    setTicker(""); setQuantity(""); setAvgPrice(""); setRec(null); setConfirmedTicker("");
    setSubmitting(false);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 mb-8 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card"
    >
      <div className="flex items-end gap-3 flex-wrap">
        {/* Ticker with autocomplete */}
        <div className="flex flex-col gap-1 relative" ref={wrapRef}>
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Ticker</label>
          <input
            placeholder="e.g. RELIANCE"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            onKeyDown={onKeyDown}
            onFocus={() => results.length > 0 && setShowDrop(true)}
            autoComplete="off"
            required
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-44 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
          />
          {showDrop && (
            <div className="absolute top-full mt-1 left-0 z-50 w-72 bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-600 shadow-lg overflow-hidden">
              {searching && results.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-400 animate-pulse">Searching…</div>
              ) : results.map((r, i) => (
                <button
                  key={r.yahoo} type="button"
                  onClick={() => pickResult(r)}
                  onMouseEnter={() => setHighlighted(i)}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors text-sm ${i === highlighted ? "bg-slate-100 dark:bg-navy-800" : ""}`}
                >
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
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Exchange</label>
          <select value={exchange} onChange={(e) => setExchange(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500">
            <option value="NSE">NSE</option>
            <option value="BSE">BSE</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Quantity</label>
          <input type="number" placeholder="Qty" value={quantity} onChange={(e) => setQuantity(e.target.value)}
            required min="0.01" step="any"
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-24 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Buy Price</label>
          <input type="number" placeholder="₹ Price" value={avgPrice} onChange={(e) => setAvgPrice(e.target.value)}
            required min="0.01" step="any"
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-32 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
        </div>

        <div className="flex gap-2">
          <button type="submit" disabled={submitting}
            className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50">
            {submitting ? "Adding…" : "Add"}
          </button>
          <button type="button" onClick={onCancel}
            className="px-4 py-2 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm">
            Cancel
          </button>
        </div>
      </div>

      {/* Live recommendation preview */}
      {(recLoading || rec) && (
        <div className="flex items-start gap-3 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-600">
          {recLoading ? (
            <span className="text-xs text-slate-400 animate-pulse">Fetching recommendation for {confirmedTicker}…</span>
          ) : rec ? (
            <>
              <span className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded-full ${CALL_COLOR[rec.call]}`}>
                {rec.call}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>Score <strong className="text-slate-700 dark:text-slate-200">{rec.combined_score}</strong>/100</span>
                  <span>Confidence <strong className="text-slate-700 dark:text-slate-200">{rec.confidence}%</strong></span>
                </div>
                {rec.reasoning && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{rec.reasoning}</p>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}
    </form>
  );
}
