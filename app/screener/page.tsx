"use client";

import { useState } from "react";
import Link from "next/link";
import { formatINR } from "@/lib/format";

interface ScreenerResult {
  ticker: string;
  name: string;
  sector: string;
  industry: string;
  market_cap: number | null;
  ltp: number;
  change_pct: number;
  pe_ratio: number | null;
  pb_ratio: number | null;
  roe: number | null;
  eps: number | null;
  revenue_growth: number | null;
  profit_growth: number | null;
  debt_to_equity: number | null;
  dividend_yield: number | null;
  recommendation?: { call: string; score: number; confidence: number };
  matched_filters: string[];
}

interface ScreenerResponse {
  query: string;
  parsed: {
    filters: { label: string }[];
    sort_by: string | null;
    sort_order: string;
    limit: number;
    sectors: string[];
    market_caps: string[];
    explanation: string;
  };
  results: ScreenerResult[];
  total_scanned: number;
  generated_at: string;
}

const EXAMPLE_QUERIES = [
  "Undervalued IT companies",
  "Large cap pharma stocks",
  "Low debt companies with high ROE",
  "High dividend yield stocks",
  "Momentum stocks with growing earnings",
  "Top 10 PE below 15",
  "Banking sector blue chip",
  "Small cap with ROCE above 20",
];

function formatMCap(n: number | null): string {
  if (n == null) return "—";
  const cr = n / 10000000;
  if (cr >= 100000) return `₹${(cr / 100000).toFixed(1)}L Cr`;
  if (cr >= 1000) return `₹${(cr / 1000).toFixed(1)}K Cr`;
  return `₹${cr.toFixed(0)} Cr`;
}

const CALL_BADGE: Record<string, string> = {
  Buy: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
  Hold: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800",
  Sell: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800",
};

export default function ScreenerPage() {
  const [query, setQuery] = useState("");
  const [data, setData] = useState<ScreenerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enrich, setEnrich] = useState(false);

  async function runSearch(q?: string) {
    const searchQuery = q ?? query;
    if (!searchQuery.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ q: searchQuery });
      if (enrich) params.set("enrich", "true");
      const res = await fetch(`/api/screener?${params}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Screener failed (${res.status})`);
      }
      setData(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Stock Screener</h1>
      <p className="text-sm text-slate-400 mb-6">
        Describe what you're looking for in plain English. The AI will parse your query into filters.
      </p>

      {/* Search */}
      <div className="mb-6">
        <form onSubmit={e => { e.preventDefault(); runSearch(); }}
          className="flex gap-3 mb-3">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="e.g. Undervalued IT companies with high ROE"
            className="flex-1 px-4 py-3 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
          />
          <button type="submit" disabled={loading || !query.trim()}
            className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-6 py-3 rounded-xl text-sm disabled:opacity-50 transition-colors whitespace-nowrap">
            {loading ? "Searching…" : "Search"}
          </button>
        </form>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
            <input type="checkbox" checked={enrich} onChange={e => setEnrich(e.target.checked)}
              className="rounded border-slate-300 dark:border-navy-600" />
            Enrich with AI recommendations (slower)
          </label>
        </div>
      </div>

      {/* Example queries */}
      {!data && !loading && (
        <div className="mb-8">
          <h3 className="text-xs text-slate-500 uppercase tracking-wide mb-2">Try these</h3>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_QUERIES.map(q => (
              <button key={q} onClick={() => { setQuery(q); runSearch(q); }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 text-xs hover:bg-slate-200 dark:hover:bg-navy-700 transition-colors">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Scanning stocks…
        </div>
      )}

      {data && !loading && (
        <>
          {/* Parsed intent */}
          <div className="mb-4 p-3 rounded-xl bg-navy-800/50 border border-navy-700 text-sm">
            <span className="text-slate-400">Parsed: </span>
            <span className="text-slate-300">{data.parsed.explanation}</span>
            <span className="text-slate-500 ml-2">({data.results.length}/{data.total_scanned} matched)</span>
          </div>

          {/* Applied filters */}
          {data.parsed.filters.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-4">
              {data.parsed.filters.map((f, i) => (
                <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-gold-500/15 text-gold-400 border border-gold-500/30">
                  {f.label}
                </span>
              ))}
              {data.parsed.sectors.map(s => (
                <span key={s} className="text-xs px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30">
                  Sector: {s}
                </span>
              ))}
            </div>
          )}

          {/* Results table */}
          {data.results.length > 0 ? (
            <div className="overflow-x-auto bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-navy-700">
                    <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Stock</th>
                    <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium hidden sm:table-cell">Sector</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Price</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Chg%</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium hidden md:table-cell">P/E</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium hidden md:table-cell">ROE%</th>
                    <th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium hidden lg:table-cell">MCap</th>
                    {enrich && <th className="text-center px-4 py-2.5 text-xs text-slate-400 font-medium">Rec</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.results.map(r => (
                    <tr key={r.ticker} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0 hover:bg-slate-50 dark:hover:bg-navy-700/30">
                      <td className="px-4 py-3">
                        <Link href={`/stock/${encodeURIComponent(r.ticker)}`} className="font-medium text-navy-950 dark:text-white hover:text-gold-500">
                          {r.ticker}
                        </Link>
                        <div className="text-xs text-slate-400 truncate max-w-[150px]">{r.name}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 text-xs hidden sm:table-cell">{r.sector}</td>
                      <td className="px-4 py-3 text-right font-medium text-navy-950 dark:text-slate-100">{formatINR(r.ltp, 2)}</td>
                      <td className={`px-4 py-3 text-right text-xs font-medium ${r.change_pct >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                        {r.change_pct >= 0 ? "+" : ""}{r.change_pct.toFixed(2)}%
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400 hidden md:table-cell">
                        {r.pe_ratio?.toFixed(1) ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400 hidden md:table-cell">
                        {r.roe?.toFixed(1) ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400 hidden lg:table-cell">
                        {formatMCap(r.market_cap)}
                      </td>
                      {enrich && (
                        <td className="px-4 py-3 text-center">
                          {r.recommendation ? (
                            <span className={`text-xs font-bold px-2 py-0.5 rounded border ${CALL_BADGE[r.recommendation.call] ?? ""}`}>
                              {r.recommendation.call} {r.recommendation.score}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12 text-slate-400">
              No stocks match your criteria. Try broadening your search.
            </div>
          )}
        </>
      )}
    </main>
  );
}
