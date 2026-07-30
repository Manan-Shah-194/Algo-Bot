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

export default function IPOPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [analysis, setAnalysis] = useState<IPOAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ company_name: "", symbol: "", issue_size: "", price_band_low: "", price_band_high: "", open_date: "", close_date: "", status: "upcoming", gmp: "", notes: "" });

  const loadDashboard = useCallback(async () => {
    const res = await fetch("/api/ipo?action=dashboard");
    setDashboard(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  async function refreshGMP() {
    setRefreshing(true);
    // Force fresh fetch by calling the live endpoint (cache will be populated)
    await fetch("/api/ipo?action=live");
    await loadDashboard();
    setRefreshing(false);
  }

  async function analyzeIPO(id: number) {
    if (id < 0) return; // Can't analyze live-only entries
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
        status: form.status, gmp: form.gmp ? Number(form.gmp) : null, notes: form.notes,
      }),
    });
    setShowAdd(false);
    setForm({ company_name: "", symbol: "", issue_size: "", price_band_low: "", price_band_high: "", open_date: "", close_date: "", status: "upcoming", gmp: "", notes: "" });
    loadDashboard();
  }

  async function removeIPO(id: number) {
    if (id < 0) return; // Can't delete live entries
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
    return (
      <div key={`${isLive ? "live" : "db"}-${ipo.id}`} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="font-medium text-sm text-navy-950 dark:text-white truncate">{ipo.company_name}</div>
              {isLive && (
                <span className="flex-shrink-0 text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold uppercase tracking-wider">
                  Live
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

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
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
          {dashboard.open.length > 0 && (
            <div><h3 className="font-semibold text-navy-950 dark:text-white mb-3 text-green-400">Open IPOs ({dashboard.open.length})</h3>
              <div className="space-y-2">{dashboard.open.map(renderIPOCard)}</div></div>
          )}
          {dashboard.upcoming.length > 0 && (
            <div><h3 className="font-semibold text-navy-950 dark:text-white mb-3">Upcoming IPOs ({dashboard.upcoming.length})</h3>
              <div className="space-y-2">{dashboard.upcoming.map(renderIPOCard)}</div></div>
          )}
          {dashboard.recently_listed.length > 0 && (
            <div><h3 className="font-semibold text-navy-950 dark:text-white mb-3">Recently Listed ({dashboard.recently_listed.length})</h3>
              <div className="space-y-2">{dashboard.recently_listed.map(renderIPOCard)}</div></div>
          )}
          {dashboard.upcoming.length === 0 && dashboard.open.length === 0 && dashboard.recently_listed.length === 0 && (
            <div className="text-center py-8 text-slate-400">No IPOs tracked yet. Click "Refresh GMP" to fetch live data, or add one manually.</div>
          )}
        </div>
      )}
    </main>
  );
}
