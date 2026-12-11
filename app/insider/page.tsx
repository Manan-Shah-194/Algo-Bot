"use client";

import { useEffect, useState } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";

type MarketActivity = { as_of_date: string; fii_buy: number; fii_sell: number; fii_net: number; fii_net_pct: number; dii_buy: number; dii_sell: number; dii_net: number; dii_net_pct: number; combined_net: number };
type CompanyActivity = { symbol: string; reported_buy: number; reported_sell: number; reported_net: number; fii_buy: number; fii_sell: number; fii_net: number; dii_buy: number; dii_sell: number; dii_net: number; total_value: number; deal_count: number; last_date: string };
type CompanyResponse = { as_of_date: string; top_buying: CompanyActivity[]; top_selling: CompanyActivity[]; coverage_note: string };
type QuarterlyShareholding = { quarter_end: string; quarter_label: string; filing_date: string | null; submission_date: string | null; source_url: string | null; promoter_pct: number | null; fii_pct: number | null; dii_pct: number | null; public_pct: number | null; pledge_pct: number | null };
type QuarterlyCompany = { symbol: string; quarters: QuarterlyShareholding[]; latest_quarter: string; fii_change_qoq: number | null; fii_rel_change_qoq?: number | null; dii_change_qoq: number | null; dii_rel_change_qoq?: number | null; fii_change_period: number | null; dii_change_period: number | null; combined_change_qoq: number | null; combined_change_period: number | null; data_quality: string };
type QuarterlyResponse = { as_of_date: string; quarter_ends: string[]; companies: QuarterlyCompany[]; top_fii_increase: QuarterlyCompany[]; top_fii_decrease: QuarterlyCompany[]; top_dii_increase: QuarterlyCompany[]; top_dii_decrease: QuarterlyCompany[]; top_combined_increase: QuarterlyCompany[]; top_combined_decrease: QuarterlyCompany[]; top_combined_movement: QuarterlyCompany[]; coverage_note: string };
type IndividualAnalysis = { ticker: string; name: string; ownership_trends?: { category: string; current_pct: number; prev_pct?: number | null; change_1q: number; rel_change_1q?: number | null; change_1y: number; trend: string }[]; quarterly_shareholding: QuarterlyShareholding[]; recent_transactions: { category: string; type: "buy" | "sell"; shares: number; value: number; date: string; person_name?: string }[]; signals: { type: string; message: string; significance: string }[]; confidence_impact: string; ai_summary: string; as_of_date: string; data_source: string; coverage_note: string };

function crore(value: number): string { return "₹" + (Math.abs(value) / 1e7).toFixed(2) + " Cr"; }
function signedCrore(value: number): string { return (value >= 0 ? "+" : "-") + crore(value); }
function marketCrore(value: number): string { return "₹" + Math.abs(value).toFixed(0) + " Cr"; }
function signedMarketCrore(value: number): string { return (value >= 0 ? "+" : "-") + marketCrore(value); }
function formatDate(value: string): string { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); }
function percentage(value: number | null): string { return value === null || value === undefined ? "—" : `${value.toFixed(2)}%`; }
function pointChange(value: number | null): string { return value === null || value === undefined ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(2)}% stake`; }
function relPct(value: number | null | undefined): string { return value === null || value === undefined ? "" : `(${value >= 0 ? "+" : ""}${value.toFixed(1)}% QoQ)`; }
function calcQoq(curr: number | null, prev: number | null): { pp: number | null; rel: number | null } {
  if (curr === null || prev === null) return { pp: null, rel: null };
  const pp = Math.round((curr - prev) * 100) / 100;
  const rel = prev > 0 ? Math.round(((curr - prev) / prev) * 1000) / 10 : null;
  return { pp, rel };
}
function changeClass(value: number | null): string { return value === null || value === undefined ? "text-slate-500" : value >= 0 ? "text-emerald-400" : "text-red-400"; }

function CompanyTable({ rows }: { rows: CompanyActivity[] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-200 dark:border-navy-700"><th className="text-left py-2 text-xs text-slate-400">Company</th><th className="text-right py-2 text-xs text-slate-400">Reported net*</th><th className="text-right py-2 text-xs text-slate-400">FII net<br /><span className="font-normal">identified</span></th><th className="text-right py-2 text-xs text-slate-400">DII net<br /><span className="font-normal">identified</span></th><th className="text-right py-2 text-xs text-slate-400">Deal value</th><th className="text-right py-2 text-xs text-slate-400">Deal count</th></tr></thead><tbody>{rows.map(row => <tr key={row.symbol} className="border-b border-slate-100 dark:border-navy-700/50"><td className="py-2.5"><a href={"/stock/" + encodeURIComponent(row.symbol)} className="font-semibold text-navy-950 dark:text-white hover:text-gold-400">{row.symbol}</a><div className="text-[10px] text-slate-500">{formatDate(row.last_date)}</div></td><td className={"py-2.5 text-right font-medium " + (row.reported_net >= 0 ? "text-emerald-400" : "text-red-400")}>{signedCrore(row.reported_net)}</td><td className={"py-2.5 text-right " + (row.fii_net >= 0 ? "text-emerald-400" : "text-red-400")}>{row.fii_net ? signedCrore(row.fii_net) : "—"}</td><td className={"py-2.5 text-right " + (row.dii_net >= 0 ? "text-emerald-400" : "text-red-400")}>{row.dii_net ? signedCrore(row.dii_net) : "—"}</td><td className="py-2.5 text-right text-slate-300">{crore(row.total_value)}</td><td className="py-2.5 text-right text-slate-400">{row.deal_count}</td></tr>)}{rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-sm text-slate-500">No reported bulk/block deals in the current NSE feed.</td></tr>}</tbody></table></div>;
}

function ActivityCard({ label, buy, sell, net, netPct }: { label: string; buy: number; sell: number; net: number; netPct: number }) {
  return <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><div className="text-xs text-slate-500 uppercase tracking-wide">{label}</div><div className={"text-2xl font-bold mt-2 " + (net >= 0 ? "text-emerald-400" : "text-red-400")}>{signedMarketCrore(net)}</div><div className="text-xs text-slate-500 mt-1">Net {netPct >= 0 ? "+" : ""}{netPct.toFixed(1)}% of reported turnover</div><div className="grid grid-cols-2 gap-2 mt-4 text-xs"><div><div className="text-slate-500">Bought</div><div className="text-slate-300">{buy.toFixed(0)} Cr</div></div><div><div className="text-slate-500">Sold</div><div className="text-slate-300">{sell.toFixed(0)} Cr</div></div></div></div>;
}

function QuarterlyTable({ rows, quarterEnds }: { rows: QuarterlyCompany[]; quarterEnds: string[] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-200 dark:border-navy-700"><th className="text-left py-2 text-xs text-slate-400">Company</th>{quarterEnds.map(end => <th key={end} className="text-right py-2 text-xs text-slate-400">{formatDate(end)}<br /><span className="font-normal">FII / DII</span></th>)}<th className="text-right py-2 text-xs text-slate-400">FII QoQ %<br /><span className="font-normal">vs Prev Q</span></th><th className="text-right py-2 text-xs text-slate-400">DII QoQ %<br /><span className="font-normal">vs Prev Q</span></th><th className="text-right py-2 text-xs text-slate-400">Combined QoQ</th></tr></thead><tbody>{rows.map(row => { const byQuarter = new Map(row.quarters.map(quarter => [quarter.quarter_end, quarter])); return <tr key={row.symbol} className="border-b border-slate-100 dark:border-navy-700/50"><td className="py-2.5"><a href={`/stock/${encodeURIComponent(row.symbol)}`} className="font-semibold text-navy-950 dark:text-white hover:text-gold-400">{row.symbol}</a><div className="text-[10px] text-slate-500">{row.data_quality === "verified" ? "FII + DII reported" : "Partial filing"}</div></td>{quarterEnds.map(end => { const quarter = byQuarter.get(end); return <td key={end} className="py-2.5 text-right text-slate-300 whitespace-nowrap">{percentage(quarter?.fii_pct ?? null)}<br /><span className="text-slate-500">{percentage(quarter?.dii_pct ?? null)}</span></td>; })}<td className={`py-2.5 text-right font-medium ${changeClass(row.fii_change_qoq)}`}>{pointChange(row.fii_change_qoq)}{row.fii_rel_change_qoq !== null && row.fii_rel_change_qoq !== undefined && <div className="text-[10px] opacity-85">{relPct(row.fii_rel_change_qoq)}</div>}</td><td className={`py-2.5 text-right font-medium ${changeClass(row.dii_change_qoq)}`}>{pointChange(row.dii_change_qoq)}{row.dii_rel_change_qoq !== null && row.dii_rel_change_qoq !== undefined && <div className="text-[10px] opacity-85">{relPct(row.dii_rel_change_qoq)}</div>}</td><td className={`py-2.5 text-right font-medium ${changeClass(row.combined_change_qoq)}`}>{pointChange(row.combined_change_qoq)}</td></tr>; })}{rows.length === 0 && <tr><td colSpan={quarterEnds.length + 4} className="py-8 text-center text-sm text-slate-500">No verified NSE quarterly shareholding rows were found.</td></tr>}</tbody></table></div>;
}

function QuarterlyTickerTable({ rows }: { rows: QuarterlyShareholding[] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-navy-700"><th className="text-left py-2 text-xs text-slate-400">Quarter end</th><th className="text-right py-2 text-xs text-slate-400">Promoter</th><th className="text-right py-2 text-xs text-slate-400">FII (vs Prev Q)</th><th className="text-right py-2 text-xs text-slate-400">DII (vs Prev Q)</th><th className="text-right py-2 text-xs text-slate-400">Public</th></tr></thead><tbody>{rows.map((row, idx) => { const prev = rows[idx + 1]; const fiiDelta = calcQoq(row.fii_pct, prev?.fii_pct ?? null); const diiDelta = calcQoq(row.dii_pct, prev?.dii_pct ?? null); return <tr key={row.quarter_end} className="border-b border-navy-700/50"><td className="py-2 text-slate-300">{row.quarter_label}</td><td className="py-2 text-right text-slate-300">{percentage(row.promoter_pct)}</td><td className="py-2 text-right text-slate-300">{percentage(row.fii_pct)}{fiiDelta.pp !== null && <div className={`text-[11px] font-medium ${changeClass(fiiDelta.pp)}`}>{pointChange(fiiDelta.pp)} {relPct(fiiDelta.rel)}</div>}</td><td className="py-2 text-right text-slate-300">{percentage(row.dii_pct)}{diiDelta.pp !== null && <div className={`text-[11px] font-medium ${changeClass(diiDelta.pp)}`}>{pointChange(diiDelta.pp)} {relPct(diiDelta.rel)}</div>}</td><td className="py-2 text-right text-slate-300">{percentage(row.public_pct)}</td></tr>; })}</tbody></table></div>;
}

export default function InsiderPage() {
  const [tab, setTab] = useState<"market" | "companies" | "ticker">("market");
  const [market, setMarket] = useState<MarketActivity | null>(null);
  const [companies, setCompanies] = useState<CompanyResponse | null>(null);
  const [quarterly, setQuarterly] = useState<QuarterlyResponse | null>(null);
  const [quarterlyLoading, setQuarterlyLoading] = useState(false);
  const [quarterlyFilter, setQuarterlyFilter] = useState("movement");
  const [ticker, setTicker] = useState("");
  const [analysis, setAnalysis] = useState<IndividualAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [tickerLoading, setTickerLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/insider?mode=market").then(response => response.ok ? response.json() : null),
      fetch("/api/insider?mode=companies").then(response => response.ok ? response.json() : null),
    ]).then(([marketData, companyData]) => { setMarket(marketData); setCompanies(companyData); }).catch(() => setError("Could not load NSE institutional data")).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (tab !== "companies" || quarterly) return;
    const controller = new AbortController();
    setQuarterlyLoading(true);
    fetch("/api/insider?mode=quarterly", { signal: controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("Quarterly NSE scan failed")))
      .then(setQuarterly)
      .catch(e => { if (e?.name !== "AbortError") setError(String(e?.message || e)); })
      .finally(() => { setQuarterlyLoading(false); });
    return () => { controller.abort(); setQuarterlyLoading(false); };
  }, [tab, quarterly]);

  async function analyzeTicker(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const symbol = ticker.trim().toUpperCase();
    if (!symbol) return;
    setTab("ticker"); setTickerLoading(true); setAnalysis(null); setError(null);
    try {
      const response = await fetch("/api/insider?ticker=" + encodeURIComponent(symbol));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Ticker analysis failed");
      if (!data || typeof data !== "object") throw new Error("Ticker analysis returned an invalid response");
      setAnalysis({ ...data, recent_transactions: Array.isArray(data.recent_transactions) ? data.recent_transactions : [] });
    } catch (e: any) { setError(String(e?.message || e)); }
    finally { setTickerLoading(false); }
  }

  const transactions = Array.isArray(analysis?.recent_transactions) ? analysis.recent_transactions : [];
  const quarterlyRows = quarterly ? ({
    fii_up: quarterly.top_fii_increase,
    fii_down: quarterly.top_fii_decrease,
    dii_up: quarterly.top_dii_increase,
    dii_down: quarterly.top_dii_decrease,
    combined_up: quarterly.top_combined_increase,
    combined_down: quarterly.top_combined_decrease,
    movement: quarterly.top_combined_movement,
  } as Record<string, QuarterlyCompany[]>)[quarterlyFilter] || quarterly.companies : [];

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6"><h1 className="text-2xl font-bold text-navy-950 dark:text-white">Institutional Activity Intelligence</h1><p className="text-sm text-slate-400">Real NSE FII/DII market totals, reported institutional bulk/block deals, and ticker-level activity.</p></div>
      <div className="flex flex-wrap gap-2 mb-6"><button onClick={() => setTab("market")} className={"px-4 py-2 rounded-lg text-sm font-medium " + (tab === "market" ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300")}>Market overview</button><button onClick={() => setTab("companies")} className={"px-4 py-2 rounded-lg text-sm font-medium " + (tab === "companies" ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300")}>Top companies</button><button onClick={() => setTab("ticker")} className={"px-4 py-2 rounded-lg text-sm font-medium " + (tab === "ticker" ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300")}>Analyse ticker</button></div>
      {loading && <div className="py-12 text-center text-sm text-slate-500">Loading NSE institutional activity...</div>}
      {error && <div className="mb-5 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-400">{error}</div>}

      {!loading && tab === "market" && <section className="space-y-4"><div className="grid md:grid-cols-3 gap-4">{market ? <><ActivityCard label="FII / FPI" buy={market.fii_buy} sell={market.fii_sell} net={market.fii_net} netPct={market.fii_net_pct} /><ActivityCard label="DII" buy={market.dii_buy} sell={market.dii_sell} net={market.dii_net} netPct={market.dii_net_pct} /><div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><div className="text-xs text-slate-500 uppercase tracking-wide">Combined net</div><div className={"text-2xl font-bold mt-2 " + (market.combined_net >= 0 ? "text-emerald-400" : "text-red-400")}>{signedMarketCrore(market.combined_net)}</div><div className="text-xs text-slate-500 mt-1">FII + DII market activity</div></div></> : <div className="md:col-span-3 text-center py-10 text-slate-500">NSE FII/DII data is unavailable right now.</div>}</div>{market && <p className="text-xs text-slate-500">Data as of {formatDate(market.as_of_date)}. Net % is net value divided by buy + sell turnover; it is not ownership percentage and is not a live intraday number.</p>}<div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-slate-400">This is the overall market activity view. It tells you whether institutions were net buyers or sellers across the market for the reported NSE session.</div></section>}

      {!loading && tab === "companies" && <section className="space-y-5"><div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-slate-400">{quarterly ? <>Latest reported quarter: {formatDate(quarterly.as_of_date)}. {quarterly.coverage_note}</> : quarterlyLoading ? "Scanning NSE XBRL shareholding filings across Nifty 50 / Next 50 & portfolio stocks (usually 5–10s on first load, cached for 6 hours)..." : "Quarterly NSE shareholding scan has not returned yet."}</div>{quarterly && <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4"><div><h2 className="font-semibold text-navy-950 dark:text-white">Quarterly FII / DII ownership movement</h2><p className="text-xs text-slate-500 mt-1">{quarterly.quarter_ends.map(formatDate).join(" → ")} · shows % of company shares (stake Δ) & relative QoQ %</p></div><select value={quarterlyFilter} onChange={event => setQuarterlyFilter(event.target.value)} className="px-3 py-2 rounded-lg bg-navy-900 border border-navy-600 text-sm text-slate-200"><option value="movement">Highest combined movement</option><option value="fii_up">Top FII increase</option><option value="fii_down">Top FII decrease</option><option value="dii_up">Top DII increase</option><option value="dii_down">Top DII decrease</option><option value="combined_up">Top combined increase</option><option value="combined_down">Top combined decrease</option></select></div><QuarterlyTable rows={quarterlyRows} quarterEnds={quarterly.quarter_ends} /></div>}{companies && <div><div className="mb-3 text-xs text-slate-500">Separate daily reported bulk/block deal feed · {companies.coverage_note}</div><div className="grid lg:grid-cols-2 gap-5"><div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><h2 className="font-semibold text-emerald-400 mb-3">Top reported buying</h2><CompanyTable rows={companies.top_buying} /></div><div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><h2 className="font-semibold text-red-400 mb-3">Top reported selling</h2><CompanyTable rows={companies.top_selling} /></div></div></div>}</section>}

      {tab === "ticker" && <section className="space-y-5"><form onSubmit={analyzeTicker} className="flex flex-col sm:flex-row gap-2 max-w-xl"><div className="flex-1"><TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter equity ticker (e.g. RELIANCE, TCS, HAL)" className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm w-full" /></div><button type="submit" disabled={tickerLoading} className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-5 py-2.5 rounded-xl text-sm">{tickerLoading ? "Analyzing…" : "Analyze ticker"}</button></form>{analysis && <div className="space-y-4"><div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6"><h2 className="text-xl font-bold text-navy-950 dark:text-white mb-1">{analysis.ticker}</h2><p className="text-sm text-slate-300 mb-3">{analysis.ai_summary}</p>{analysis.ownership_trends?.length ? <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">{analysis.ownership_trends.map(t => <div key={t.category} className="p-3 rounded-lg bg-navy-900/60 border border-navy-700/70"><div className="text-[11px] uppercase tracking-wide text-slate-400">{t.category === "retail" ? "Public" : t.category.toUpperCase()}</div><div className="text-base font-bold text-white mt-0.5">{t.current_pct.toFixed(2)}%</div>{t.prev_pct !== null && t.prev_pct !== undefined && <div className={`text-xs mt-0.5 font-medium ${changeClass(t.change_1q)}`}>{pointChange(t.change_1q)} {relPct(t.rel_change_1q)} vs Prev Q</div>}</div>)}</div> : null}<p className="text-xs text-gold-500">{analysis.confidence_impact}</p><p className="text-[11px] text-slate-500 mt-3">Data as of {formatDate(analysis.as_of_date)} · {analysis.data_source}</p></div><div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><h3 className="font-semibold text-navy-950 dark:text-white mb-3">Latest three quarterly shareholding filings</h3>{analysis.quarterly_shareholding?.length ? <QuarterlyTickerTable rows={analysis.quarterly_shareholding} /> : <p className="text-sm text-slate-500">No usable NSE XBRL shareholding filing was found for this ticker.</p>}</div><div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5"><h3 className="font-semibold text-navy-950 dark:text-white mb-3">Reported institutional deals</h3>{transactions.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-navy-700"><th className="text-left py-2 text-xs text-slate-400">Date</th><th className="text-left py-2 text-xs text-slate-400">Category</th><th className="text-left py-2 text-xs text-slate-400">Client</th><th className="text-right py-2 text-xs text-slate-400">Action</th><th className="text-right py-2 text-xs text-slate-400">Value</th></tr></thead><tbody>{transactions.map((deal, index) => <tr key={deal.date + "-" + index} className="border-b border-navy-700/50"><td className="py-2 text-slate-400">{formatDate(deal.date)}</td><td className="py-2 text-slate-300 uppercase">{deal.category}</td><td className="py-2 text-slate-300">{deal.person_name || "—"}</td><td className={"py-2 text-right font-medium " + (deal.type === "buy" ? "text-emerald-400" : "text-red-400")}>{deal.type.toUpperCase()}</td><td className="py-2 text-right text-slate-300">{crore(deal.value)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-500">No reported bulk/block deal found for this ticker in the current feed.</p>}</div><div className="p-4 rounded-xl bg-slate-500/5 border border-slate-500/20 text-xs text-slate-400">{analysis.coverage_note}</div></div>}</section>}
    </main>
  );
}
