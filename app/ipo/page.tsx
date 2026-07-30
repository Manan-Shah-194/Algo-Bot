"use client";

import { useState, useEffect, useCallback } from "react";

interface IPOEntry {
  id: number; company_name: string; symbol: string | null; issue_size: number | null;
  price_band_low: number | null; price_band_high: number | null;
  open_date: string | null; close_date: string | null; listing_date: string | null;
  status: string; gmp: number | null; subscription_retail: number | null;
  subscription_hni: number | null; subscription_qib: number | null;
  listing_price: number | null; current_price: number | null;
  notes: string; ai_summary: string;
  is_live?: boolean;
  ipo_type?: string | null;
}

interface IPOAnalysis {
  entry: IPOEntry; listing_gain_pct: number | null; current_gain_pct: number | null;
  total_subscription: number | null; allotment_probability: number | null;
  risk_factors: string[]; strengths: string[]; valuation_assessment: string;
  ai_verdict: string; ai_reasoning: string;
}

interface Dashboard {
  upcoming: IPOEntry[]; open: IPOEntry[]; recently_listed: IPOEntry[];
  live_count?: number;
  performance_stats: { total_listed_ytd: number; avg_listing_gain: number; positive_listings_pct: number; };
}

type BoardFilter = "all" | "mainboard" | "sme";

function classifyBoard(ipo: IPOEntry): "mainboard" | "sme" | "unknown" {
  const t = (ipo.ipo_type || ipo.notes || "").toLowerCase();
  if (t.includes("sme")) return "sme";
  if (t.includes("main")) return "mainboard";
  if (ipo.issue_size && ipo.issue_size >= 100) return "mainboard";
  if (ipo.issue_size && ipo.issue_size < 100) return "sme";
  return "unknown";
}

function filterByBoard(ipos: IPOEntry[], board: BoardFilter): IPOEntry[] {
  if (board === "all") return ipos;
  return ipos.filter(ipo => {
    const b = classifyBoard(ipo);
    return b === board || b === "unknown";
  });
}

export default function IPOPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [analysis, setAnalysis] = useState<IPOAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [boardFilter, setBoardFilter] = useState<BoardFilter>("all");
  const [form, setForm] = useState({ company_name: "", symbol: "", issue_size: "", price_band_low: "", price_band_high: "", open_date: "", close_date: "", status: "upcoming", gmp: "", notes: "", ipo_type: "Mainboard" });

  const loadDashboard = useCallback(async () => {
    const res = await fetch("/api/ipo?action=dashboard");
    setDashboard(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  async function refreshGMP() {
    setRefreshing(true);
    await fetch("/api/ipo?action=live");
    await loadDashboard();
    setRefreshing(false);
  }

  async function analyzeIPO(id: number) {
    if (id < 0) return;
    const res = await fetch(`/api/ipo?action=analyze&id=${id}`);
    setAnalysis(await res.json());
  }

  async function addIPO() {
    await fetch("/api/ipo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_name: form.company_name, symbol: form.symbol || null,
        issue_size: form.issue_size ? Number(form.issue_size) : null,
        price_band_low: form.price_band_low ? Number(form.price_band_low) : null,
        price_band_high: form.price_band_high ? Number(form.price_band_high) : null,
        open_date: form.open_date || null, close_date: form.close_date || null,
        status: form.status, gmp: form.gmp ? Number(form.gmp) : null,
        notes: form.ipo_type ? `Type: ${form.ipo_type}` : form.notes,
      }),
    });
    setShowAdd(false);
    setForm({ company_name: "", symbol: "", issue_size: "", price_band_low: "", price_band_high: "", open_date: "", close_date: "", status: "upcoming", gmp: "", notes: "", ipo_type: "Mainboard" });
    loadDashboard();
  }

  async function removeIPO(id: number) {
    if (id < 0) return;
    await fetch(`/api/ipo?id=${id}`, { method: "DELETE" });
    loadDashboard();
  }

  function renderGMP(gmp: number | null) {
    if (gmp === null) return null;
    const color = gmp > 0 ? "text-green-400" : gmp < 0 ? "text-red-400" : "text-slate-400";
    const bgColor = gmp > 0 ? "bg-green-500/10" : gmp < 0 ? "bg-red-500/10" : "bg-slate-500/10";
    const sign = gmp > 0 ? "+" : "";
    return (
      <span className={`${color} ${bgColor} font-semibold text-sm px-2 py-0.5 rounded-lg`}>
        GMP: {sign}{"₹"}{gmp}
      </span>
    );
  }

  function renderGMPPct(gmp: number | null, priceHigh: number | null) {
    if (gmp === null || !priceHigh) return null;
    const pct = Math.round((gmp / priceHigh) * 1000) / 10;
    const color = pct > 0 ? "text-green-400" : pct < 0 ? "text-red-400" : "text-slate-400";
    const sign = pct > 0 ? "+" : "";
    return <span className={`${color} text-[10px]`}>({sign}{pct}%)</span>;
  }

  function renderIPOCard(ipo: IPOEntry) {
    const isLive = !!(ipo as any).is_live;
    const board = classifyBoard(ipo);
    return (
      <div key={`${isLive ? "live" : "db"}-${ipo.id}`} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="font-medium text-sm text-navy-950 dark:text-white truncate">{ipo.company_name}</div>
              {isLive && (
                <span className="flex-shrink-0 text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold uppercase tracking-wider">
                  Live
                </span>
              )}
              {board !== "unknown" && (
                <span className={`flex-shrink-0 text-[9px] px-1.5 py-0.5 rounded-full font-semibold uppercase tracking-wider ${board === "sme" ? "bg-purple-500/20 text-purple-400 border border-purple-500/30" : "bg-blue-500/20 text-blue-400 border border-blue-500/30"}`}>
                  {board === "sme" ? "SME" : "Mainboard"}
                </span>
              )}
            </div>
            {ipo.symbol && <div className="text-[10px] text-gold-500">{ipo.symbol}</div>}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${ipo.status === "open" ? "bg-green-500/20 text-green-400" : ipo.status === "listed" ? "bg-blue-500/20 text-blue-400" : "bg-navy-700 text-slate-400"}`}>{ipo.status}</span>
              {ipo.price_band_high && <span className="text-[10px] text-slate-500">{"₹"}{ipo.price_band_low}{ipo.price_band_low !== ipo.price_band_high ? `–₹${ipo.price_band_high}` : ""}</span>}
              {ipo.issue_size && <span className="text-[10px] text-slate-500">{"₹"}{ipo.issue_size}Cr</span>}
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              {renderGMP(ipo.gmp)}
              {renderGMPPct(ipo.gmp, ipo.price_band_high)}
            </div>
            {ipo.ai_summary && <div className="text-[10px] text-slate-500 mt-1">{ipo.ai_summary}</div>}
            {ipo.open_date && (
              <div className="text-[10px] text-slate-500 mt-1">
                {ipo.open_date}{ipo.close_date && ipo.close_date !== ipo.open_date ? ` to ${ipo.close_date}` : ""}
              </div>
            )}
          </div>
          <div className="flex gap-2 flex-shrink-0 ml-2">
            {!isLive && (
              <>
                <button onClick={() => analyzeIPO(ipo.id)} className="text-xs px-3 py-1 rounded-lg bg-gold-500/20 text-gold-500 hover:bg-gold-500/30">Analyze</button>
                <button onClick={() => removeIPO(ipo.id)} className="text-xs px-3 py-1 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">Delete</button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderSection(title: string, ipos: IPOEntry[], color: string) {
    const filtered = filterByBoard(ipos, boardFilter);
    if (filtered.length === 0) return null;
    return (
      <div>
        <h3 className={`font-semibold text-navy-950 dark:text-white mb-3 ${color}`}>
          {title} ({filtered.length})
        </h3>
        <div className="space-y-2">{filtered.map(renderIPOCard)}</div>
      </div>
    );
  }

  const hasAny = dashboard && (dashboard.open.length > 0 || dashboard.upcoming.length > 0 || dashboard.recently_listed.length > 0);

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">IPO Intelligence</h1>
          <p className="text-sm text-slate-400">
            Track, analyze, and manage IPO investments.
            {dashboard?.live_count ? ` ${dashboard.live_count} live IPOs fetched.` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={refreshGMP}
            disabled={refreshing}
            className="bg-navy-700 hover:bg-navy-600 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-xl text-sm flex items-center gap-2"
          >
            <span className={refreshing ? "animate-spin" : ""}>&#x21bb;</span>
            {refreshing ? "Refreshing..." : "Refresh GMP"}
          </button>
          <button onClick={() => setShowAdd(true)} className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-4 py-2 rounded-xl text-sm">+ Add IPO</button>
        </div>
      </div>

      {/* Board Filter Tabs */}
      <div className="flex items-center gap-1 mb-6 bg-navy-800/50 rounded-xl p-1 w-fit">
        {(["all", "mainboard", "sme"] as BoardFilter[]).map(tab => (
          <button
            key={tab}
            onClick={() => setBoardFilter(tab)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${boardFilter === tab ? "bg-gold-500 text-navy-950" : "text-slate-400 hover:text-white"}`}
          >
            {tab === "all" ? "All IPOs" : tab === "mainboard" ? "Mainboard" : "SME"}
          </button>
        ))}
      </div>

      {showAdd && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6 space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <input value={form.company_name} onChange={e => setForm({ ...form, company_name: e.target.value })} placeholder="Company name *" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.symbol} onChange={e => setForm({ ...form, symbol: e.target.value })} placeholder="Symbol" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.issue_size} onChange={e => setForm({ ...form, issue_size: e.target.value })} placeholder="Issue size (Cr)" type="number" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.price_band_low} onChange={e => setForm({ ...form, price_band_low: e.target.value })} placeholder="Price band low" type="number" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.price_band_high} onChange={e => setForm({ ...form, price_band_high: e.target.value })} placeholder="Price band high" type="number" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.gmp} onChange={e => setForm({ ...form, gmp: e.target.value })} placeholder="GMP" type="number" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.open_date} onChange={e => setForm({ ...form, open_date: e.target.value })} type="date" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.close_date} onChange={e => setForm({ ...form, close_date: e.target.value })} type="date" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
              {["upcoming", "open", "closed", "listed"].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={form.ipo_type} onChange={e => setForm({ ...form, ipo_type: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
              <option value="Mainboard">Mainboard</option>
              <option value="SME">SME</option>
            </select>
          </div>
          <div className="flex gap-3">
            <button onClick={addIPO} disabled={!form.company_name} className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-5 py-2 rounded-xl text-sm">Add</button>
            <button onClick={() => setShowAdd(false)} className="px-5 py-2 rounded-xl text-sm text-slate-400 hover:text-white">Cancel</button>
          </div>
        </div>
      )}

      {analysis && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-navy-950 dark:text-white">{analysis.entry.company_name} — Analysis</h3>
              <p className="text-xs text-slate-400">{analysis.valuation_assessment}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-sm font-bold px-3 py-1 rounded-xl ${analysis.ai_verdict === "subscribe" ? "bg-green-500/20 text-green-400" : analysis.ai_verdict === "avoid" ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>{analysis.ai_verdict.toUpperCase()}</span>
              <button onClick={() => setAnalysis(null)} className="text-xs text-slate-400">Close</button>
            </div>
          </div>
          <p className="text-sm text-slate-300 mb-4">{analysis.ai_reasoning}</p>
          <div className="grid grid-cols-4 gap-3 mb-4">
            {analysis.listing_gain_pct !== null && <div className="bg-navy-900 rounded-xl p-3 text-center"><div className={`text-lg font-bold ${analysis.listing_gain_pct >= 0 ? "text-green-400" : "text-red-400"}`}>{analysis.listing_gain_pct.toFixed(1)}%</div><div className="text-[10px] text-slate-400">Listing Gain</div></div>}
            {analysis.total_subscription !== null && <div className="bg-navy-900 rounded-xl p-3 text-center"><div className="text-lg font-bold text-gold-500">{analysis.total_subscription}x</div><div className="text-[10px] text-slate-400">Subscription</div></div>}
            {analysis.allotment_probability !== null && <div className="bg-navy-900 rounded-xl p-3 text-center"><div className="text-lg font-bold text-gold-500">{analysis.allotment_probability}%</div><div className="text-[10px] text-slate-400">Allotment Prob</div></div>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {analysis.strengths.length > 0 && <div><div className="text-xs font-semibold text-green-400 mb-1">Strengths</div>{analysis.strengths.map((s, i) => <div key={i} className="text-xs text-slate-300">+ {s}</div>)}</div>}
            {analysis.risk_factors.length > 0 && <div><div className="text-xs font-semibold text-red-400 mb-1">Risks</div>{analysis.risk_factors.map((r, i) => <div key={i} className="text-xs text-slate-300">- {r}</div>)}</div>}
          </div>
        </div>
      )}

      {loading && <div className="text-center py-8 text-slate-400">Loading IPO dashboard...</div>}

      {dashboard && (
        <div className="space-y-6">
          {renderSection("Open IPOs", dashboard.open, "text-green-400")}
          {renderSection("Upcoming IPOs", dashboard.upcoming, "")}
          {renderSection("Recently Listed", dashboard.recently_listed, "")}
          {hasAny && filterByBoard([...dashboard.open, ...dashboard.upcoming, ...dashboard.recently_listed], boardFilter).length === 0 && (
            <div className="text-center py-8 text-slate-400">No {boardFilter === "sme" ? "SME" : "Mainboard"} IPOs found. Try switching the filter or refresh GMP.</div>
          )}
          {!hasAny && (
            <div className="text-center py-8 text-slate-400">No IPOs tracked yet. Click &quot;Refresh GMP&quot; to fetch live data, or add one manually.</div>
          )}
        </div>
      )}

      {/* Data Source Info */}
      <div className="mt-8 p-4 bg-navy-800/30 rounded-xl border border-navy-700/50">
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Data Sources</h4>
        <div className="text-[11px] text-slate-500 space-y-1">
          <div><span className="text-slate-400 font-medium">GMP Data:</span> investorgain.com (primary), ipowatch.in (fallback) — refreshed every 30 minutes</div>
          <div><span className="text-slate-400 font-medium">IPO Type:</span> SME/Mainboard classification from ipowatch.in; inferred from issue size when unavailable (&#8805;100Cr = Mainboard)</div>
          <div><span className="text-slate-400 font-medium">Note:</span> GMP is an unofficial grey market indicator and may not reflect actual listing performance</div>
        </div>
      </div>
    </main>
  );
}
