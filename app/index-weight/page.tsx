"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

interface Constituent {
  symbol: string;
  name: string;
  sector: string;
  weight: number;
  ltp: number;
  change: number;
  change_pct: number;
  contribution_pts: number;
}

interface TomorrowPick {
  symbol: string;
  name: string;
  action: "BUY" | "WATCH" | "AVOID";
  reasoning: string;
  expectedMove: string;
  confidence: number;
  entryPrice?: number;
  stopLossPrice?: number;
  targetPrice?: number;
  newsLabel?: string;
}

interface Prediction {
  marketOutlook: string;
  niftyDirection: "BULLISH" | "BEARISH" | "SIDEWAYS";
  expectedRange: string;
  picks: TomorrowPick[];
  keyDrivers: string[];
  risks: string[];
  generatedAt: string;
}

interface IndexData {
  index: string;
  indexValue: number;
  indexChange: number;
  indexChangePct: number;
  timestamp: string;
  constituents: Constituent[];
  top5Weight: number;
  top10Weight: number;
  prediction?: Prediction;
}

type SortKey = "weight" | "change_pct" | "contribution_pts" | "ltp";
type Tab = "weights" | "prediction";

export default function IndexWeightPage() {
  const [index, setIndex] = useState("NIFTY");
  const [data, setData] = useState<IndexData | null>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("weight");
  const [sortAsc, setSortAsc] = useState(false);
  const [tab, setTab] = useState<Tab>("weights");
  const [sectorFilter, setSectorFilter] = useState<string>("All");

  const loadData = useCallback(async (idx: string, withPrediction = false) => {
    if (withPrediction) setPredicting(true); else setLoading(true);
    try {
      const res = await fetch(`/api/index-weight?index=${idx}${withPrediction ? "&predict=1" : ""}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (withPrediction && json.prediction) setTab("prediction");
      }
    } finally {
      setLoading(false);
      setPredicting(false);
    }
  }, []);

  useEffect(() => { loadData(index); }, [index, loadData]);

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  }

  const sectors = data ? ["All", ...Array.from(new Set(data.constituents.map(c => c.sector))).sort()] : ["All"];

  const filtered = data?.constituents
    .filter(c => sectorFilter === "All" || c.sector === sectorFilter)
    .sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      return mul * ((a[sortKey] ?? 0) - (b[sortKey] ?? 0));
    }) ?? [];

  const sectorBreakdown = data ? Object.entries(
    data.constituents.reduce<Record<string, { weight: number; avgChange: number; count: number }>>((acc, c) => {
      if (!acc[c.sector]) acc[c.sector] = { weight: 0, avgChange: 0, count: 0 };
      acc[c.sector].weight += c.weight;
      acc[c.sector].avgChange += c.change_pct;
      acc[c.sector].count++;
      return acc;
    }, {})
  ).map(([sector, d]) => ({ sector, weight: d.weight, avgChange: d.avgChange / d.count }))
    .sort((a, b) => b.weight - a.weight) : [];

  return (
    <main className="max-w-6xl mx-auto px-4 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-navy-950 dark:text-slate-100">Index Weight Tracker</h1>
          <p className="text-sm text-slate-500 mt-0.5">Who's driving the index — and what it means for tomorrow</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={index}
            onChange={e => { setIndex(e.target.value); setSectorFilter("All"); }}
            className="px-3 py-2 rounded-lg text-sm bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-navy-950 dark:text-slate-200"
          >
            <option value="NIFTY">NIFTY 50</option>
            <option value="SENSEX">SENSEX 30</option>
          </select>
          <button
            onClick={() => loadData(index, true)}
            disabled={predicting}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-accent-500 hover:bg-accent-600 disabled:opacity-50 transition-colors"
          >
            {predicting ? "Analyzing…" : "🔮 Tomorrow's Picks"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : data ? (
        <>
          {/* Index summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">{data.index}</div>
              <div className="text-xl font-bold text-navy-950 dark:text-slate-100">{data.indexValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</div>
              <div className={`text-sm font-semibold mt-0.5 ${data.indexChangePct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                {data.indexChangePct >= 0 ? "+" : ""}{data.indexChange.toFixed(2)} ({data.indexChangePct >= 0 ? "+" : ""}{data.indexChangePct.toFixed(2)}%)
              </div>
            </div>
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">Top 5 Weight</div>
              <div className="text-xl font-bold text-navy-950 dark:text-slate-100">{data.top5Weight.toFixed(1)}%</div>
              <div className="text-xs text-slate-500 mt-0.5">of total index</div>
            </div>
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">Top 10 Weight</div>
              <div className="text-xl font-bold text-navy-950 dark:text-slate-100">{data.top10Weight.toFixed(1)}%</div>
              <div className="text-xs text-slate-500 mt-0.5">concentration</div>
            </div>
            <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">Constituents</div>
              <div className="text-xl font-bold text-navy-950 dark:text-slate-100">{data.constituents.length}</div>
              <div className="text-xs text-slate-500 mt-0.5">stocks tracked</div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mb-6 bg-slate-100 dark:bg-navy-800 rounded-lg p-1 w-fit">
            <button
              onClick={() => setTab("weights")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === "weights" ? "bg-white dark:bg-navy-900 text-navy-950 dark:text-slate-100 shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
            >
              Index Weights
            </button>
            <button
              onClick={() => { if (data.prediction) setTab("prediction"); else loadData(index, true); }}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === "prediction" ? "bg-white dark:bg-navy-900 text-navy-950 dark:text-slate-100 shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
            >
              Tomorrow's Picks
            </button>
          </div>

          {tab === "weights" ? (
            <>
              {/* Sector breakdown */}
              <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 mb-6">
                <h2 className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Sector Breakdown</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {sectorBreakdown.map(s => (
                    <button
                      key={s.sector}
                      onClick={() => setSectorFilter(sectorFilter === s.sector ? "All" : s.sector)}
                      className={`text-left p-3 rounded-lg border transition-colors ${sectorFilter === s.sector ? "bg-accent-500/10 border-accent-500/20" : "bg-slate-50 dark:bg-navy-800 border-transparent hover:border-slate-200 dark:hover:border-navy-600"}`}
                    >
                      <div className="text-xs font-medium text-navy-950 dark:text-slate-200">{s.sector}</div>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-sm font-bold text-navy-950 dark:text-slate-100">{s.weight.toFixed(1)}%</span>
                        <span className={`text-xs font-medium ${s.avgChange >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                          {s.avgChange >= 0 ? "+" : ""}{s.avgChange.toFixed(2)}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Weight bar visualization */}
              <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 mb-6">
                <h2 className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Weight Distribution — Top 15</h2>
                <div className="space-y-2">
                  {data.constituents.slice(0, 15).map((c, i) => (
                    <div key={c.symbol} className="flex items-center gap-3">
                      <span className="text-xs text-slate-400 w-5 text-right">{i + 1}</span>
                      <Link href={`/stock/${encodeURIComponent(c.symbol)}`} className="text-xs font-medium text-navy-950 dark:text-slate-200 w-24 truncate hover:text-accent-500">{c.symbol}</Link>
                      <div className="flex-1 h-5 bg-slate-100 dark:bg-navy-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${c.change_pct >= 0 ? "bg-emerald-500/70" : "bg-red-500/70"}`}
                          style={{ width: `${Math.min(c.weight * 8, 100)}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-navy-950 dark:text-slate-100 w-14 text-right">{c.weight.toFixed(1)}%</span>
                      <span className={`text-xs font-medium w-16 text-right ${c.change_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                        {c.change_pct >= 0 ? "+" : ""}{c.change_pct.toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Constituent table */}
              <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 overflow-hidden mb-6">
                <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-navy-700">
                  <h2 className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">
                    All Constituents {sectorFilter !== "All" && `— ${sectorFilter}`}
                  </h2>
                  {sectorFilter !== "All" && (
                    <button onClick={() => setSectorFilter("All")} className="text-xs text-accent-500 hover:underline">Clear filter</button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-navy-700">
                        <th className="text-left px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold">#</th>
                        <th className="text-left px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold">Stock</th>
                        <th className="text-left px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold">Sector</th>
                        <th className="text-right px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold cursor-pointer hover:text-slate-200" onClick={() => handleSort("weight")}>
                          Weight % {sortKey === "weight" && (sortAsc ? "↑" : "↓")}
                        </th>
                        <th className="text-right px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold cursor-pointer hover:text-slate-200" onClick={() => handleSort("ltp")}>
                          LTP {sortKey === "ltp" && (sortAsc ? "↑" : "↓")}
                        </th>
                        <th className="text-right px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold cursor-pointer hover:text-slate-200" onClick={() => handleSort("change_pct")}>
                          Change % {sortKey === "change_pct" && (sortAsc ? "↑" : "↓")}
                        </th>
                        <th className="text-right px-4 py-3 text-xs text-slate-400 dark:text-slate-500 font-semibold cursor-pointer hover:text-slate-200" onClick={() => handleSort("contribution_pts")}>
                          Contribution {sortKey === "contribution_pts" && (sortAsc ? "↑" : "↓")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((c, i) => (
                        <tr key={c.symbol} className="border-b border-slate-50 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800 transition-colors">
                          <td className="px-4 py-3 text-xs text-slate-400">{i + 1}</td>
                          <td className="px-4 py-3">
                            <Link href={`/stock/${encodeURIComponent(c.symbol)}`} className="hover:text-accent-500 transition-colors">
                              <div className="font-medium text-navy-950 dark:text-slate-100">{c.symbol}</div>
                              <div className="text-xs text-slate-400 dark:text-slate-500">{c.name}</div>
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">{c.sector}</td>
                          <td className="px-4 py-3 text-right">
                            <span className="font-bold text-navy-950 dark:text-slate-100">{c.weight.toFixed(2)}%</span>
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                            ₹{c.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                          <td className={`px-4 py-3 text-right font-semibold ${c.change_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                            {c.change_pct >= 0 ? "+" : ""}{c.change_pct.toFixed(2)}%
                          </td>
                          <td className={`px-4 py-3 text-right font-medium ${c.contribution_pts >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                            {c.contribution_pts >= 0 ? "+" : ""}{c.contribution_pts.toFixed(2)} pts
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : data.prediction ? (
            <PredictionView prediction={data.prediction} indexName={data.index} />
          ) : null}
        </>
      ) : (
        <div className="text-center py-20 text-slate-500">Failed to load data. Try refreshing.</div>
      )}
    </main>
  );
}

function PredictionView({ prediction, indexName }: { prediction: Prediction; indexName: string }) {
  const dirColor = prediction.niftyDirection === "BULLISH"
    ? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
    : prediction.niftyDirection === "BEARISH"
      ? "text-red-500 dark:text-red-400 bg-red-500/10 border-red-500/20"
      : "text-amber-500 dark:text-amber-400 bg-amber-500/10 border-amber-500/20";

  const actionColor = (action: string) => {
    if (action === "BUY") return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    if (action === "AVOID") return "bg-red-500/10 text-red-500 dark:text-red-400 border-red-500/20";
    return "bg-amber-500/10 text-amber-500 dark:text-amber-400 border-amber-500/20";
  };

  return (
    <div className="space-y-6">
      {/* Market Outlook */}
      <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-4">
          <h2 className="text-lg font-bold text-navy-950 dark:text-slate-100">Tomorrow's Market Outlook</h2>
          <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold border ${dirColor}`}>
            {prediction.niftyDirection}
          </span>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">{prediction.marketOutlook}</p>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-400 dark:text-slate-500">Expected Range:</span>
          <span className="font-semibold text-navy-950 dark:text-slate-100">{prediction.expectedRange}</span>
        </div>
      </div>

      {/* Key Drivers & Risks */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
          <h3 className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide mb-3">Key Drivers</h3>
          <ul className="space-y-2">
            {prediction.keyDrivers.map((d, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                {d}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
          <h3 className="text-xs font-semibold text-red-500 dark:text-red-400 uppercase tracking-wide mb-3">Risks to Watch</h3>
          <ul className="space-y-2">
            {prediction.risks.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Stock Picks */}
      <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Stock Picks for Tomorrow</h3>
          <Link href="/next-day-picks" className="text-xs text-accent-500 hover:text-accent-400 font-medium">
            Open full Next-Day Picks &amp; Accuracy Ledger →
          </Link>
        </div>
        <div className="space-y-3">
          {prediction.picks.map((pick, i) => (
            <div key={i} className="p-4 rounded-xl bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <Link href={`/stock/${encodeURIComponent(pick.symbol)}`} className="font-bold text-navy-950 dark:text-slate-100 hover:text-accent-500 transition-colors">
                    {pick.symbol}
                  </Link>
                  <span className="text-xs text-slate-400 dark:text-slate-500">{pick.name}</span>
                  {pick.newsLabel && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-navy-700 text-slate-600 dark:text-slate-300 capitalize">
                      News: {pick.newsLabel}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${actionColor(pick.action)}`}>
                    {pick.action}
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {pick.confidence}% confidence
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-2">{pick.reasoning}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 dark:text-slate-500">
                <span>Expected move: <span className="font-semibold text-navy-950 dark:text-slate-200">{pick.expectedMove}</span></span>
                {pick.entryPrice != null && <span>Entry: <span className="font-semibold text-navy-950 dark:text-slate-200">₹{pick.entryPrice}</span></span>}
                {pick.stopLossPrice != null && <span>SL: <span className="font-semibold text-red-400">₹{pick.stopLossPrice}</span></span>}
                {pick.targetPrice != null && <span>Target: <span className="font-semibold text-emerald-400">₹{pick.targetPrice}</span></span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="text-center text-xs text-slate-400 dark:text-slate-600 py-2">
        AI-generated prediction for educational purposes only. Not financial advice. Generated {new Date(prediction.generatedAt).toLocaleString("en-IN")}
      </div>
    </div>
  );
}
