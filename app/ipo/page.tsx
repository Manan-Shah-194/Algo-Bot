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
  upcoming: IPOEntry[]; open: IPOEntry[]; closed: IPOEntry[]; recently_listed: IPOEntry[];
  live_count?: number;
  performance_stats: { total_listed_ytd: number; avg_listing_gain: number; positive_listings_pct: number; };
}

type BoardFilter = "all" | "mainboard" | "sme";
type StatusFilter = "all" | "open" | "upcoming" | "closed" | "listed";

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

function estimateAllotmentDate(closeDate: string | null): string | null {
  if (!closeDate) return null;
  const d = new Date(closeDate);
  if (isNaN(d.getTime())) return null;
  let businessDays = 0;
  while (businessDays < 6) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) businessDays++;
  }
  return d.toISOString().split("T")[0];
}

function estimateListingDate(closeDate: string | null): string | null {
  if (!closeDate) return null;
  const d = new Date(closeDate);
  if (isNaN(d.getTime())) return null;
  let businessDays = 0;
  while (businessDays < 8) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) businessDays++;
  }
  return d.toISOString().split("T")[0];
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "TBA";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  open: { label: "Open", color: "text-green-400", bg: "bg-green-500/15 border-green-500/30" },
  upcoming: { label: "Upcoming", color: "text-blue-400", bg: "bg-blue-500/15 border-blue-500/30" },
  closed: { label: "Closed", color: "text-orange-400", bg: "bg-orange-500/15 border-orange-500/30" },
  listed: { label: "Listed", color: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/30" },
};

export default function IPOPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [analysis, setAnalysis] = useState<IPOAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [boardFilter, setBoardFilter] = useState<BoardFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [form, setForm] = useState({ company_name: "", symbol: "", issue_size: "", price_band_low: "", price_band_high: "", open_date: "", close_date: "", status: "upcoming", gmp: "", notes: "", ipo_type: "Mainboard" });

  const loadDashboard = useCallback(async () => {
    const res = await fetch("/api/ipo?action=dashboard");
    const data = await res.json();
    if (!data.closed) data.closed = [];
    setDashboard(data);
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

  function toggleExpand(cardKey: string) {
    setExpandedId(expandedId === cardKey ? null : cardKey);
  }

  function getAllIPOs(): IPOEntry[] {
    if (!dashboard) return [];
    return [...dashboard.open, ...dashboard.upcoming, ...(dashboard.closed || []), ...dashboard.recently_listed];
  }

  function getFilteredIPOs(): { title: string; ipos: IPOEntry[]; color: string }[] {
    if (!dashboard) return [];
    const sections: { title: string; ipos: IPOEntry[]; color: string; status: string }[] = [
      { title: "Open IPOs", ipos: dashboard.open, color: "text-green-400", status: "open" },
      { title: "Upcoming IPOs", ipos: dashboard.upcoming, color: "text-blue-400", status: "upcoming" },
      { title: "Closed (Allotment Pending)", ipos: dashboard.closed || [], color: "text-orange-400", status: "closed" },
      { title: "Recently Listed", ipos: dashboard.recently_listed, color: "text-emerald-400", status: "listed" },
    ];

    return sections
      .filter(s => statusFilter === "all" || s.status === statusFilter)
      .map(s => ({ ...s, ipos: filterByBoard(s.ipos, boardFilter) }))
      .filter(s => s.ipos.length > 0);
  }

  function renderGMP(gmp: number | null, priceHigh: number | null) {
    if (gmp === null) return null;
    const color = gmp > 0 ? "text-green-400" : gmp < 0 ? "text-red-400" : "text-slate-400";
    const bgColor = gmp > 0 ? "bg-green-500/10" : gmp < 0 ? "bg-red-500/10" : "bg-slate-500/10";
    const sign = gmp > 0 ? "+" : "";
    const pct = priceHigh ? Math.round((gmp / priceHigh) * 1000) / 10 : null;
    return (
      <div className="flex items-center gap-1.5">
        <span className={`${color} ${bgColor} font-semibold text-xs px-2 py-0.5 rounded-md`}>
          GMP: {sign}{"₹"}{gmp}
        </span>
        {pct !== null && (
          <span className={`${color} text-[10px]`}>({sign}{pct}%)</span>
        )}
      </div>
    );
  }

  function renderIPOCard(ipo: IPOEntry) {
    const isLive = !!ipo.is_live;
    const board = classifyBoard(ipo);
    const cardKey = `${isLive ? "live" : "db"}-${ipo.id}`;
    const isExpanded = expandedId === cardKey;
    const statusCfg = STATUS_CONFIG[ipo.status] || STATUS_CONFIG.upcoming;
    const allotmentDate = estimateAllotmentDate(ipo.close_date);
    const estListingDate = ipo.listing_date || estimateListingDate(ipo.close_date);
    const hasDates = ipo.open_date || ipo.close_date;

    return (
      <div key={cardKey} className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 overflow-hidden shadow-sm">
        {/* Card Header - Clickable */}
        <div
          className="p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
          onClick={() => toggleExpand(cardKey)}
        >
          {/* Row 1: Name + Badges */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">{ipo.company_name}</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-semibold uppercase tracking-wider ${statusCfg.bg} ${statusCfg.color}`}>
                  {statusCfg.label}
                </span>
                {isLive && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold uppercase tracking-wider animate-pulse">
                    Live
                  </span>
                )}
                {board !== "unknown" && (
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold uppercase tracking-wider ${board === "sme" ? "bg-purple-500/15 text-purple-400 border border-purple-500/30" : "bg-sky-500/15 text-sky-400 border border-sky-500/30"}`}>
                    {board === "sme" ? "SME" : "Mainboard"}
                  </span>
                )}
              </div>
              {ipo.symbol && <div className="text-[10px] text-amber-500 dark:text-amber-400 mt-0.5">{ipo.symbol}</div>}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
              {!isLive && (
                <>
                  <button onClick={() => analyzeIPO(ipo.id)} className="text-[10px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 font-medium">Analyze</button>
                  <button onClick={() => removeIPO(ipo.id)} className="text-[10px] px-2.5 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 font-medium">Delete</button>
                </>
              )}
              <svg className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {/* Row 2: Price + Issue Size + GMP */}
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            {ipo.price_band_high && (
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {"₹"}{ipo.price_band_low}{ipo.price_band_low !== ipo.price_band_high ? ` – ₹${ipo.price_band_high}` : ""}
              </span>
            )}
            {ipo.issue_size && <span className="text-xs text-slate-500">{"₹"}{ipo.issue_size} Cr</span>}
            {renderGMP(ipo.gmp, ipo.price_band_high)}
          </div>

          {/* Row 3: Dates inline */}
          {hasDates ? (
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-2">
              {ipo.open_date && (
                <span className="text-[11px]">
                  <span className="text-slate-500">Open:</span>{" "}
                  <span className="text-slate-300 font-medium">{formatDate(ipo.open_date)}</span>
                </span>
              )}
              {ipo.close_date && ipo.close_date !== ipo.open_date && (
                <span className="text-[11px]">
                  <span className="text-slate-500">Close:</span>{" "}
                  <span className="text-slate-300 font-medium">{formatDate(ipo.close_date)}</span>
                </span>
              )}
              {allotmentDate && (
                <span className="text-[11px]">
                  <span className="text-slate-500">Allotment:</span>{" "}
                  <span className="text-amber-400 font-medium">{formatDate(allotmentDate)}</span>
                  <span className="text-slate-600 text-[9px] ml-0.5">(est)</span>
                </span>
              )}
              {estListingDate && (
                <span className="text-[11px]">
                  <span className="text-slate-500">Listing:</span>{" "}
                  <span className={`font-medium ${ipo.listing_date ? "text-green-400" : "text-amber-400"}`}>{formatDate(estListingDate)}</span>
                  {!ipo.listing_date && <span className="text-slate-600 text-[9px] ml-0.5">(est)</span>}
                </span>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-slate-600 mt-2">Dates not yet announced</div>
          )}

          {ipo.ai_summary && <div className="text-[10px] text-slate-500 mt-1.5">{ipo.ai_summary}</div>}
        </div>

        {/* Expanded Detail Panel */}
        {isExpanded && (
          <div className="border-t border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-[#0a0f1e] p-4 space-y-4">
            {/* Visual Timeline */}
            {hasDates && (
              <div>
                <h4 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-3">IPO Timeline</h4>
                <div className="flex items-center gap-0 overflow-x-auto pb-1">
                  {[
                    { label: "Open", date: ipo.open_date, color: "bg-blue-500", est: false },
                    { label: "Close", date: ipo.close_date, color: "bg-orange-500", est: false },
                    { label: "Allotment", date: allotmentDate, color: "bg-amber-500", est: true },
                    { label: "Listing", date: ipo.listing_date || estListingDate, color: "bg-green-500", est: !ipo.listing_date },
                  ].map((step, i) => (
                    <div key={step.label} className="flex items-center">
                      {i > 0 && <div className="w-8 h-[2px] bg-slate-300 dark:bg-slate-700 flex-shrink-0" />}
                      <div className="flex flex-col items-center flex-shrink-0 min-w-[72px]">
                        <div className={`w-2.5 h-2.5 rounded-full ${step.color} ${!step.date ? "opacity-25" : ""} ring-2 ring-offset-1 ring-offset-slate-50 dark:ring-offset-[#0a0f1e] ${step.date ? "ring-" + step.color.replace("bg-", "") + "/30" : "ring-transparent"}`} />
                        <span className="text-[10px] font-medium text-slate-400 mt-1">{step.label}</span>
                        <span className="text-[9px] text-slate-500">
                          {step.date ? formatDate(step.date) : "TBA"}
                        </span>
                        {step.date && step.est && <span className="text-[8px] text-slate-600">(estimated)</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Subscription Data */}
            {(ipo.subscription_retail || ipo.subscription_hni || ipo.subscription_qib) && (
              <div>
                <h4 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Subscription</h4>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Retail", val: ipo.subscription_retail },
                    { label: "HNI", val: ipo.subscription_hni },
                    { label: "QIB", val: ipo.subscription_qib },
                  ].map(s => (
                    <div key={s.label} className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                      <div className="text-[10px] text-slate-500">{s.label}</div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{s.val ? `${s.val}x` : "—"}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Listing Performance */}
            {(ipo.listing_price || ipo.current_price) && (
              <div>
                <h4 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Performance</h4>
                <div className="grid grid-cols-2 gap-2">
                  {ipo.listing_price && ipo.price_band_high && (() => {
                    const gainPct = ((ipo.listing_price! - ipo.price_band_high) / ipo.price_band_high * 100);
                    return (
                      <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                        <div className="text-[10px] text-slate-500">Listing Price</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{"₹"}{ipo.listing_price}</div>
                        <div className={`text-[10px] font-semibold ${gainPct >= 0 ? "text-green-400" : "text-red-400"}`}>
                          {gainPct >= 0 ? "+" : ""}{gainPct.toFixed(1)}%
                        </div>
                      </div>
                    );
                  })()}
                  {ipo.current_price && (
                    <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                      <div className="text-[10px] text-slate-500">Current Price</div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{"₹"}{ipo.current_price}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Key Info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                <div className="text-[10px] text-slate-500">Price Band</div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {ipo.price_band_high ? `₹${ipo.price_band_low}${ipo.price_band_low !== ipo.price_band_high ? ` – ₹${ipo.price_band_high}` : ""}` : "—"}
                </div>
              </div>
              <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                <div className="text-[10px] text-slate-500">Issue Size</div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{ipo.issue_size ? `₹${ipo.issue_size} Cr` : "—"}</div>
              </div>
              <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                <div className="text-[10px] text-slate-500">GMP</div>
                <div className={`text-xs font-bold ${ipo.gmp && ipo.gmp > 0 ? "text-green-400" : ipo.gmp && ipo.gmp < 0 ? "text-red-400" : "text-slate-400"}`}>
                  {ipo.gmp !== null ? `${ipo.gmp > 0 ? "+" : ""}₹${ipo.gmp}` : "—"}
                </div>
              </div>
              <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                <div className="text-[10px] text-slate-500">Type</div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{board !== "unknown" ? (board === "sme" ? "SME" : "Mainboard") : "—"}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const sections = getFilteredIPOs();
  const allIPOs = getAllIPOs();
  const statusCounts = {
    all: allIPOs.length,
    open: dashboard?.open.length || 0,
    upcoming: dashboard?.upcoming.length || 0,
    closed: dashboard?.closed?.length || 0,
    listed: dashboard?.recently_listed.length || 0,
  };

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">IPO Intelligence</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track, analyze &amp; manage IPO investments
            {dashboard?.live_count ? ` — ${dashboard.live_count} live IPOs` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={refreshGMP}
            disabled={refreshing}
            className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-white font-medium px-4 py-2 rounded-xl text-sm flex items-center gap-2"
          >
            <span className={refreshing ? "animate-spin inline-block" : ""}>&#x21bb;</span>
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <button onClick={() => setShowAdd(true)} className="bg-amber-500 hover:bg-amber-600 text-white font-semibold px-4 py-2 rounded-xl text-sm">+ Add IPO</button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 mb-3 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1 w-fit">
        {(["all", "open", "upcoming", "closed", "listed"] as StatusFilter[]).map(tab => (
          <button
            key={tab}
            onClick={() => setStatusFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === tab ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
          >
            {tab === "all" ? "All" : tab.charAt(0).toUpperCase() + tab.slice(1)}
            {statusCounts[tab] > 0 && <span className="ml-1 text-[10px] text-slate-400">({statusCounts[tab]})</span>}
          </button>
        ))}
      </div>

      {/* Board Filter */}
      <div className="flex items-center gap-1 mb-6 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1 w-fit">
        {(["all", "mainboard", "sme"] as BoardFilter[]).map(tab => (
          <button
            key={tab}
            onClick={() => setBoardFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${boardFilter === tab ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
          >
            {tab === "all" ? "All Types" : tab === "mainboard" ? "Mainboard" : "SME"}
          </button>
        ))}
      </div>

      {/* Add IPO Form */}
      {showAdd && (
        <div className="mb-6 bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Add IPO Manually</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <input value={form.company_name} onChange={e => setForm({ ...form, company_name: e.target.value })} placeholder="Company name *" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.symbol} onChange={e => setForm({ ...form, symbol: e.target.value })} placeholder="Symbol" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.issue_size} onChange={e => setForm({ ...form, issue_size: e.target.value })} placeholder="Issue size (Cr)" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.price_band_low} onChange={e => setForm({ ...form, price_band_low: e.target.value })} placeholder="Price band low" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.price_band_high} onChange={e => setForm({ ...form, price_band_high: e.target.value })} placeholder="Price band high" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.gmp} onChange={e => setForm({ ...form, gmp: e.target.value })} placeholder="GMP" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <div>
              <label className="text-[10px] text-slate-500 block mb-0.5">Open Date</label>
              <input value={form.open_date} onChange={e => setForm({ ...form, open_date: e.target.value })} type="date" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm w-full" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-0.5">Close Date</label>
              <input value={form.close_date} onChange={e => setForm({ ...form, close_date: e.target.value })} type="date" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm w-full" />
            </div>
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm">
              {["upcoming", "open", "closed", "listed"].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={form.ipo_type} onChange={e => setForm({ ...form, ipo_type: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm">
              <option value="Mainboard">Mainboard</option>
              <option value="SME">SME</option>
            </select>
          </div>
          <div className="flex gap-3">
            <button onClick={addIPO} disabled={!form.company_name} className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-semibold px-5 py-2 rounded-xl text-sm">Add</button>
            <button onClick={() => setShowAdd(false)} className="px-5 py-2 rounded-xl text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">Cancel</button>
          </div>
        </div>
      )}

      {/* Analysis Modal */}
      {analysis && (
        <div className="mb-6 bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">{analysis.entry.company_name} — Analysis</h3>
              <p className="text-xs text-slate-500">{analysis.valuation_assessment}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-sm font-bold px-3 py-1 rounded-xl ${analysis.ai_verdict === "subscribe" ? "bg-green-500/15 text-green-400" : analysis.ai_verdict === "avoid" ? "bg-red-500/15 text-red-400" : "bg-yellow-500/15 text-yellow-400"}`}>{analysis.ai_verdict.toUpperCase()}</span>
              <button onClick={() => setAnalysis(null)} className="text-xs text-slate-400 hover:text-slate-600">Close</button>
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">{analysis.ai_reasoning}</p>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {analysis.listing_gain_pct !== null && <div className="bg-slate-100 dark:bg-[#131b30] rounded-xl p-3 text-center"><div className={`text-lg font-bold ${analysis.listing_gain_pct >= 0 ? "text-green-400" : "text-red-400"}`}>{analysis.listing_gain_pct.toFixed(1)}%</div><div className="text-[10px] text-slate-500">Listing Gain</div></div>}
            {analysis.total_subscription !== null && <div className="bg-slate-100 dark:bg-[#131b30] rounded-xl p-3 text-center"><div className="text-lg font-bold text-amber-500">{analysis.total_subscription}x</div><div className="text-[10px] text-slate-500">Subscription</div></div>}
            {analysis.allotment_probability !== null && <div className="bg-slate-100 dark:bg-[#131b30] rounded-xl p-3 text-center"><div className="text-lg font-bold text-amber-500">{analysis.allotment_probability}%</div><div className="text-[10px] text-slate-500">Allotment Prob</div></div>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {analysis.strengths.length > 0 && <div><div className="text-xs font-semibold text-green-500 mb-1">Strengths</div>{analysis.strengths.map((s, i) => <div key={i} className="text-xs text-slate-600 dark:text-slate-400">+ {s}</div>)}</div>}
            {analysis.risk_factors.length > 0 && <div><div className="text-xs font-semibold text-red-500 mb-1">Risks</div>{analysis.risk_factors.map((r, i) => <div key={i} className="text-xs text-slate-600 dark:text-slate-400">- {r}</div>)}</div>}
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && <div className="text-center py-12 text-slate-500">Loading IPO dashboard...</div>}

      {/* IPO Sections */}
      {dashboard && (
        <div className="space-y-6">
          {sections.map(section => (
            <div key={section.title}>
              <h3 className={`font-semibold text-sm mb-3 ${section.color}`}>
                {section.title} ({section.ipos.length})
              </h3>
              <div className="space-y-2">{section.ipos.map(renderIPOCard)}</div>
            </div>
          ))}
          {sections.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              {allIPOs.length === 0
                ? <>No IPOs tracked yet. Click &quot;Refresh&quot; to fetch live data, or add one manually.</>
                : <>No IPOs match your current filters.</>
              }
            </div>
          )}
        </div>
      )}

      {/* Data Source Info */}
      <div className="mt-8 p-4 bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-200 dark:border-slate-700/40">
        <h4 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Data Sources</h4>
        <div className="text-[11px] text-slate-500 space-y-0.5">
          <div><span className="font-medium text-slate-600 dark:text-slate-400">GMP:</span> investorgain.com + ipowatch.in — refreshed every 30 min</div>
          <div><span className="font-medium text-slate-600 dark:text-slate-400">Dates:</span> ipowatch.in (open/close); allotment &amp; listing dates estimated (~6-8 business days after close) when not available</div>
          <div><span className="font-medium text-slate-600 dark:text-slate-400">Note:</span> GMP is unofficial grey market data — may not reflect actual listing performance</div>
        </div>
      </div>
    </main>
  );
}
