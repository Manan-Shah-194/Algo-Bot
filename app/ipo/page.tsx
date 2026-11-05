"use client";

import { useState, useEffect, useCallback } from "react";

interface IPOEntry {
  id: number; company_name: string; symbol: string | null; issue_size: number | null;
  price_band_low: number | null; price_band_high: number | null;
  open_date: string | null; close_date: string | null; listing_date: string | null;
  allotment_date: string | null;
  status: string; gmp: number | null; subscription_retail: number | null;
  subscription_hni: number | null; subscription_qib: number | null;
  listing_price: number | null; current_price: number | null;
  notes: string; ai_summary: string;
  is_live?: boolean;
  ipo_type?: string | null;
  detail_url?: string | null;
}

interface IPOAnalysis {
  entry: IPOEntry; listing_gain_pct: number | null; current_gain_pct: number | null;
  total_subscription: number | null; allotment_probability: number | null;
  risk_factors: string[]; strengths: string[]; valuation_assessment: string;
  ai_verdict: string; ai_reasoning: string;
}

interface IPOPeerComparison {
  name: string; eps: number | null; pe: number | null; ronw: number | null; nav: number | null;
}

interface IPOFinancials {
  revenue: { period: string; value: number }[];
  profit: { period: string; value: number }[];
  assets: { period: string; value: number }[];
  expenses: { period: string; value: number }[];
  eps: number | null; nav: number | null; roe: number | null; roce: number | null;
  pat_margin: number | null; ebitda_margin: number | null; debt_to_equity: number | null;
}

interface IPODetailData {
  company_name: string; detail_url: string | null;
  open_date: string | null; close_date: string | null; allotment_date: string | null; listing_date: string | null;
  lot_size: number | null; min_amount: number | null; issue_size: number | null;
  fresh_issue: string | null; offer_for_sale: string | null; listing_at: string | null;
  registrar: string | null; lead_managers: string | null;
  promoter_holding_pre: number | null; promoter_holding_post: number | null;
  qib_allocation: number | null; nii_allocation: number | null; retail_allocation: number | null;
  use_of_proceeds: string[]; company_description: string | null;
  financials: IPOFinancials | null; peers: IPOPeerComparison[];
}

interface IPOAIAnalysis {
  company_name: string;
  verdict: "strong_subscribe" | "subscribe" | "neutral" | "avoid" | "strong_avoid";
  confidence: number;
  score: number;
  listing_gain_estimate: { low: number; mid: number; high: number } | null;
  scores: { financials: number; valuation: number; gmp_sentiment: number; promoter_quality: number; business_quality: number; risk: number };
  strengths: string[];
  risks: string[];
  detailed_reasoning: string;
  should_apply: boolean;
  category_size: string;
  allotment_probability_estimate: string;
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

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "TBA";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function formatCr(val: number): string {
  if (val >= 100) return `₹${val.toFixed(0)} Cr`;
  return `₹${val.toFixed(2)} Cr`;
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
  const [details, setDetails] = useState<Record<string, { data: IPODetailData | null; loading: boolean; error: boolean }>>({});
  const [aiAnalyses, setAiAnalyses] = useState<Record<string, { data: IPOAIAnalysis | null; loading: boolean; error: boolean }>>({});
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
    try {
      // Clear all IPO caches and re-fetch
      await fetch("/api/ipo?action=refresh");
      // Re-load dashboard with fresh data
      await loadDashboard();
    } catch (e) {
      console.error("Refresh failed:", e);
    } finally {
      setRefreshing(false);
    }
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

  async function loadDetail(cardKey: string, detailUrl: string | null | undefined) {
    if (!detailUrl || details[cardKey]?.loading) return;
    setDetails(prev => ({ ...prev, [cardKey]: { data: null, loading: true, error: false } }));
    try {
      const res = await fetch(`/api/ipo?action=detail&url=${encodeURIComponent(detailUrl)}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setDetails(prev => ({ ...prev, [cardKey]: { data, loading: false, error: false } }));
    } catch {
      setDetails(prev => ({ ...prev, [cardKey]: { data: null, loading: false, error: true } }));
    }
  }

  function toggleExpand(cardKey: string, detailUrl: string | null | undefined) {
    if (expandedId === cardKey) {
      setExpandedId(null);
    } else {
      setExpandedId(cardKey);
      if (detailUrl && !details[cardKey]) {
        loadDetail(cardKey, detailUrl);
      }
    }
  }

  async function runAIAnalysis(cardKey: string, ipo: IPOEntry) {
    if (aiAnalyses[cardKey]?.loading) return;
    setAiAnalyses(prev => ({ ...prev, [cardKey]: { data: null, loading: true, error: false } }));
    try {
      const res = await fetch("/api/ipo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ai-analyze", entry: ipo }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setAiAnalyses(prev => ({ ...prev, [cardKey]: { data, loading: false, error: false } }));
    } catch {
      setAiAnalyses(prev => ({ ...prev, [cardKey]: { data: null, loading: false, error: true } }));
    }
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
    if (gmp === null) {
      return (
        <span className="text-slate-400 bg-slate-500/10 font-medium text-xs px-2.5 py-1 rounded-md">
          GMP: Awaited
        </span>
      );
    }
    const color = gmp > 0 ? "text-green-400" : gmp < 0 ? "text-red-400" : "text-slate-400";
    const bgColor = gmp > 0 ? "bg-green-500/10" : gmp < 0 ? "bg-red-500/10" : "bg-slate-500/10";
    const sign = gmp > 0 ? "+" : "";
    const pct = priceHigh ? Math.round((gmp / priceHigh) * 1000) / 10 : null;
    return (
      <div className="flex items-center gap-2">
        <span className={`${color} ${bgColor} font-semibold text-xs px-2.5 py-1 rounded-md`}>
          GMP: {sign}{"₹"}{gmp}
        </span>
        {pct !== null && <span className={`${color} text-xs`}>({sign}{pct}%)</span>}
      </div>
    );
  }

  function renderMetricCard(label: string, value: string | number | null, suffix?: string, colorClass?: string) {
    return (
      <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 text-center border border-slate-200 dark:border-slate-700/40">
        <div className="text-xs text-slate-500 mb-0.5">{label}</div>
        <div className={`text-sm font-bold ${colorClass || "text-slate-900 dark:text-white"}`}>
          {value !== null && value !== undefined ? `${value}${suffix || ""}` : "—"}
        </div>
      </div>
    );
  }

  function renderIPOCard(ipo: IPOEntry) {
    const isLive = !!ipo.is_live;
    const board = classifyBoard(ipo);
    const cardKey = `${isLive ? "live" : "db"}-${ipo.id}`;
    const isExpanded = expandedId === cardKey;
    const statusCfg = STATUS_CONFIG[ipo.status] || STATUS_CONFIG.upcoming;
    const detailUrl = (ipo as any).detail_url as string | null;
    const det = details[cardKey];
    const d = det?.data;
    const hasDates = ipo.open_date || ipo.close_date || d?.open_date;

    const openDate = d?.open_date || ipo.open_date;
    const closeDate = d?.close_date || ipo.close_date;
    const allotmentDate = d?.allotment_date || ipo.allotment_date;
    const listingDate = d?.listing_date || ipo.listing_date;

    return (
      <div key={cardKey} className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 overflow-hidden shadow-sm">
        {/* Card Header */}
        <div className="p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors" onClick={() => toggleExpand(cardKey, detailUrl)}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-base text-slate-900 dark:text-white truncate">{ipo.company_name}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold uppercase tracking-wider ${statusCfg.bg} ${statusCfg.color}`}>{statusCfg.label}</span>
                {isLive && <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold uppercase tracking-wider animate-pulse">Live</span>}
                {board !== "unknown" && <span className={`text-xs px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider ${board === "sme" ? "bg-purple-500/15 text-purple-400 border border-purple-500/30" : "bg-sky-500/15 text-sky-400 border border-sky-500/30"}`}>{board === "sme" ? "SME" : "Mainboard"}</span>}
              </div>
              {ipo.symbol && <div className="text-xs text-amber-500 dark:text-amber-400 mt-0.5">{ipo.symbol}</div>}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
              {!isLive && (
                <>
                  <button onClick={() => analyzeIPO(ipo.id)} className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 font-medium">Analyze</button>
                  <button onClick={() => removeIPO(ipo.id)} className="text-xs px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 font-medium">Delete</button>
                </>
              )}
              <svg className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          <div className="flex items-center gap-3 mt-2.5 flex-wrap">
            {ipo.price_band_high && <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{"₹"}{ipo.price_band_low}{ipo.price_band_low !== ipo.price_band_high ? ` – ₹${ipo.price_band_high}` : ""}</span>}
            {ipo.issue_size && <span className="text-sm text-slate-500">{"₹"}{ipo.issue_size} Cr</span>}
            {renderGMP(ipo.gmp, ipo.price_band_high)}
          </div>

          {(openDate || closeDate) ? (
            <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2.5">
              {openDate && <span className="text-xs"><span className="text-slate-500">Open:</span> <span className="text-slate-700 dark:text-slate-300 font-medium">{formatDate(openDate)}</span></span>}
              {closeDate && closeDate !== openDate && <span className="text-xs"><span className="text-slate-500">Close:</span> <span className="text-slate-700 dark:text-slate-300 font-medium">{formatDate(closeDate)}</span></span>}
              {allotmentDate && <span className="text-xs"><span className="text-slate-500">Allotment:</span> <span className="text-amber-500 dark:text-amber-400 font-medium">{formatDate(allotmentDate)}</span></span>}
              {listingDate && <span className="text-xs"><span className="text-slate-500">Listing:</span> <span className="text-green-600 dark:text-green-400 font-medium">{formatDate(listingDate)}</span></span>}
            </div>
          ) : (
            <div className="text-xs text-slate-500 mt-2.5">Dates not yet announced</div>
          )}
          {ipo.ai_summary && <div className="text-xs text-slate-500 mt-2">{ipo.ai_summary}</div>}
        </div>

        {/* Expanded Detail */}
        {isExpanded && (
          <div className="border-t border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-[#0a0f1e] p-4 space-y-5">
            {/* AI Analysis Button */}
            {(() => {
              const ai = aiAnalyses[cardKey];
              return (
                <div>
                  {!ai && (
                    <button onClick={(e) => { e.stopPropagation(); runAIAnalysis(cardKey, ipo); }}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-md">
                      <span className="text-base">&#x2728;</span> AI Analysis — Should I Apply?
                    </button>
                  )}
                  {ai?.loading && (
                    <div className="text-center py-4">
                      <div className="inline-flex items-center gap-2 text-sm text-amber-500">
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                        Analyzing financials, GMP, peers, valuations...
                      </div>
                    </div>
                  )}
                  {ai?.error && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-red-400">AI analysis failed</span>
                      <button onClick={(e) => { e.stopPropagation(); runAIAnalysis(cardKey, ipo); }} className="text-xs text-amber-500 underline">Retry</button>
                    </div>
                  )}
                  {ai?.data && (() => {
                    const a = ai.data;
                    const verdictConfig: Record<string, { label: string; color: string; bg: string }> = {
                      strong_subscribe: { label: "STRONG SUBSCRIBE", color: "text-green-400", bg: "bg-green-500/15 border-green-500/40" },
                      subscribe: { label: "SUBSCRIBE", color: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/40" },
                      neutral: { label: "NEUTRAL", color: "text-yellow-400", bg: "bg-yellow-500/15 border-yellow-500/40" },
                      avoid: { label: "AVOID", color: "text-red-400", bg: "bg-red-500/15 border-red-500/40" },
                      strong_avoid: { label: "STRONG AVOID", color: "text-red-500", bg: "bg-red-500/20 border-red-500/50" },
                    };
                    const vc = verdictConfig[a.verdict] || verdictConfig.neutral;

                    return (
                      <div className="space-y-4">
                        {/* Verdict Banner */}
                        <div className={`rounded-xl border-2 ${vc.bg} p-4`}>
                          <div className="flex items-center justify-between">
                            <div>
                              <span className={`text-lg font-bold ${vc.color}`}>{vc.label}</span>
                              <div className="text-sm text-slate-500 mt-0.5">
                                {a.should_apply ? "Apply" : "Skip"} — {a.category_size === "both" ? "Retail + HNI" : a.category_size === "retail" ? "Retail category" : a.category_size === "hni" ? "HNI category" : "Not recommended"}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-2xl font-bold text-slate-900 dark:text-white">{a.score}<span className="text-sm text-slate-400">/100</span></div>
                              <div className="text-xs text-slate-500">{a.confidence}% confidence</div>
                            </div>
                          </div>
                          {a.listing_gain_estimate && (
                            <div className="mt-3 flex gap-3">
                              <div className="text-center flex-1 bg-white/50 dark:bg-white/5 rounded-lg py-2">
                                <div className="text-xs text-slate-500">Bear Case</div>
                                <div className={`text-sm font-bold ${a.listing_gain_estimate.low >= 0 ? "text-green-500" : "text-red-400"}`}>
                                  {a.listing_gain_estimate.low >= 0 ? "+" : ""}₹{a.listing_gain_estimate.low}
                                </div>
                              </div>
                              <div className="text-center flex-1 bg-white/50 dark:bg-white/5 rounded-lg py-2">
                                <div className="text-xs text-slate-500">Expected</div>
                                <div className={`text-base font-bold ${a.listing_gain_estimate.mid >= 0 ? "text-green-500" : "text-red-400"}`}>
                                  {a.listing_gain_estimate.mid >= 0 ? "+" : ""}₹{a.listing_gain_estimate.mid}
                                </div>
                              </div>
                              <div className="text-center flex-1 bg-white/50 dark:bg-white/5 rounded-lg py-2">
                                <div className="text-xs text-slate-500">Bull Case</div>
                                <div className={`text-sm font-bold ${a.listing_gain_estimate.high >= 0 ? "text-green-500" : "text-red-400"}`}>
                                  {a.listing_gain_estimate.high >= 0 ? "+" : ""}₹{a.listing_gain_estimate.high}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Factor Scores */}
                        <div>
                          <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Factor Scores</h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {[
                              { label: "Financials", val: a.scores.financials },
                              { label: "Valuation", val: a.scores.valuation },
                              { label: "GMP & Sentiment", val: a.scores.gmp_sentiment },
                              { label: "Promoter Quality", val: a.scores.promoter_quality },
                              { label: "Business Quality", val: a.scores.business_quality },
                              { label: "Safety (Risk)", val: a.scores.risk },
                            ].map(f => (
                              <div key={f.label} className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 border border-slate-200 dark:border-slate-700/40">
                                <div className="text-xs text-slate-500 mb-1">{f.label}</div>
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                    <div className={`h-full rounded-full ${f.val >= 70 ? "bg-green-500" : f.val >= 40 ? "bg-amber-500" : "bg-red-500"}`} style={{ width: `${f.val}%` }} />
                                  </div>
                                  <span className={`text-xs font-bold ${f.val >= 70 ? "text-green-500" : f.val >= 40 ? "text-amber-500" : "text-red-400"}`}>{f.val}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Strengths & Risks */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {a.strengths.length > 0 && (
                            <div className="bg-green-50 dark:bg-green-500/5 rounded-lg p-3 border border-green-200 dark:border-green-500/20">
                              <div className="text-xs font-semibold text-green-600 dark:text-green-400 uppercase tracking-wider mb-1.5">Strengths</div>
                              {a.strengths.map((s, i) => <div key={i} className="text-xs text-slate-700 dark:text-slate-300 flex gap-1.5 mb-1"><span className="text-green-500 flex-shrink-0">+</span>{s}</div>)}
                            </div>
                          )}
                          {a.risks.length > 0 && (
                            <div className="bg-red-50 dark:bg-red-500/5 rounded-lg p-3 border border-red-200 dark:border-red-500/20">
                              <div className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-wider mb-1.5">Risks</div>
                              {a.risks.map((r, i) => <div key={i} className="text-xs text-slate-700 dark:text-slate-300 flex gap-1.5 mb-1"><span className="text-red-400 flex-shrink-0">-</span>{r}</div>)}
                            </div>
                          )}
                        </div>

                        {/* Allotment Probability */}
                        <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
                          <div className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">Allotment Probability</div>
                          <div className="text-xs text-slate-700 dark:text-slate-300">{a.allotment_probability_estimate}</div>
                        </div>

                        {/* Detailed Reasoning */}
                        <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
                          <div className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">AI Reasoning</div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">{a.detailed_reasoning}</div>
                        </div>

                        <button onClick={(e) => { e.stopPropagation(); runAIAnalysis(cardKey, ipo); }}
                          className="text-sm text-amber-500 hover:text-amber-400 underline font-medium">Re-analyze</button>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {det?.loading && <div className="text-xs text-slate-500 animate-pulse py-4 text-center">Loading company details, financials &amp; peer comparison...</div>}
            {det?.error && !det.data && <div className="text-xs text-slate-500 py-2">Could not load details from ipowatch.in</div>}
            {!detailUrl && !det && <div className="text-xs text-slate-500 py-2">Detail page not available for this IPO</div>}

            {/* Timeline */}
            {(openDate || closeDate || allotmentDate || listingDate) && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">IPO Timeline</h4>
                <div className="flex items-center gap-0 overflow-x-auto pb-1">
                  {[
                    { label: "Open", date: openDate, color: "bg-blue-500" },
                    { label: "Close", date: closeDate, color: "bg-orange-500" },
                    { label: "Allotment", date: allotmentDate, color: "bg-amber-500" },
                    { label: "Listing", date: listingDate, color: "bg-green-500" },
                  ].map((step, i) => (
                    <div key={step.label} className="flex items-center">
                      {i > 0 && <div className="w-8 h-[2px] bg-slate-300 dark:bg-slate-700 flex-shrink-0" />}
                      <div className="flex flex-col items-center flex-shrink-0 min-w-[72px]">
                        <div className={`w-2.5 h-2.5 rounded-full ${step.color} ${!step.date ? "opacity-25" : ""}`} />
                        <span className="text-xs font-medium text-slate-500 mt-1">{step.label}</span>
                        <span className="text-xs text-slate-400">{step.date ? formatDate(step.date) : "TBA"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* IPO Details Grid */}
            {d && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">IPO Details</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {renderMetricCard("Lot Size", d.lot_size, " shares")}
                  {renderMetricCard("Min Amount", d.min_amount ? `₹${d.min_amount.toLocaleString()}` : null)}
                  {renderMetricCard("Issue Size", d.issue_size ? `₹${d.issue_size} Cr` : (ipo.issue_size ? `₹${ipo.issue_size} Cr` : null))}
                  {renderMetricCard("Listing At", d.listing_at)}
                </div>
                {(d.fresh_issue || d.offer_for_sale) && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {d.fresh_issue && renderMetricCard("Fresh Issue", d.fresh_issue)}
                    {d.offer_for_sale && renderMetricCard("Offer for Sale", d.offer_for_sale)}
                  </div>
                )}
              </div>
            )}

            {/* Investor Allocation */}
            {d && (d.qib_allocation || d.nii_allocation || d.retail_allocation) && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Investor Allocation</h4>
                <div className="grid grid-cols-3 gap-2">
                  {renderMetricCard("QIB", d.qib_allocation, "%")}
                  {renderMetricCard("NII/HNI", d.nii_allocation, "%")}
                  {renderMetricCard("Retail", d.retail_allocation, "%")}
                </div>
              </div>
            )}

            {/* Promoter Holding */}
            {d && (d.promoter_holding_pre || d.promoter_holding_post) && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Promoter Holding</h4>
                <div className="grid grid-cols-2 gap-2">
                  {renderMetricCard("Pre-IPO", d.promoter_holding_pre, "%")}
                  {renderMetricCard("Post-IPO", d.promoter_holding_post, "%")}
                </div>
              </div>
            )}

            {/* Financials */}
            {d?.financials && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Financial Performance</h4>

                {/* Key Metrics */}
                {(d.financials.eps || d.financials.roe || d.financials.roce || d.financials.pat_margin) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                    {d.financials.eps !== null && renderMetricCard("EPS", `₹${d.financials.eps}`)}
                    {d.financials.roe !== null && renderMetricCard("ROE", d.financials.roe, "%", d.financials.roe > 15 ? "text-green-500" : undefined)}
                    {d.financials.roce !== null && renderMetricCard("ROCE", d.financials.roce, "%", d.financials.roce > 15 ? "text-green-500" : undefined)}
                    {d.financials.nav !== null && renderMetricCard("NAV", `₹${d.financials.nav}`)}
                    {d.financials.pat_margin !== null && renderMetricCard("PAT Margin", d.financials.pat_margin, "%")}
                    {d.financials.ebitda_margin !== null && renderMetricCard("EBITDA Margin", d.financials.ebitda_margin, "%")}
                    {d.financials.debt_to_equity !== null && renderMetricCard("Debt/Equity", d.financials.debt_to_equity, "", d.financials.debt_to_equity < 0.5 ? "text-green-500" : d.financials.debt_to_equity > 1 ? "text-red-400" : undefined)}
                  </div>
                )}

                {/* Revenue & Profit Table */}
                {(d.financials.revenue.length > 0 || d.financials.profit.length > 0) && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-700/50">
                          <th className="text-left py-1.5 pr-3 font-medium">Period</th>
                          {d.financials.revenue.length > 0 && <th className="text-right py-1.5 px-2 font-medium">Revenue</th>}
                          {d.financials.expenses.length > 0 && <th className="text-right py-1.5 px-2 font-medium">Expenses</th>}
                          {d.financials.profit.length > 0 && <th className="text-right py-1.5 px-2 font-medium">PAT</th>}
                          {d.financials.assets.length > 0 && <th className="text-right py-1.5 px-2 font-medium">Assets</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {(d.financials.revenue.length > 0 ? d.financials.revenue : d.financials.profit).map((r, idx) => {
                          const period = r.period;
                          const rev = d.financials!.revenue.find(x => x.period === period);
                          const exp = d.financials!.expenses.find(x => x.period === period);
                          const pat = d.financials!.profit.find(x => x.period === period);
                          const asset = d.financials!.assets.find(x => x.period === period);
                          return (
                            <tr key={period} className="border-b border-slate-100 dark:border-slate-800/50">
                              <td className="py-1.5 pr-3 font-medium text-slate-700 dark:text-slate-300">{period}</td>
                              {d.financials!.revenue.length > 0 && <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{rev ? formatCr(rev.value) : "—"}</td>}
                              {d.financials!.expenses.length > 0 && <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{exp ? formatCr(exp.value) : "—"}</td>}
                              {d.financials!.profit.length > 0 && (
                                <td className={`text-right py-1.5 px-2 font-medium ${pat && pat.value > 0 ? "text-green-600 dark:text-green-400" : "text-red-500"}`}>
                                  {pat ? formatCr(pat.value) : "—"}
                                </td>
                              )}
                              {d.financials!.assets.length > 0 && <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{asset ? formatCr(asset.value) : "—"}</td>}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Peer Comparison */}
            {d?.peers && d.peers.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Peer Comparison</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-700/50">
                        <th className="text-left py-1.5 pr-3 font-medium">Company</th>
                        <th className="text-right py-1.5 px-2 font-medium">EPS</th>
                        <th className="text-right py-1.5 px-2 font-medium">P/E</th>
                        <th className="text-right py-1.5 px-2 font-medium">RoNW %</th>
                        <th className="text-right py-1.5 px-2 font-medium">NAV</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Show IPO company first if we have its data */}
                      {d.financials?.eps && (
                        <tr className="border-b border-slate-100 dark:border-slate-800/50 bg-amber-50 dark:bg-amber-500/5">
                          <td className="py-1.5 pr-3 font-semibold text-amber-700 dark:text-amber-400">{ipo.company_name} (IPO)</td>
                          <td className="text-right py-1.5 px-2 text-amber-700 dark:text-amber-400">{d.financials.eps ? `₹${d.financials.eps}` : "—"}</td>
                          <td className="text-right py-1.5 px-2 text-amber-700 dark:text-amber-400">{d.financials.eps && ipo.price_band_high ? (ipo.price_band_high / d.financials.eps).toFixed(1) : "—"}</td>
                          <td className="text-right py-1.5 px-2 text-amber-700 dark:text-amber-400">{d.financials.roe ? `${d.financials.roe}%` : "—"}</td>
                          <td className="text-right py-1.5 px-2 text-amber-700 dark:text-amber-400">{d.financials.nav ? `₹${d.financials.nav}` : "—"}</td>
                        </tr>
                      )}
                      {d.peers.map((p, i) => (
                        <tr key={i} className="border-b border-slate-100 dark:border-slate-800/50">
                          <td className="py-1.5 pr-3 font-medium text-slate-700 dark:text-slate-300">{p.name}</td>
                          <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{p.eps !== null ? `₹${p.eps}` : "—"}</td>
                          <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{p.pe !== null ? p.pe.toFixed(1) : "—"}</td>
                          <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{p.ronw !== null ? `${p.ronw}%` : "—"}</td>
                          <td className="text-right py-1.5 px-2 text-slate-600 dark:text-slate-400">{p.nav !== null ? `₹${p.nav}` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Lead Managers / Registrar */}
            {d && (d.registrar || d.lead_managers) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {d.lead_managers && (
                  <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 border border-slate-200 dark:border-slate-700/40">
                    <div className="text-xs text-slate-500 mb-0.5">Lead Managers</div>
                    <div className="text-xs text-slate-700 dark:text-slate-300">{d.lead_managers}</div>
                  </div>
                )}
                {d.registrar && (
                  <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 border border-slate-200 dark:border-slate-700/40">
                    <div className="text-xs text-slate-500 mb-0.5">Registrar</div>
                    <div className="text-xs text-slate-700 dark:text-slate-300">{d.registrar}</div>
                  </div>
                )}
              </div>
            )}

            {/* Company Description */}
            {d?.company_description && (
              <div className="text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
                <div className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">About Company</div>
                {d.company_description}
              </div>
            )}

            {/* Subscription if available */}
            {(ipo.subscription_retail || ipo.subscription_hni || ipo.subscription_qib) && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Subscription</h4>
                <div className="grid grid-cols-3 gap-2">
                  {renderMetricCard("Retail", ipo.subscription_retail ? `${ipo.subscription_retail}x` : null)}
                  {renderMetricCard("HNI", ipo.subscription_hni ? `${ipo.subscription_hni}x` : null)}
                  {renderMetricCard("QIB", ipo.subscription_qib ? `${ipo.subscription_qib}x` : null)}
                </div>
              </div>
            )}

            {/* Listing Performance */}
            {(ipo.listing_price || ipo.current_price) && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Performance</h4>
                <div className="grid grid-cols-2 gap-2">
                  {ipo.listing_price && ipo.price_band_high && (() => {
                    const gainPct = ((ipo.listing_price! - ipo.price_band_high) / ipo.price_band_high * 100);
                    return renderMetricCard("Listing Price", `₹${ipo.listing_price}`, ` (${gainPct >= 0 ? "+" : ""}${gainPct.toFixed(1)}%)`, gainPct >= 0 ? "text-green-500" : "text-red-400");
                  })()}
                  {ipo.current_price && renderMetricCard("Current Price", `₹${ipo.current_price}`)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const sections = getFilteredIPOs();
  const allIPOs = dashboard ? [...dashboard.open, ...dashboard.upcoming, ...(dashboard.closed || []), ...dashboard.recently_listed] : [];
  const statusCounts = {
    all: allIPOs.length,
    open: dashboard?.open.length || 0,
    upcoming: dashboard?.upcoming.length || 0,
    closed: dashboard?.closed?.length || 0,
    listed: dashboard?.recently_listed.length || 0,
  };

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">IPO Intelligence</h1>
          <p className="text-sm text-slate-500 mt-1">
            Track, analyze &amp; manage IPOs — click any card for financials, peer comparison &amp; full details
            {dashboard?.live_count ? <span className="text-emerald-500 font-medium"> — {dashboard.live_count} live</span> : ""}
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button onClick={refreshGMP} disabled={refreshing}
            className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-white font-medium px-5 py-2.5 rounded-xl text-sm flex items-center gap-2 transition-colors">
            <span className={refreshing ? "animate-spin inline-block" : ""}>&#x21bb;</span>
            {refreshing ? "Refreshing..." : "Refresh GMP"}
          </button>
          <button onClick={() => setShowAdd(true)} className="bg-amber-500 hover:bg-amber-600 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors">+ Add IPO</button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1">
          {(["all", "open", "upcoming", "closed", "listed"] as StatusFilter[]).map(tab => (
            <button key={tab} onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === tab ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}>
              {tab === "all" ? "All" : tab.charAt(0).toUpperCase() + tab.slice(1)}
              {statusCounts[tab] > 0 && <span className="ml-1 text-xs text-slate-400">({statusCounts[tab]})</span>}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1">
          {(["all", "mainboard", "sme"] as BoardFilter[]).map(tab => (
            <button key={tab} onClick={() => setBoardFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${boardFilter === tab ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}>
              {tab === "all" ? "All Types" : tab === "mainboard" ? "Mainboard" : "SME"}
            </button>
          ))}
        </div>
      </div>

      {/* Add IPO Form */}
      {showAdd && (
        <div className="mb-6 bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Add IPO Manually</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <input value={form.company_name} onChange={e => setForm({ ...form, company_name: e.target.value })} placeholder="Company name *" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.symbol} onChange={e => setForm({ ...form, symbol: e.target.value })} placeholder="Symbol" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.issue_size} onChange={e => setForm({ ...form, issue_size: e.target.value })} placeholder="Issue size (Cr)" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.price_band_low} onChange={e => setForm({ ...form, price_band_low: e.target.value })} placeholder="Price low" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.price_band_high} onChange={e => setForm({ ...form, price_band_high: e.target.value })} placeholder="Price high" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.gmp} onChange={e => setForm({ ...form, gmp: e.target.value })} placeholder="GMP" type="number" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm" />
            <div><label className="text-xs text-slate-500 block mb-0.5">Open Date</label><input value={form.open_date} onChange={e => setForm({ ...form, open_date: e.target.value })} type="date" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm w-full" /></div>
            <div><label className="text-xs text-slate-500 block mb-0.5">Close Date</label><input value={form.close_date} onChange={e => setForm({ ...form, close_date: e.target.value })} type="date" className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131b30] text-slate-900 dark:text-slate-100 rounded-xl text-sm w-full" /></div>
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
              <h3 className="font-semibold text-slate-900 dark:text-white">{analysis.entry.company_name}</h3>
              <p className="text-xs text-slate-500">{analysis.valuation_assessment}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-sm font-bold px-3 py-1 rounded-xl ${analysis.ai_verdict === "subscribe" ? "bg-green-500/15 text-green-500" : analysis.ai_verdict === "avoid" ? "bg-red-500/15 text-red-400" : "bg-yellow-500/15 text-yellow-500"}`}>{analysis.ai_verdict.toUpperCase()}</span>
              <button onClick={() => setAnalysis(null)} className="text-xs text-slate-400 hover:text-slate-600">Close</button>
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">{analysis.ai_reasoning}</p>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {analysis.listing_gain_pct !== null && renderMetricCard("Listing Gain", `${analysis.listing_gain_pct.toFixed(1)}%`, "", analysis.listing_gain_pct >= 0 ? "text-green-500" : "text-red-400")}
            {analysis.total_subscription !== null && renderMetricCard("Subscription", `${analysis.total_subscription}x`)}
            {analysis.allotment_probability !== null && renderMetricCard("Allotment Prob", `${analysis.allotment_probability}%`)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {analysis.strengths.length > 0 && <div><div className="text-xs font-semibold text-green-500 mb-1">Strengths</div>{analysis.strengths.map((s, i) => <div key={i} className="text-xs text-slate-600 dark:text-slate-400">+ {s}</div>)}</div>}
            {analysis.risk_factors.length > 0 && <div><div className="text-xs font-semibold text-red-500 mb-1">Risks</div>{analysis.risk_factors.map((r, i) => <div key={i} className="text-xs text-slate-600 dark:text-slate-400">- {r}</div>)}</div>}
          </div>
        </div>
      )}

      {loading && <div className="text-center py-12 text-slate-500">Loading IPO dashboard...</div>}

      {dashboard && (
        <div className="space-y-6">
          {sections.map(section => (
            <div key={section.title}>
              <h3 className={`font-semibold text-sm mb-3 ${section.color}`}>{section.title} ({section.ipos.length})</h3>
              <div className="space-y-2">{section.ipos.map(renderIPOCard)}</div>
            </div>
          ))}
          {sections.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              {allIPOs.length === 0 ? <>No IPOs tracked yet. Click &quot;Refresh&quot; to fetch live data.</> : <>No IPOs match your current filters.</>}
            </div>
          )}
        </div>
      )}

      <div className="mt-10 p-5 bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-200 dark:border-slate-700/40">
        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Data Sources</h4>
        <div className="text-sm text-slate-500 space-y-1">
          <div><span className="font-medium text-slate-600 dark:text-slate-400">GMP:</span> ipocentral.in + investorgain.com + ipowatch.in — merged, refreshed every 30 min</div>
          <div><span className="font-medium text-slate-600 dark:text-slate-400">Details:</span> ipocentral.in &amp; ipowatch.in — financials, peer comparison, dates, lot size, allocation</div>
          <div><span className="font-medium text-slate-600 dark:text-slate-400">Note:</span> GMP is unofficial grey market data — may not reflect actual listing performance</div>
        </div>
      </div>
    </main>
  );
}
