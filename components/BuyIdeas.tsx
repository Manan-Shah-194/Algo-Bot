"use client";

import { useState } from "react";
import type { Recommendation } from "@/lib/types";
import { CALL_COLORS } from "@/lib/format";

const INDICES = new Set(["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCAP"]);
const REC_ORDER: Record<string, number> = { Buy: 0, Hold: 1, Sell: 2 };

export default function BuyIdeas() {
  const [ideas, setIdeas] = useState<Recommendation[]>([]);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [scanned, setScanned] = useState(false);

  async function scan() {
    setScanning(true);
    setError(null);
    setIdeas([]);
    try {
      const wlRes = await fetch("/api/markets/watchlist");
      if (!wlRes.ok) throw new Error("Could not load watchlist");
      const watchlist: { symbol: string; kind: string }[] = await wlRes.json();
      const symbols = watchlist
        .filter((w) => w.kind === "stock" && !INDICES.has(w.symbol.toUpperCase()))
        .map((w) => w.symbol);

      if (!symbols.length) {
        setError("No stocks in your watchlist to scan. Add some on the Watchlist page.");
        setScanning(false);
        return;
      }

      setProgress({ done: 0, total: symbols.length });
      const results: Recommendation[] = [];
      // sequential to stay under Gemini rate limits (same pattern as the dashboard)
      for (const sym of symbols) {
        try {
          const res = await fetch(`/api/recommend?ticker=${encodeURIComponent(sym)}`);
          if (res.ok) {
            const rec = await res.json();
            if (!rec.error) results.push(rec);
          }
        } catch {}
        setProgress((p) => ({ ...p, done: p.done + 1 }));
        setIdeas(
          [...results].sort(
            (a, b) =>
              (REC_ORDER[a.call] ?? 3) - (REC_ORDER[b.call] ?? 3) ||
              b.combined_score - a.combined_score
          )
        );
      }
      setScanned(true);
    } catch (e: any) {
      setError(e.message || "Scan failed");
    }
    setScanning(false);
  }

  return (
    <div className="mt-10">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <h2 className="text-lg font-bold text-navy-950 dark:text-slate-100">💡 Buy Ideas</h2>
          <p className="text-sm text-slate-400 dark:text-slate-500">
            Scan your watchlist for opportunities — technicals + news sentiment on every stock.
          </p>
        </div>
        <button
          onClick={scan}
          disabled={scanning}
          className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50"
        >
          {scanning ? `Scanning ${progress.done}/${progress.total}…` : scanned ? "Re-scan Watchlist" : "Scan Watchlist"}
        </button>
      </div>

      {error && <p className="text-sm text-red-500 mb-3">{error}</p>}

      {ideas.length > 0 && (
        <div className="space-y-2">
          {ideas.map((rec) => (
            <a
              key={rec.ticker}
              href={`/stock/${encodeURIComponent(rec.ticker)}`}
              className="flex items-center justify-between gap-3 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow p-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={`shrink-0 px-3 py-1 rounded-full border font-bold text-xs ${CALL_COLORS[rec.call]?.bg} ${CALL_COLORS[rec.call]?.text} ${CALL_COLORS[rec.call]?.border}`}>
                  {rec.call}
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-navy-950 dark:text-slate-100">{rec.ticker}</div>
                  <div className="text-xs text-slate-400 dark:text-slate-500 truncate">{rec.reasoning}</div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-sm font-semibold text-navy-950 dark:text-slate-100">{rec.combined_score}/100</div>
                <div className="text-xs text-slate-400 dark:text-slate-500">{rec.confidence}% conf</div>
              </div>
            </a>
          ))}
        </div>
      )}

      {scanned && ideas.length === 0 && !error && (
        <p className="text-sm text-slate-400 py-4">No results — all scans failed or watchlist is empty.</p>
      )}
    </div>
  );
}
