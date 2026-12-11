"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import PriceChart from "@/components/PriceChart";
import StatisticalForecast from "./StatisticalForecast";
import ChartPatterns from "./ChartPatterns";
import ScoreBar from "@/components/ScoreBar";
import ErrorBanner from "@/components/ErrorBanner";
import { formatINR, signPrefix, CALL_COLORS } from "@/lib/format";
import type { Recommendation, Horizon, HorizonResult, FactorBreakdown, Thesis, AlertRule, AlertRuleType, TechnicalDetails, MarketContext, RelativeStrengthOutput } from "@/lib/types";

interface Quote {
  name: string;
  ltp: number;
  change: number;
  change_pct: number;
  open: number;
  day_high: number;
  day_low: number;
  volume: number;
  week52_high: number;
  week52_low: number;
}

interface Fundamentals {
  symbol: string;
  name: string;
  market_cap: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  eps_trailing: number | null;
  book_value: number | null;
  price_to_book: number | null;
  dividend_yield: number | null;
  beta: number | null;
  week52_high: number | null;
  week52_low: number | null;
  avg_volume: number | null;
  roe: number | null;
  profit_margin: number | null;
  debt_to_equity: number | null;
  revenue: number | null;
  net_income: number | null;
  sector: string | null;
  industry: string | null;
  summary: string | null;
  website: string | null;
}

interface Statement {
  periods: string[];
  rows: { label: string; values: (number | null)[] }[];
}

interface Financials {
  income: Statement;
  balance: Statement;
  cashflow: Statement;
}

interface NewsItem {
  title: string;
  link: string;
  source: string;
  pubDate: string | null;
}

interface TickerSentiment {
  headlines: { title: string; sentiment: string; score: number }[];
  aggregate: { label: string; avgScore: number; positive: number; negative: number; neutral: number };
}

interface RecHistoryEntry {
  id: number;
  ticker: string;
  horizon: string;
  call: string;
  combined_score: number;
  technical_score: number | null;
  fundamental_score: number | null;
  valuation_score: number | null;
  sentiment_score: number | null;
  risk_score: number | null;
  confidence: number | null;
  created_at: string;
  changes: string[];
}

const SENTIMENT_COLORS: Record<string, string> = {
  positive: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800",
  negative: "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800",
  neutral: "text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-navy-800 border-slate-200 dark:border-navy-600",
};

const HORIZON_LABELS: Record<Horizon, string> = { short: "Short (1-4w)", medium: "Medium (1-6m)", long: "Long (6-24m)" };

const RULE_TYPE_LABELS: Record<AlertRuleType, string> = {
  price_above: "Price above",
  price_below: "Price below",
  rsi_above: "RSI above",
  rsi_below: "RSI below",
  score_above: "Score above",
  score_below: "Score below",
  call_change: "Call change",
  daily_pct_above: "Day % above",
  daily_pct_below: "Day % below",
};

function compactINR(n: number | null): string {
  if (n == null) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `₹${(n / 1e12).toFixed(2)}L Cr`;
  if (abs >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return formatINR(n, 2);
}

function pct(n: number | null): string { return n == null ? "—" : `${(n * 100).toFixed(2)}%`; }
function num(n: number | null, decimals = 2): string { return n == null ? "—" : n.toLocaleString("en-IN", { maximumFractionDigits: decimals }); }

export default function StockPage() {
  const params = useParams<{ symbol: string }>();
  const symbol = decodeURIComponent(params.symbol || "").toUpperCase();

  const [quote, setQuote] = useState<Quote | null>(null);
  const [fundamentals, setFundamentals] = useState<Fundamentals | null>(null);
  const [financials, setFinancials] = useState<Financials | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finTab, setFinTab] = useState<"income" | "balance" | "cashflow">("income");

  const [rec, setRec] = useState<Recommendation | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [selectedHorizon, setSelectedHorizon] = useState<Horizon>("medium");

  const [news, setNews] = useState<NewsItem[]>([]);
  const [sentiment, setSentiment] = useState<TickerSentiment | null>(null);
  const [newsLoading, setNewsLoading] = useState(true);

  const [watchMsg, setWatchMsg] = useState<string | null>(null);
  const [inWatchlist, setInWatchlist] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addQty, setAddQty] = useState("");
  const [addPrice, setAddPrice] = useState("");
  const [addMsg, setAddMsg] = useState<string | null>(null);

  // Thesis
  const [thesis, setThesis] = useState<Thesis | null>(null);
  const [showThesisForm, setShowThesisForm] = useState(false);
  const [thesisForm, setThesisForm] = useState({ thesis: "", target_price: "", invalidation_price: "", holding_period: "", expected_cagr: "", risk_level: "", review_date: "", notes: "" });

  // Rec history
  const [recHistory, setRecHistory] = useState<RecHistoryEntry[]>([]);

  // Alert rules
  const [alertRules, setAlertRules] = useState<AlertRule[]>([]);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [ruleForm, setRuleForm] = useState({ rule_type: "price_above" as AlertRuleType, threshold: "", cooldown_minutes: "60" });

  // Moving Averages
  const [maData, setMaData] = useState<{
    sma20: number | null; sma50: number | null; sma100: number | null; sma200: number | null;
    dist_20: number | null; dist_50: number | null; dist_100: number | null; dist_200: number | null;
    crossed_20: "above" | "below" | null; crossed_50: "above" | "below" | null;
    crossed_100: "above" | "below" | null; crossed_200: "above" | "below" | null;
    recently_crossed_20: boolean; recently_crossed_50: boolean;
    recently_crossed_100: boolean; recently_crossed_200: boolean;
    ltp: number;
  } | null>(null);
  const [maLoading, setMaLoading] = useState(true);

  // Exit Plan
  const [exitPlan, setExitPlan] = useState<any | null>(null);
  const [exitLoading, setExitLoading] = useState(false);
  const [exitEntryPrice, setExitEntryPrice] = useState("");
  const [showExitPlan, setShowExitPlan] = useState(false);
  const [lossTolerance, setLossTolerance] = useState("15");

  // Entry Plan
  const [entryPlan, setEntryPlan] = useState<any | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [showEntryPlan, setShowEntryPlan] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Guide banner collapse states
  const [analysisGuideCollapsed, setAnalysisGuideCollapsed] = useState(false);
  const [maGuideCollapsed, setMaGuideCollapsed] = useState(false);
  const [statsGuideCollapsed, setStatsGuideCollapsed] = useState(false);

  const loadCore = useCallback(async () => {
    setError(null);
    const [q, f, fin] = await Promise.allSettled([
      fetch(`/api/markets/quote?sym=${encodeURIComponent(symbol)}`).then((r) => r.ok ? r.json() : Promise.reject(new Error("quote failed"))),
      fetch(`/api/markets/fundamentals?sym=${encodeURIComponent(symbol)}`).then((r) => r.ok ? r.json() : null),
      fetch(`/api/markets/financials?sym=${encodeURIComponent(symbol)}`).then((r) => r.ok ? r.json() : null),
    ]);
    if (q.status === "fulfilled") setQuote(q.value);
    else setError(`Could not load ${symbol}. Check the symbol and try again.`);
    if (f.status === "fulfilled" && f.value && !f.value.error) setFundamentals(f.value);
    if (fin.status === "fulfilled" && fin.value && !fin.value.error) setFinancials(fin.value);
  }, [symbol]);

  const refreshQuote = useCallback(async () => {
    try {
      const res = await fetch(`/api/markets/quote?sym=${encodeURIComponent(symbol)}`);
      if (res.ok) setQuote(await res.json());
    } catch {}
  }, [symbol]);

  useEffect(() => {
    loadCore();
    const id = setInterval(refreshQuote, 30_000);
    return () => clearInterval(id);
  }, [loadCore, refreshQuote]);

  useEffect(() => {
    let cancelled = false;
    setNewsLoading(true);
    fetch(`/api/news?ticker=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setNews((data.tickerNews || []).slice(0, 10));
        setSentiment(data.sentiment?.error ? null : data.sentiment);
      })
      .finally(() => !cancelled && setNewsLoading(false));
    return () => { cancelled = true; };
  }, [symbol]);

  // Load MA data
  useEffect(() => {
    setMaLoading(true);
    fetch(`/api/ma-scanner?ticker=${encodeURIComponent(symbol)}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d && !d.error) setMaData(d); })
      .finally(() => setMaLoading(false));
  }, [symbol]);

  // Load thesis, rec history, alert rules
  useEffect(() => {
    fetch(`/api/thesis?ticker=${encodeURIComponent(symbol)}`).then(r => r.ok ? r.json() : null).then(t => {
      if (t) { setThesis(t); setThesisForm({ thesis: t.thesis || "", target_price: t.target_price?.toString() || "", invalidation_price: t.invalidation_price?.toString() || "", holding_period: t.holding_period || "", expected_cagr: t.expected_cagr?.toString() || "", risk_level: t.risk_level || "", review_date: t.review_date || "", notes: t.notes || "" }); }
    });
    fetch(`/api/rec-history?ticker=${encodeURIComponent(symbol)}`).then(r => r.ok ? r.json() : []).then(setRecHistory);
    fetch(`/api/alert-rules?ticker=${encodeURIComponent(symbol)}`).then(r => r.ok ? r.json() : []).then(setAlertRules);
    fetch("/api/markets/watchlist")
      .then(r => (r.ok ? r.json() : []))
      .then((list: { symbol: string; kind: string }[]) => {
        if (Array.isArray(list)) {
          setInWatchlist(list.some(w => w.symbol.toUpperCase() === symbol.toUpperCase()));
        }
      })
      .catch(() => {});
  }, [symbol]);

  async function handleAnalyse() {
    setRecLoading(true);
    try {
      const res = await fetch(`/api/recommend?ticker=${encodeURIComponent(symbol)}`);
      if (res.ok) {
        setRec(await res.json());
        fetch(`/api/rec-history?ticker=${encodeURIComponent(symbol)}`).then(r => r.ok ? r.json() : []).then(setRecHistory);
      } else {
        setError("Failed to analyse — try again");
      }
    } catch {
      setError("Network error — check your connection");
    } finally {
      setRecLoading(false);
    }
  }

  const [exitError, setExitError] = useState<string | null>(null);

  async function fetchExitPlan(customEntry?: string) {
    setExitLoading(true);
    setExitError(null);
    try {
      const entryParam = customEntry || exitEntryPrice;
      const tol = lossTolerance || "15";
      const url = `/api/exit-plan?ticker=${encodeURIComponent(symbol)}${entryParam ? `&entry=${entryParam}` : ""}&tolerance=${tol}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setExitPlan(data);
        setShowExitPlan(true);
        if (data.entry_price && !exitEntryPrice) {
          setExitEntryPrice(data.entry_price.toString());
        }
      } else {
        setExitError("Failed to compute exit plan — try again");
      }
    } catch {
      setExitError("Network error — check your connection");
    } finally {
      setExitLoading(false);
    }
  }

  async function fetchEntryPlan() {
    setEntryLoading(true);
    setEntryError(null);
    try {
      const res = await fetch(`/api/entry-plan?ticker=${encodeURIComponent(symbol)}`);
      if (res.ok) {
        setEntryPlan(await res.json());
        setShowEntryPlan(true);
      } else {
        setEntryError("Failed to compute entry plan — try again");
      }
    } catch {
      setEntryError("Network error — check your connection");
    } finally {
      setEntryLoading(false);
    }
  }

  async function addToPortfolio(e: React.FormEvent) {
    e.preventDefault();
    const quantity = Number(addQty);
    const avg_buy_price = Number(addPrice);
    if (!quantity || quantity <= 0 || !avg_buy_price || avg_buy_price <= 0) return;
    const res = await fetch("/api/holdings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker: symbol, exchange: "NSE", quantity, avg_buy_price }),
    });
    if (res.ok) { setAddMsg("Added ✓"); setShowAddForm(false); setAddQty(""); setAddPrice(""); setTimeout(() => setAddMsg(null), 3000); }
    else { setAddMsg("Failed"); setTimeout(() => setAddMsg(null), 3000); }
  }

  async function toggleWatchlist() {
    const method = inWatchlist ? "DELETE" : "POST";
    const res = await fetch("/api/markets/watchlist", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol, kind: "stock" }),
    });
    if (res.ok) {
      const next = !inWatchlist;
      setInWatchlist(next);
      setWatchMsg(next ? "Added ✓" : "Removed ✓");
    } else {
      setWatchMsg("Failed");
    }
    setTimeout(() => setWatchMsg(null), 2500);
  }

  async function saveThesis(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/thesis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticker: symbol,
        thesis: thesisForm.thesis,
        target_price: thesisForm.target_price ? Number(thesisForm.target_price) : null,
        invalidation_price: thesisForm.invalidation_price ? Number(thesisForm.invalidation_price) : null,
        holding_period: thesisForm.holding_period || null,
        expected_cagr: thesisForm.expected_cagr ? Number(thesisForm.expected_cagr) : null,
        risk_level: thesisForm.risk_level || null,
        review_date: thesisForm.review_date || null,
        notes: thesisForm.notes || null,
      }),
    });
    if (res.ok) {
      setShowThesisForm(false);
      const t = await fetch(`/api/thesis?ticker=${encodeURIComponent(symbol)}`).then(r => r.ok ? r.json() : null);
      if (t) setThesis(t);
    }
  }

  async function addAlertRule(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/alert-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker: symbol, rule_type: ruleForm.rule_type, threshold: Number(ruleForm.threshold) || 0, cooldown_minutes: Number(ruleForm.cooldown_minutes) || 60 }),
    });
    if (res.ok) {
      setShowRuleForm(false);
      setRuleForm({ rule_type: "price_above", threshold: "", cooldown_minutes: "60" });
      const rules = await fetch(`/api/alert-rules?ticker=${encodeURIComponent(symbol)}`).then(r => r.ok ? r.json() : []);
      setAlertRules(rules);
    }
  }

  async function deleteRule(id: number) {
    await fetch("/api/alert-rules", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    setAlertRules(prev => prev.filter(r => r.id !== id));
  }

  async function toggleRule(id: number, enabled: boolean) {
    await fetch("/api/alert-rules", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, enabled }) });
    setAlertRules(prev => prev.map(r => r.id === id ? { ...r, enabled: enabled ? 1 : 0 } : r));
  }

  function timeAgo(dateStr: string | null): string {
    if (!dateStr) return "";
    const mins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  const activeHorizon: HorizonResult | null = rec?.horizons?.[selectedHorizon] ?? null;
  const factors: FactorBreakdown | null = rec?.factors ?? null;

  const stats: [string, string][] = fundamentals ? [
    ["Market Cap", compactINR(fundamentals.market_cap)],
    ["P/E (TTM)", num(fundamentals.pe_trailing)],
    ["P/E (Fwd)", num(fundamentals.pe_forward)],
    ["EPS (TTM)", num(fundamentals.eps_trailing)],
    ["P/B", num(fundamentals.price_to_book)],
    ["Book Value", num(fundamentals.book_value)],
    ["Div Yield", pct(fundamentals.dividend_yield)],
    ["Beta", num(fundamentals.beta)],
    ["ROE", pct(fundamentals.roe)],
    ["Profit Margin", pct(fundamentals.profit_margin)],
    ["Debt/Equity", num(fundamentals.debt_to_equity)],
    ["Avg Volume", fundamentals.avg_volume ? fundamentals.avg_volume.toLocaleString("en-IN") : "—"],
  ] : [];

  const statement = financials?.[finTab];

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 font-sans">
      {error && <div className="mb-6"><ErrorBanner message={error} onRetry={loadCore} /></div>}

      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-navy-950 dark:text-slate-100">{quote?.name || fundamentals?.name || symbol}</h1>
            <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400">{symbol}</span>
          </div>
          {fundamentals?.sector && (
            <div className="flex items-center gap-2 mt-1.5">
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400">{fundamentals.sector}</span>
              {fundamentals.industry && <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400">{fundamentals.industry}</span>}
            </div>
          )}
          {quote && (
            <div className="flex items-baseline gap-3 mt-3 flex-wrap">
              <span className="text-3xl font-bold text-navy-950 dark:text-slate-100">{formatINR(quote.ltp, 2)}</span>
              <span className={`text-sm font-semibold ${quote.change >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                {signPrefix(quote.change)}{quote.change.toFixed(2)} ({signPrefix(quote.change_pct)}{quote.change_pct.toFixed(2)}%)
              </span>
              {quote.week52_high > 0 && quote.ltp >= quote.week52_high * 0.95 && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400">▲ near 52W high</span>
              )}
              {quote.week52_low > 0 && quote.ltp <= quote.week52_low * 1.05 && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400">▼ near 52W low</span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleAnalyse} disabled={recLoading} className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50">
            {recLoading ? "Analysing…" : "⚡ Analyse"}
          </button>
          <button
            onClick={toggleWatchlist}
            className={`px-4 py-2 rounded-lg border transition-colors text-sm font-medium ${
              inWatchlist
                ? "bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20"
                : "bg-white dark:bg-navy-900 border-slate-300 dark:border-navy-600 text-navy-950 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-navy-800"
            }`}
          >
            {watchMsg || (inWatchlist ? "Remove from Watchlist" : "+ Watchlist")}
          </button>
          <button onClick={() => setShowAddForm(!showAddForm)} className="px-4 py-2 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-600 text-navy-950 dark:text-slate-100 rounded-lg hover:bg-slate-50 dark:hover:bg-navy-800 transition-colors text-sm font-medium">
            {addMsg || "+ Portfolio"}
          </button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={addToPortfolio} className="mb-6 flex items-end gap-3 flex-wrap p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Quantity</label>
            <input type="number" min="1" step="any" placeholder="Qty" value={addQty} onChange={(e) => setAddQty(e.target.value)} className="w-28 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Buy Price</label>
            <input type="number" min="0.01" step="any" placeholder="₹ Price" value={addPrice} onChange={(e) => setAddPrice(e.target.value)} className="w-32 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
          </div>
          <button type="submit" className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium">Add</button>
          <button type="button" onClick={() => setShowAddForm(false)} className="px-4 py-2 text-slate-500 dark:text-slate-400 text-sm hover:text-navy-800 dark:hover:text-slate-200">Cancel</button>
        </form>
      )}

      {/* Recommendation card with horizons */}
      {rec && !rec.error && (
        <div className="mb-6 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Analysis</span>
              {rec.data_quality != null && rec.data_quality < 80 && (
                <span className="text-xs px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                  Data quality {rec.data_quality}%
                </span>
              )}
            </div>
            {rec.horizons && (
              <div className="flex gap-1">
                {(["short", "medium", "long"] as Horizon[]).map(hz => (
                  <button key={hz} onClick={() => setSelectedHorizon(hz)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${selectedHorizon === hz ? "bg-navy-800 text-white" : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"}`}>
                    {HORIZON_LABELS[hz]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Guide banner */}
          <div className="mb-4 rounded-lg border border-accent-500/20 bg-accent-500/5 overflow-hidden">
            <button onClick={() => setAnalysisGuideCollapsed(!analysisGuideCollapsed)} className="w-full flex items-center justify-between px-4 py-2.5 text-left">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-accent-500/20 flex items-center justify-center text-accent-400 text-xs font-bold shrink-0">i</span>
                <span className="text-xs text-slate-300 leading-relaxed">AI scores the stock on 5 dimensions (Technical, Fundamental, Valuation, Sentiment, Risk) and gives a Buy/Sell/Hold call.</span>
              </div>
              <svg className={`w-4 h-4 text-slate-500 shrink-0 ml-2 transition-transform ${analysisGuideCollapsed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            {!analysisGuideCollapsed && (
              <div className="px-4 pb-3 pt-0 space-y-1.5">
                {[
                  "Score = overall strength out of 100. Higher = more bullish. Confidence = how certain the AI is",
                  "Switch horizons: Short (1-4 weeks), Medium (1-6 months), Long (6-24 months)",
                  "Factor bars: green (>65) = strong, amber (35-65) = neutral, red (<35) = weak",
                  "Strengths = what's working for the stock. Concerns = what's against it",
                  "Low data quality (<80%) = some data sources unavailable — treat with extra caution",
                ].map((b, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-accent-400 shrink-0" />
                    {b}
                  </div>
                ))}
              </div>
            )}
          </div>

          {activeHorizon && (
            <div className="flex items-center gap-3 mb-4">
              <span className={`px-3 py-1 rounded-full border font-bold text-sm ${CALL_COLORS[activeHorizon.call]?.bg} ${CALL_COLORS[activeHorizon.call]?.text} ${CALL_COLORS[activeHorizon.call]?.border}`}>
                {activeHorizon.call}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">Score: {activeHorizon.combined_score}/100</span>
              <span className="text-sm text-slate-500 dark:text-slate-400">Confidence: {activeHorizon.confidence}%</span>
            </div>
          )}

          {factors && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mb-4">
              {(["technical", "fundamental", "valuation", "sentiment", "risk"] as const).map(key => {
                const f = factors[key];
                const weight = activeHorizon?.weights[key];
                return (
                  <div key={key} className="bg-slate-50 dark:bg-navy-800 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-slate-400 dark:text-slate-500 capitalize">{key}</span>
                      {weight != null && <span className="text-[10px] text-slate-300 dark:text-slate-600">{Math.round(weight * 100)}%</span>}
                    </div>
                    <div className={`text-lg font-bold ${!f.available ? "text-slate-300 dark:text-slate-600" : f.score >= 65 ? "text-emerald-600 dark:text-emerald-400" : f.score <= 35 ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                      {f.score}
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-1.5 mt-1">
                      <div className={`h-1.5 rounded-full ${f.score >= 65 ? "bg-emerald-500" : f.score <= 35 ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${f.score}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {factors && (
            <div className="grid md:grid-cols-2 gap-3 mb-3">
              {(() => {
                const strengths = Object.values(factors).flatMap(f => f.strengths).slice(0, 4);
                const weaknesses = Object.values(factors).flatMap(f => f.weaknesses).slice(0, 4);
                return (
                  <>
                    {strengths.length > 0 && (
                      <div className="bg-emerald-50 dark:bg-emerald-900/10 rounded-lg p-3">
                        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">Strengths</div>
                        {strengths.map((s, i) => <div key={i} className="text-xs text-emerald-700 dark:text-emerald-300">+ {s}</div>)}
                      </div>
                    )}
                    {weaknesses.length > 0 && (
                      <div className="bg-red-50 dark:bg-red-900/10 rounded-lg p-3">
                        <div className="text-xs font-semibold text-red-600 dark:text-red-400 mb-1">Concerns</div>
                        {weaknesses.map((w, i) => <div key={i} className="text-xs text-red-700 dark:text-red-300">- {w}</div>)}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{rec.reasoning}</p>
        </div>
      )}

      {/* Chart */}
      <div className="mb-6"><PriceChart symbol={symbol} /></div>
      <div className="mb-6"><StatisticalForecast symbol={symbol} /></div>
      <div className="mb-6"><ChartPatterns symbol={symbol} /></div>

      {/* Moving Averages */}
      <div className="mb-6">
        <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">Moving Averages</h2>
        <div className="mb-3 rounded-lg border border-accent-500/20 bg-accent-500/5 overflow-hidden">
          <button onClick={() => setMaGuideCollapsed(!maGuideCollapsed)} className="w-full flex items-center justify-between px-4 py-2.5 text-left">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-accent-500/20 flex items-center justify-center text-accent-400 text-xs font-bold shrink-0">i</span>
              <span className="text-xs text-slate-300 leading-relaxed">Moving Averages smooth out daily price noise to show the real trend. Price above = uptrend, below = downtrend.</span>
            </div>
            <svg className={`w-4 h-4 text-slate-500 shrink-0 ml-2 transition-transform ${maGuideCollapsed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>
          {!maGuideCollapsed && (
            <div className="px-4 pb-3 pt-0 space-y-1.5">
              {[
                "20 DMA = short-term trend (reacts fast). 200 DMA = long-term trend (most important, used by institutions)",
                "Price Above MA = bullish. Below = bearish. 'Crossed' = price just crossed — potential trend change",
                "'Near' = price within 2% of the MA — watch for a breakout or breakdown",
                "Golden Cross (50 DMA crosses above 200 DMA) = strong buy signal",
                "Death Cross (50 DMA crosses below 200 DMA) = strong sell signal",
                "Stock above all 4 MAs = very strong momentum. Below all 4 = weak, avoid",
              ].map((b, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-accent-400 shrink-0" />
                  {b}
                </div>
              ))}
            </div>
          )}
        </div>
        {maLoading ? (
          <div className="text-sm text-slate-400 animate-pulse py-4">Loading MA data...</div>
        ) : maData ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {([
              { period: 20, ma: maData.sma20, dist: maData.dist_20, crossed: maData.crossed_20, recent: maData.recently_crossed_20 },
              { period: 50, ma: maData.sma50, dist: maData.dist_50, crossed: maData.crossed_50, recent: maData.recently_crossed_50 },
              { period: 100, ma: maData.sma100, dist: maData.dist_100, crossed: maData.crossed_100, recent: maData.recently_crossed_100 },
              { period: 200, ma: maData.sma200, dist: maData.dist_200, crossed: maData.crossed_200, recent: maData.recently_crossed_200 },
            ] as const).map(({ period, ma, dist, crossed, recent }) => {
              const above = dist != null && dist > 0;
              const near = dist != null && Math.abs(dist) <= 2;
              return (
                <div key={period} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400" title={`${period}-Day Moving Average`}>{period} DMA</span>
                    {recent && crossed && (
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${crossed === "above" ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400" : "bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400"}`}>
                        Crossed {crossed === "above" ? "▲" : "▼"}
                      </span>
                    )}
                  </div>
                  {ma != null ? (
                    <>
                      <div className="text-lg font-bold text-navy-950 dark:text-slate-100 mb-1">{formatINR(ma, 2)}</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-semibold ${above ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                          {above ? "▲" : "▼"} {dist != null ? dist.toFixed(2) : 0}%
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${above ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400" : "bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400"}`}>
                          {dist === 0 ? "At" : above ? "Above" : "Below"}
                        </span>
                        {near && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400">Near</span>}
                      </div>
                    </>
                  ) : (
                    <div className="text-sm text-slate-400">—</div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-sm text-slate-400">MA data unavailable</div>
        )}
      </div>

      {/* Technical Intelligence */}
      {rec && !rec.error && (rec.technical_details || rec.market_context || rec.relative_strength) && (
        <TechnicalIntelligence rec={rec} />
      )}

      {/* Investment Thesis */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">My Thesis</h2>
          <button onClick={() => setShowThesisForm(!showThesisForm)} className="text-xs text-navy-600 dark:text-gold-400 hover:text-navy-800 dark:hover:text-gold-300">
            {thesis ? "Edit" : "+ Add thesis"}
          </button>
        </div>

        {thesis && !showThesisForm && (
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
            {thesis.thesis && <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">{thesis.thesis}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {thesis.target_price && <ThesisField label="Target" value={formatINR(thesis.target_price, 2)} />}
              {thesis.invalidation_price && <ThesisField label="Invalidation" value={formatINR(thesis.invalidation_price, 2)} />}
              {thesis.holding_period && <ThesisField label="Holding Period" value={thesis.holding_period} />}
              {thesis.expected_cagr && <ThesisField label="Expected CAGR" value={`${thesis.expected_cagr}%`} />}
              {thesis.risk_level && <ThesisField label="Risk Level" value={thesis.risk_level} />}
              {thesis.review_date && <ThesisField label="Review Date" value={thesis.review_date} />}
            </div>
            {thesis.notes && <p className="text-xs text-slate-400 dark:text-slate-500 mt-3">{thesis.notes}</p>}
          </div>
        )}

        {showThesisForm && (
          <form onSubmit={saveThesis} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4 space-y-3">
            <textarea placeholder="Why are you investing in this stock?" value={thesisForm.thesis} onChange={e => setThesisForm({ ...thesisForm, thesis: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500 min-h-[60px]" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <input type="number" step="any" placeholder="Target ₹" value={thesisForm.target_price} onChange={e => setThesisForm({ ...thesisForm, target_price: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
              <input type="number" step="any" placeholder="Invalidation ₹" value={thesisForm.invalidation_price} onChange={e => setThesisForm({ ...thesisForm, invalidation_price: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
              <input type="text" placeholder="Holding Period" value={thesisForm.holding_period} onChange={e => setThesisForm({ ...thesisForm, holding_period: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
              <input type="number" step="any" placeholder="Expected CAGR %" value={thesisForm.expected_cagr} onChange={e => setThesisForm({ ...thesisForm, expected_cagr: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <select value={thesisForm.risk_level} onChange={e => setThesisForm({ ...thesisForm, risk_level: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500">
                <option value="">Risk Level</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
              <input type="date" value={thesisForm.review_date} onChange={e => setThesisForm({ ...thesisForm, review_date: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            </div>
            <textarea placeholder="Notes" value={thesisForm.notes} onChange={e => setThesisForm({ ...thesisForm, notes: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium">Save Thesis</button>
              <button type="button" onClick={() => setShowThesisForm(false)} className="px-4 py-2 text-slate-500 text-sm">Cancel</button>
            </div>
          </form>
        )}
      </div>

      {/* About */}
      {fundamentals?.summary && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">About</h2>
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">{fundamentals.summary}</p>
            {fundamentals.website && <a href={fundamentals.website} target="_blank" rel="noopener noreferrer" className="inline-block mt-2 text-sm text-navy-600 dark:text-gold-400 hover:underline">{fundamentals.website}</a>}
          </div>
        </div>
      )}

      {/* Key stats */}
      {fundamentals && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Key Statistics</h2>
          <div className="mb-3 rounded-lg border border-accent-500/20 bg-accent-500/5 overflow-hidden">
            <button onClick={() => setStatsGuideCollapsed(!statsGuideCollapsed)} className="w-full flex items-center justify-between px-4 py-2.5 text-left">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-accent-500/20 flex items-center justify-center text-accent-400 text-xs font-bold shrink-0">i</span>
                <span className="text-xs text-slate-300 leading-relaxed">These numbers tell you if a company is cheap, expensive, profitable, or risky. Compare with sector peers.</span>
              </div>
              <svg className={`w-4 h-4 text-slate-500 shrink-0 ml-2 transition-transform ${statsGuideCollapsed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            {!statsGuideCollapsed && (
              <div className="px-4 pb-3 pt-0 space-y-1.5">
                {[
                  "P/E Ratio = how much you pay per ₹1 of earnings. Lower = cheaper. Compare with sector, not in isolation",
                  "EPS = profit per share. Higher and growing = healthy business",
                  "ROE = how efficiently the company uses shareholder money. >15% is good, >25% is excellent",
                  "P/B = price vs book value. Below 1 = potentially undervalued. Above 3 = expensive",
                  "Debt/Equity = leverage. Below 1 = healthy. Above 2 = risky in downturns",
                  "Beta = stock volatility vs market. >1 = more volatile. <1 = more stable. 1 = moves with market",
                  "Dividend Yield = annual income as % of price. Very high (>8%) may signal a falling stock",
                  "Never judge by one metric — low P/E + high ROE + low debt = strong value play",
                ].map((b, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-accent-400 shrink-0" />
                    {b}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {stats.map(([label, value]) => (
              <div key={label} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-3">
                <div className="text-xs text-slate-400 dark:text-slate-500 mb-1">{label}</div>
                <div className="text-sm font-semibold text-navy-950 dark:text-slate-100">{value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Exit Plan */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Exit Plan</h2>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Calculate stop-loss levels, targets, and exit urgency</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="number"
              step="any"
              placeholder="Your buy price ₹"
              value={exitEntryPrice}
              onChange={(e) => setExitEntryPrice(e.target.value)}
              className="w-36 px-3 py-1.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
            />
            <div className="flex items-center gap-1">
              <label className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">Loss tolerance</label>
              <input
                type="number"
                step="1"
                min="1"
                max="50"
                value={lossTolerance}
                onChange={(e) => setLossTolerance(e.target.value)}
                className="w-16 px-2 py-1.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
              />
              <span className="text-xs text-slate-400">%</span>
            </div>
            <button
              onClick={() => fetchExitPlan()}
              disabled={exitLoading}
              className="px-4 py-1.5 bg-navy-800 text-white rounded-lg text-sm font-medium hover:bg-navy-700 disabled:opacity-50 transition-colors"
            >
              {exitLoading ? "Computing..." : "Plan Exit"}
            </button>
          </div>
        </div>

        {!showExitPlan && !exitLoading && (
          <div className="bg-slate-50 dark:bg-navy-900/50 rounded-xl border border-dashed border-slate-300 dark:border-navy-700 p-4 text-center">
            <p className="text-sm text-slate-400 dark:text-slate-500">
              Enter your buy price and click "Plan Exit" to get personalized stop-loss, profit targets, and exit signals
            </p>
          </div>
        )}

        {exitLoading && (
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-6 text-center">
            <div className="inline-block w-6 h-6 border-2 border-navy-800 dark:border-gold-400 border-t-transparent rounded-full animate-spin mb-2" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Analysing technical signals...</p>
          </div>
        )}

        {exitError && (
          <div className="bg-red-50 dark:bg-red-900/10 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl border border-red-200 dark:border-red-800">
            {exitError}
          </div>
        )}

        {showExitPlan && exitPlan && <ExitPlanCard plan={exitPlan} />}
      </div>

      {/* Entry Plan */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Entry Plan</h2>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">When to enter, entry zones, position sizing, and accumulation plan</p>
          </div>
          <button
            onClick={fetchEntryPlan}
            disabled={entryLoading}
            className="px-4 py-1.5 bg-emerald-700 text-white rounded-lg text-sm font-medium hover:bg-emerald-600 disabled:opacity-50 transition-colors"
          >
            {entryLoading ? "Computing..." : "Plan Entry"}
          </button>
        </div>

        {!showEntryPlan && !entryLoading && (
          <div className="bg-slate-50 dark:bg-navy-900/50 rounded-xl border border-dashed border-slate-300 dark:border-navy-700 p-4 text-center">
            <p className="text-sm text-slate-400 dark:text-slate-500">
              Click &quot;Plan Entry&quot; to get entry zones, position sizing, and accumulation plan
            </p>
          </div>
        )}

        {entryLoading && (
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-6 text-center">
            <div className="inline-block w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mb-2" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Analysing entry signals...</p>
          </div>
        )}

        {entryError && (
          <div className="bg-red-50 dark:bg-red-900/10 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl border border-red-200 dark:border-red-800">
            {entryError}
          </div>
        )}

        {showEntryPlan && entryPlan && <EntryPlanCard plan={entryPlan} />}
      </div>

      {/* Financials */}
      {financials && statement && statement.rows.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
            <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Financials (Annual)</h2>
            <div className="flex items-center gap-1.5">
              {([["income", "Income"], ["balance", "Balance Sheet"], ["cashflow", "Cash Flow"]] as const).map(([key, label]) => (
                <button key={key} onClick={() => setFinTab(key)} className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${finTab === key ? "bg-navy-800 text-white" : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"}`}>{label}</button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">FY ending</th>
                  {statement.periods.map(p => <th key={p} className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">{p}</th>)}
                </tr>
              </thead>
              <tbody>
                {statement.rows.map(row => (
                  <tr key={row.label} className="border-b border-slate-100 dark:border-navy-800 last:border-0">
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{row.label}</td>
                    {row.values.map((v, i) => (
                      <td key={i} className="px-4 py-2.5 text-right font-medium text-navy-950 dark:text-slate-100 whitespace-nowrap">{row.label.startsWith("EPS") ? num(v) : compactINR(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rec History */}
      {recHistory.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Recommendation History</h2>
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card overflow-hidden">
            <div className="divide-y divide-slate-100 dark:divide-navy-800">
              {recHistory.slice(0, 10).map(entry => (
                <div key={entry.id} className="px-4 py-3 flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${CALL_COLORS[entry.call]?.bg || ""} ${CALL_COLORS[entry.call]?.text || ""} ${CALL_COLORS[entry.call]?.border || ""}`}>
                    {entry.call}
                  </span>
                  <span className="text-sm font-medium text-navy-950 dark:text-slate-100">{entry.combined_score}/100</span>
                  {entry.confidence != null && <span className="text-xs text-slate-400">{entry.confidence}% conf</span>}
                  {entry.changes.length > 0 && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">{entry.changes.join(" · ")}</span>
                  )}
                  <span className="ml-auto text-xs text-slate-400">{timeAgo(entry.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Alert Rules */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Price Alerts</h2>
          <button onClick={() => setShowRuleForm(!showRuleForm)} className="text-xs text-navy-600 dark:text-gold-400 hover:text-navy-800 dark:hover:text-gold-300">+ Add rule</button>
        </div>

        {showRuleForm && (
          <form onSubmit={addAlertRule} className="mb-3 flex items-end gap-3 flex-wrap p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Rule Type</label>
              <select value={ruleForm.rule_type} onChange={e => setRuleForm({ ...ruleForm, rule_type: e.target.value as AlertRuleType })}
                className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500">
                {Object.entries(RULE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {ruleForm.rule_type !== "call_change" && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Threshold</label>
                <input type="number" step="any" placeholder="Value" value={ruleForm.threshold} onChange={e => setRuleForm({ ...ruleForm, threshold: e.target.value })}
                  className="w-28 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Cooldown (min)</label>
              <input type="number" min="1" value={ruleForm.cooldown_minutes} onChange={e => setRuleForm({ ...ruleForm, cooldown_minutes: e.target.value })}
                className="w-24 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
            </div>
            <button type="submit" className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium">Add</button>
            <button type="button" onClick={() => setShowRuleForm(false)} className="px-3 py-2 text-slate-500 text-sm">Cancel</button>
          </form>
        )}

        {alertRules.length > 0 && (
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card overflow-hidden">
            <div className="divide-y divide-slate-100 dark:divide-navy-800">
              {alertRules.map(rule => (
                <div key={rule.id} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${rule.enabled ? "bg-emerald-500" : "bg-slate-300"}`} />
                  <span className="text-sm text-navy-950 dark:text-slate-100">{RULE_TYPE_LABELS[rule.rule_type] || rule.rule_type}</span>
                  {rule.rule_type !== "call_change" && <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{rule.threshold}</span>}
                  <span className="text-xs text-slate-400">({rule.cooldown_minutes}min)</span>
                  <div className="ml-auto flex items-center gap-2">
                    <button onClick={() => toggleRule(rule.id, !rule.enabled)} className="text-xs text-slate-500 hover:text-navy-800 dark:hover:text-slate-200">
                      {rule.enabled ? "Disable" : "Enable"}
                    </button>
                    <button onClick={() => deleteRule(rule.id)} className="text-xs text-red-400 hover:text-red-600">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* News & sentiment */}
      <div className="mb-6">
        <div className="flex items-center gap-3 flex-wrap mb-3">
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">News & Sentiment</h2>
          {sentiment && (
            <span className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold capitalize ${SENTIMENT_COLORS[sentiment.aggregate.label]}`}>
              {sentiment.aggregate.label} · {sentiment.aggregate.avgScore}/100
            </span>
          )}
        </div>
        {newsLoading ? (
          <div className="text-sm text-slate-400 animate-pulse py-4">Loading headlines…</div>
        ) : news.length === 0 ? (
          <div className="text-sm text-slate-400 py-4">No recent news found for {symbol}.</div>
        ) : (
          <div className="space-y-2">
            {news.map((item, i) => {
              const s = sentiment?.headlines.find(h => h.title === item.title);
              return (
                <div key={i} className="flex items-start gap-3 bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-700 p-3">
                  {s && <span className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium border capitalize ${SENTIMENT_COLORS[s.sentiment]}`}>{s.sentiment} {s.score}</span>}
                  <div className="min-w-0 flex-1">
                    <a href={item.link} target="_blank" rel="noopener noreferrer" className="text-sm text-navy-950 dark:text-slate-200 hover:text-navy-600 dark:hover:text-gold-400 font-medium leading-snug">{item.title}</a>
                    <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">{item.source} {item.pubDate && `· ${timeAgo(item.pubDate)}`}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

function ThesisField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-slate-400 dark:text-slate-500">{label}</div>
      <div className="text-sm font-medium text-navy-950 dark:text-slate-100">{value}</div>
    </div>
  );
}

// ── Technical Intelligence Section ──────────────────────────────────────────

const TREND_LABELS: Record<string, { label: string; color: string }> = {
  strong: { label: "Strong", color: "text-emerald-600 dark:text-emerald-400" },
  positive: { label: "Positive", color: "text-emerald-600 dark:text-emerald-400" },
  neutral: { label: "Neutral", color: "text-amber-600 dark:text-amber-400" },
  weak: { label: "Weak", color: "text-red-500 dark:text-red-400" },
  stronglyWeak: { label: "Strongly Weak", color: "text-red-600 dark:text-red-400" },
};

function scoreToLabel(score: number): { label: string; color: string } {
  if (score >= 75) return TREND_LABELS.strong!;
  if (score >= 55) return TREND_LABELS.positive!;
  if (score >= 40) return TREND_LABELS.neutral!;
  if (score >= 25) return TREND_LABELS.weak!;
  return TREND_LABELS.stronglyWeak!;
}

function volLabel(score: number): { label: string; color: string } {
  if (score >= 65) return { label: "Low", color: "text-emerald-600 dark:text-emerald-400" };
  if (score >= 40) return { label: "Normal", color: "text-amber-600 dark:text-amber-400" };
  return { label: "High", color: "text-red-500 dark:text-red-400" };
}

const RS_LABELS: Record<string, { label: string; color: string }> = {
  MARKET_LEADER: { label: "Leader", color: "text-emerald-600 dark:text-emerald-400" },
  IMPROVING: { label: "Improving", color: "text-emerald-500 dark:text-emerald-400" },
  NEUTRAL: { label: "Neutral", color: "text-amber-600 dark:text-amber-400" },
  WEAKENING: { label: "Weakening", color: "text-orange-500 dark:text-orange-400" },
  LAGGARD: { label: "Laggard", color: "text-red-500 dark:text-red-400" },
};

const REGIME_LABELS: Record<string, string> = {
  STRONG_BULL: "Strong Bull",
  BULL: "Bull",
  SIDEWAYS: "Sideways",
  BEAR: "Bear",
  STRONG_BEAR: "Strong Bear",
  HIGH_VOLATILITY: "High Volatility",
};

const TOOLTIPS: Record<string, string> = {
  trend: "Trend structure measures whether the stock is above key moving averages and whether those averages are properly aligned (short above long).",
  momentum: "Momentum combines RSI, MACD and rate of change to measure the speed and direction of price movement.",
  trendStrength: "ADX measures how strong the current trend is. A higher ADX means the trend is stronger, but does not tell you if it is up or down.",
  volume: "Volume confirmation checks whether price moves are supported by strong trading participation.",
  volatility: "Measures typical daily price movement. Lower volatility generally means more stable, predictable price action.",
  supportResistance: "Identifies nearby price levels where the stock has historically reversed. Support below, resistance above.",
  sma30: "Average closing price over the last 30 trading sessions. Helps identify the short-to-medium trend.",
  adx: "Measures trend strength. Higher ADX means the current trend is stronger, but does not indicate direction.",
  atr: "Average True Range measures typical daily price movement and helps estimate volatility.",
  macd: "Compares faster and slower price trends to detect changes in momentum.",
  relativeStrength: "Compares stock performance vs NIFTY 50. Leaders outperform the market; laggards underperform.",
};

function Tooltip({ text }: { text: string }) {
  return (
    <span className="group relative inline-block ml-1 cursor-help">
      <span className="text-[10px] text-slate-400 dark:text-slate-500">ⓘ</span>
      <span className="invisible group-hover:visible absolute z-10 bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-navy-800 dark:bg-navy-700 text-white text-[10px] rounded shadow-lg w-48 text-center leading-tight">
        {text}
      </span>
    </span>
  );
}

function TechnicalIntelligence({ rec }: { rec: Recommendation }) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const td = rec.technical_details;
  const mc = rec.market_context;
  const rs = rec.relative_strength;

  if (!td && !mc && !rs) return null;

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Technical Intelligence</h2>
        <button onClick={() => setShowAdvanced(!showAdvanced)} className="text-xs text-navy-600 dark:text-gold-400 hover:text-navy-800 dark:hover:text-gold-300">
          {showAdvanced ? "Simple View" : "Advanced View"}
        </button>
      </div>

      <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
        {/* Simple View */}
        {!showAdvanced && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {td && (
                <>
                  <SimpleIndicator label="Trend" tooltip={TOOLTIPS.trend} value={scoreToLabel(td.trend_score).label} color={scoreToLabel(td.trend_score).color} />
                  <SimpleIndicator label="Momentum" tooltip={TOOLTIPS.momentum} value={scoreToLabel(td.momentum_score).label} color={scoreToLabel(td.momentum_score).color} />
                  <SimpleIndicator label="Volume" tooltip={TOOLTIPS.volume} value={td.volume_score >= 65 ? "Strong" : td.volume_score >= 40 ? "Normal" : "Weak"} color={td.volume_score >= 65 ? "text-emerald-600 dark:text-emerald-400" : td.volume_score >= 40 ? "text-amber-600 dark:text-amber-400" : "text-red-500 dark:text-red-400"} />
                  <SimpleIndicator label="Volatility" tooltip={TOOLTIPS.volatility} value={volLabel(td.volatility_score).label} color={volLabel(td.volatility_score).color} />
                </>
              )}
              {rs && (
                <SimpleIndicator label="Relative Strength" tooltip={TOOLTIPS.relativeStrength} value={(RS_LABELS[rs.classification] || RS_LABELS.NEUTRAL!).label} color={(RS_LABELS[rs.classification] || RS_LABELS.NEUTRAL!).color} />
              )}
              {mc && (
                <SimpleIndicator label="Market Regime" value={REGIME_LABELS[mc.regime] || mc.regime} color={mc.regime.includes("BULL") ? "text-emerald-600 dark:text-emerald-400" : mc.regime.includes("BEAR") ? "text-red-500 dark:text-red-400" : "text-amber-600 dark:text-amber-400"} />
              )}
            </div>

            {/* Support/Resistance summary */}
            {td && (rec as any).indicators?.supportResistance && (
              <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-navy-800">
                {(rec as any).indicators.supportResistance.nearestSupport != null && (
                  <span>Support: <span className="font-medium text-emerald-600 dark:text-emerald-400">₹{(rec as any).indicators.supportResistance.nearestSupport.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</span></span>
                )}
                {(rec as any).indicators.supportResistance.nearestResistance != null && (
                  <span>Resistance: <span className="font-medium text-red-500 dark:text-red-400">₹{(rec as any).indicators.supportResistance.nearestResistance.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</span></span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Advanced View */}
        {showAdvanced && (
          <div className="space-y-4">
            {/* Signal family scores */}
            {td && (
              <div>
                <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">Signal Family Scores</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <AdvancedScore label="Trend Structure" score={td.trend_score} weight={30} tooltip={TOOLTIPS.trend} />
                  <AdvancedScore label="Momentum" score={td.momentum_score} weight={20} tooltip={TOOLTIPS.momentum} />
                  <AdvancedScore label="Trend Strength" score={td.trend_strength_score} weight={15} tooltip={TOOLTIPS.trendStrength} />
                  <AdvancedScore label="Volume" score={td.volume_score} weight={15} tooltip={TOOLTIPS.volume} />
                  <AdvancedScore label="Support/Resistance" score={td.support_resistance_score} weight={10} tooltip={TOOLTIPS.supportResistance} />
                  <AdvancedScore label="Volatility" score={td.volatility_score} weight={10} tooltip={TOOLTIPS.volatility} />
                </div>
              </div>
            )}

            {/* Indicator values */}
            {(rec as any).indicators && (
              <div>
                <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">Indicator Values</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-1 text-xs">
                  <IndicatorRow label="SMA 20" value={(rec as any).indicators.sma20} />
                  <IndicatorRow label="SMA 30" value={(rec as any).indicators.sma30} />
                  <IndicatorRow label="SMA 50" value={(rec as any).indicators.sma50} />
                  <IndicatorRow label="SMA 100" value={(rec as any).indicators.sma100} />
                  <IndicatorRow label="SMA 200" value={(rec as any).indicators.sma200} />
                  <IndicatorRow label="EMA 20" value={(rec as any).indicators.ema20} />
                  <IndicatorRow label="EMA 50" value={(rec as any).indicators.ema50} />
                  <IndicatorRow label="EMA 200" value={(rec as any).indicators.ema200} />
                  <IndicatorRow label="RSI 14" value={(rec as any).indicators.rsi14} decimals={1} />
                  {(rec as any).indicators.macd && (
                    <>
                      <IndicatorRow label="MACD" value={(rec as any).indicators.macd.macd} decimals={2} />
                      <IndicatorRow label="MACD Signal" value={(rec as any).indicators.macd.signal} decimals={2} />
                      <IndicatorRow label="MACD Hist" value={(rec as any).indicators.macd.histogram} decimals={2} />
                    </>
                  )}
                  {(rec as any).indicators.adx && (
                    <>
                      <IndicatorRow label="ADX" value={(rec as any).indicators.adx.adx} decimals={1} />
                      <IndicatorRow label="+DI" value={(rec as any).indicators.adx.plusDI} decimals={1} />
                      <IndicatorRow label="-DI" value={(rec as any).indicators.adx.minusDI} decimals={1} />
                    </>
                  )}
                  <IndicatorRow label="ATR 14" value={(rec as any).indicators.atr14} decimals={2} />
                  <IndicatorRow label="ATR %" value={(rec as any).indicators.atrPercent} decimals={2} suffix="%" />
                  {(rec as any).indicators.bollingerBands && (
                    <>
                      <IndicatorRow label="BB Upper" value={(rec as any).indicators.bollingerBands.upper} />
                      <IndicatorRow label="BB Middle" value={(rec as any).indicators.bollingerBands.middle} />
                      <IndicatorRow label="BB Lower" value={(rec as any).indicators.bollingerBands.lower} />
                      <IndicatorRow label="BB Width" value={(rec as any).indicators.bollingerBands.width} decimals={2} suffix="%" />
                    </>
                  )}
                  <IndicatorRow label="Vol Ratio" value={(rec as any).indicators.volumeRatio} decimals={2} suffix="x" />
                </div>
              </div>
            )}

            {/* Support/Resistance */}
            {(rec as any).indicators?.supportResistance && (
              <div>
                <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">Support & Resistance</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-1 text-xs">
                  <IndicatorRow label="Support" value={(rec as any).indicators.supportResistance.nearestSupport} />
                  <IndicatorRow label="Resistance" value={(rec as any).indicators.supportResistance.nearestResistance} />
                  <IndicatorRow label="20D High" value={(rec as any).indicators.supportResistance.high20} />
                  <IndicatorRow label="20D Low" value={(rec as any).indicators.supportResistance.low20} />
                  <IndicatorRow label="50D High" value={(rec as any).indicators.supportResistance.high50} />
                  <IndicatorRow label="50D Low" value={(rec as any).indicators.supportResistance.low50} />
                  <IndicatorRow label="100D High" value={(rec as any).indicators.supportResistance.high100} />
                  <IndicatorRow label="100D Low" value={(rec as any).indicators.supportResistance.low100} />
                </div>
              </div>
            )}

            {/* Relative Strength vs NIFTY */}
            {rs && (
              <div>
                <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">Relative Strength vs NIFTY</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-4 gap-y-1 text-xs">
                  <div className="flex justify-between py-0.5"><span className="text-slate-500 dark:text-slate-400">Classification</span><span className="font-medium text-navy-950 dark:text-slate-100">{RS_LABELS[rs.classification]?.label || rs.classification}</span></div>
                  <IndicatorRow label="1M vs NIFTY" value={rs.relative_1m} decimals={1} suffix="%" signed />
                  <IndicatorRow label="3M vs NIFTY" value={rs.relative_3m} decimals={1} suffix="%" signed />
                  <IndicatorRow label="6M vs NIFTY" value={rs.relative_6m} decimals={1} suffix="%" signed />
                  <IndicatorRow label="12M vs NIFTY" value={rs.relative_12m} decimals={1} suffix="%" signed />
                </div>
              </div>
            )}

            {/* Market Regime Evidence */}
            {mc && mc.evidence.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">Market Regime: {REGIME_LABELS[mc.regime] || mc.regime} ({mc.regime_confidence}% conf)</div>
                <div className="space-y-0.5">
                  {mc.evidence.slice(0, 6).map((e, i) => (
                    <div key={i} className="text-xs text-slate-500 dark:text-slate-400">• {e}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SimpleIndicator({ label, tooltip, value, color }: { label: string; tooltip?: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-navy-800 last:border-0">
      <span className="text-xs text-slate-500 dark:text-slate-400">
        {label}
        {tooltip && <Tooltip text={tooltip} />}
      </span>
      <span className={`text-xs font-semibold ${color}`}>{value}</span>
    </div>
  );
}

function AdvancedScore({ label, score, weight, tooltip }: { label: string; score: number; weight: number; tooltip?: string }) {
  return (
    <div className="bg-slate-50 dark:bg-navy-800 rounded-lg p-2">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-slate-400 dark:text-slate-500">
          {label}
          {tooltip && <Tooltip text={tooltip} />}
        </span>
        <span className="text-[10px] text-slate-300 dark:text-slate-600">{weight}%</span>
      </div>
      <div className={`text-sm font-bold ${score >= 65 ? "text-emerald-600 dark:text-emerald-400" : score <= 35 ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
        {score}
      </div>
      <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-1 mt-1">
        <div className={`h-1 rounded-full ${score >= 65 ? "bg-emerald-500" : score <= 35 ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

function IndicatorRow({ label, value, decimals = 0, suffix = "", signed = false }: { label: string; value: number | null; decimals?: number; suffix?: string; signed?: boolean }) {
  if (value == null) return null;
  const formatted = signed && value > 0 ? `+${value.toFixed(decimals)}` : value.toFixed(decimals);
  return (
    <div className="flex justify-between py-0.5 border-b border-slate-50 dark:border-navy-800">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`font-medium ${signed ? (value > 0 ? "text-emerald-600 dark:text-emerald-400" : value < 0 ? "text-red-500 dark:text-red-400" : "text-slate-600 dark:text-slate-300") : "text-navy-950 dark:text-slate-100"}`}>
        {formatted}{suffix}
      </span>
    </div>
  );
}

// ── Exit Plan Card ────────────────────────────────────────────────────

const URGENCY_STYLES: Record<string, { bg: string; text: string; border: string; label: string }> = {
  EXIT_NOW: { bg: "bg-red-50 dark:bg-red-900/20", text: "text-red-700 dark:text-red-400", border: "border-red-300 dark:border-red-800", label: "EXIT NOW" },
  BOOK_PARTIAL: { bg: "bg-amber-50 dark:bg-amber-900/20", text: "text-amber-700 dark:text-amber-400", border: "border-amber-300 dark:border-amber-800", label: "BOOK PARTIAL" },
  TIGHTEN_STOP: { bg: "bg-yellow-50 dark:bg-yellow-900/20", text: "text-yellow-700 dark:text-yellow-400", border: "border-yellow-300 dark:border-yellow-800", label: "TIGHTEN STOP" },
  HOLD: { bg: "bg-slate-50 dark:bg-navy-800", text: "text-slate-700 dark:text-slate-300", border: "border-slate-300 dark:border-navy-600", label: "HOLD" },
  ACCUMULATE: { bg: "bg-emerald-50 dark:bg-emerald-900/20", text: "text-emerald-700 dark:text-emerald-400", border: "border-emerald-300 dark:border-emerald-800", label: "ACCUMULATE" },
};

function ExitPlanCard({ plan }: { plan: any }) {
  const isUrgent = plan.urgency === "EXIT_NOW" || plan.urgency === "BOOK_PARTIAL";
  const [showSignals, setShowSignals] = useState(isUrgent);
  const [showLevels, setShowLevels] = useState(true);
  const [showMilestones, setShowMilestones] = useState(false);
  const [showReEntry, setShowReEntry] = useState(false);

  const style = URGENCY_STYLES[plan.urgency] || URGENCY_STYLES.HOLD!;
  const bearishSignals = (plan.signals || []).filter((s: any) => s.type === "bearish");
  const bullishSignals = (plan.signals || []).filter((s: any) => s.type === "bullish");

  return (
    <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card overflow-hidden">
      {/* Header — urgency banner */}
      <div className={`px-4 py-3 border-b ${style.border} ${style.bg}`}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full border font-bold text-sm ${style.bg} ${style.text} ${style.border}`}>
              {style.label}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Urgency:</span>
              <div className="w-24 bg-slate-200 dark:bg-navy-700 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all ${plan.urgency_score >= 60 ? "bg-red-500" : plan.urgency_score >= 35 ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${plan.urgency_score}%` }}
                />
              </div>
              <span className="text-xs font-medium text-navy-950 dark:text-slate-100">{plan.urgency_score}/100</span>
            </div>
          </div>
          {plan.pnl_pct != null && (
            <div className="flex items-center gap-2">
              <span className={`text-sm font-bold ${plan.pnl_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                {plan.pnl_pct >= 0 ? "+" : ""}{plan.pnl_pct.toFixed(2)}%
              </span>
              {plan.unrealized_pnl != null && (
                <span className={`text-xs ${plan.unrealized_pnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                  ({plan.unrealized_pnl >= 0 ? "+" : ""}₹{Math.abs(plan.unrealized_pnl).toLocaleString("en-IN", { maximumFractionDigits: 0 })})
                </span>
              )}
            </div>
          )}
        </div>
        <p className="text-sm mt-2 leading-relaxed text-slate-700 dark:text-slate-200">{plan.summary}</p>
      </div>

      {/* Key Stops */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-navy-800">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {plan.recommended_stop != null && (
            <div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Recommended Stop</div>
              <div className="text-sm font-bold text-red-600 dark:text-red-400">₹{plan.recommended_stop.toLocaleString("en-IN")}</div>
              <div className="text-[10px] text-slate-400">{plan.ltp > 0 ? `${(((plan.ltp - plan.recommended_stop) / plan.ltp) * 100).toFixed(1)}% below` : ""}</div>
            </div>
          )}
          {plan.atr_stop != null && (
            <div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">ATR Stop (2x)</div>
              <div className="text-sm font-bold text-navy-950 dark:text-slate-100">₹{plan.atr_stop.toLocaleString("en-IN")}</div>
            </div>
          )}
          {plan.risk_reward_ratio != null && (
            <div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Risk:Reward</div>
              <div className={`text-sm font-bold ${plan.risk_reward_ratio >= 2 ? "text-emerald-600 dark:text-emerald-400" : plan.risk_reward_ratio >= 1 ? "text-amber-600 dark:text-amber-400" : "text-red-500 dark:text-red-400"}`}>
                1:{plan.risk_reward_ratio}
              </div>
            </div>
          )}
          {plan.entry_price != null && (
            <div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Entry Price</div>
              <div className="text-sm font-bold text-navy-950 dark:text-slate-100">₹{plan.entry_price.toLocaleString("en-IN")}</div>
            </div>
          )}
        </div>
      </div>

      {/* Signals summary */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-navy-800">
        <button onClick={() => setShowSignals(!showSignals)} className="flex items-center justify-between w-full">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase">Active Signals</span>
            <span className="text-xs text-red-500 dark:text-red-400">{bearishSignals.length} bearish</span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400">{bullishSignals.length} bullish</span>
          </div>
          <span className="text-xs text-slate-400">{showSignals ? "▲" : "▼"}</span>
        </button>
        {showSignals && (
          <div className="mt-3 space-y-1.5">
            {(plan.signals || []).map((s: any, i: number) => (
              <div key={i} className={`flex items-start gap-2 text-xs p-2 rounded-lg ${s.type === "bearish" ? "bg-red-50 dark:bg-red-900/10" : s.type === "bullish" ? "bg-emerald-50 dark:bg-emerald-900/10" : "bg-slate-50 dark:bg-navy-800"}`}>
                <span className={`shrink-0 font-bold ${s.type === "bearish" ? "text-red-500" : s.type === "bullish" ? "text-emerald-500" : "text-amber-500"}`}>
                  {s.type === "bearish" ? "▼" : s.type === "bullish" ? "▲" : "●"}
                </span>
                <div>
                  <span className="font-semibold text-navy-950 dark:text-slate-100">{s.signal}</span>
                  <span className="text-slate-500 dark:text-slate-400 ml-1.5">{s.detail}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Price Levels */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-navy-800">
        <button onClick={() => setShowLevels(!showLevels)} className="flex items-center justify-between w-full">
          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase">Stop Loss & Target Levels</span>
          <span className="text-xs text-slate-400">{showLevels ? "▲" : "▼"}</span>
        </button>
        {showLevels && (
          <div className="mt-3">
            <div className="space-y-1">
              {(plan.levels || []).map((l: any, i: number) => {
                const isStop = l.type === "stop_loss" || l.type === "trailing_stop";
                const isTarget = l.type === "target";
                const distPct = plan.ltp > 0 ? ((l.price - plan.ltp) / plan.ltp) * 100 : 0;
                return (
                  <div key={i} className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-navy-800 last:border-0">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${isStop ? "bg-red-500" : isTarget ? "bg-emerald-500" : "bg-blue-500"}`} />
                      <span className="text-xs text-slate-600 dark:text-slate-300">{l.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold ${distPct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                        {distPct >= 0 ? "+" : ""}{distPct.toFixed(1)}%
                      </span>
                      <span className={`text-xs font-bold ${isStop ? "text-red-600 dark:text-red-400" : isTarget ? "text-emerald-600 dark:text-emerald-400" : "text-navy-950 dark:text-slate-100"}`}>
                        ₹{l.price.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Profit Milestones */}
      {plan.milestones && plan.milestones.length > 0 && (
        <div className="px-4 py-3 border-b border-slate-100 dark:border-navy-800">
          <button onClick={() => setShowMilestones(!showMilestones)} className="flex items-center justify-between w-full">
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase">Profit Milestones & Actions</span>
            <span className="text-xs text-slate-400">{showMilestones ? "▲" : "▼"}</span>
          </button>
          {showMilestones && (
            <div className="mt-3 space-y-1">
              {plan.milestones.map((m: any, i: number) => (
                <div key={i} className={`flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-navy-800 last:border-0 ${m.reached ? (m.pct >= 0 ? "bg-emerald-50/50 dark:bg-emerald-900/5" : "bg-red-50/50 dark:bg-red-900/5") : ""}`}>
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className={`shrink-0 w-2 h-2 rounded-full ${m.reached ? (m.pct >= 0 ? "bg-emerald-500" : "bg-red-500") : "bg-slate-300 dark:bg-navy-600"}`} />
                    <span className={`text-xs font-medium ${m.reached ? "text-navy-950 dark:text-slate-100" : "text-slate-400 dark:text-slate-500"}`}>{m.label}</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{m.action}</span>
                  </div>
                  <span className={`text-xs font-bold shrink-0 ml-2 ${m.pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                    ₹{m.price.toLocaleString("en-IN")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Re-entry Levels */}
      {plan.re_entry_levels && plan.re_entry_levels.length > 0 && (
        <div className="px-4 py-3">
          <button onClick={() => setShowReEntry(!showReEntry)} className="flex items-center justify-between w-full">
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase">Re-Entry Levels (After Exit)</span>
            <span className="text-xs text-slate-400">{showReEntry ? "▲" : "▼"}</span>
          </button>
          {showReEntry && (
            <div className="mt-3 space-y-1">
              {plan.re_entry_levels.map((l: any, i: number) => (
                <div key={i} className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-navy-800 last:border-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    <span className="text-xs text-slate-600 dark:text-slate-300">{l.label}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">₹{l.price.toLocaleString("en-IN")}</span>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500">{l.note}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Entry Plan Card ──────────────────────────────────────────────────

const READINESS_STYLES: Record<string, { bg: string; text: string; border: string; label: string }> = {
  BUY_NOW: { bg: "bg-emerald-50 dark:bg-emerald-900/20", text: "text-emerald-700 dark:text-emerald-400", border: "border-emerald-300 dark:border-emerald-800", label: "BUY NOW" },
  SCALE_IN: { bg: "bg-green-50 dark:bg-green-900/20", text: "text-green-700 dark:text-green-400", border: "border-green-300 dark:border-green-800", label: "SCALE IN" },
  WAIT_FOR_PULLBACK: { bg: "bg-amber-50 dark:bg-amber-900/20", text: "text-amber-700 dark:text-amber-400", border: "border-amber-300 dark:border-amber-800", label: "WAIT FOR PULLBACK" },
  WAIT_FOR_CONFIRMATION: { bg: "bg-yellow-50 dark:bg-yellow-900/20", text: "text-yellow-700 dark:text-yellow-400", border: "border-yellow-300 dark:border-yellow-800", label: "WAIT FOR CONFIRMATION" },
  AVOID: { bg: "bg-red-50 dark:bg-red-900/20", text: "text-red-700 dark:text-red-400", border: "border-red-300 dark:border-red-800", label: "AVOID" },
};

const ZONE_COLORS: Record<string, string> = {
  ideal_entry: "bg-emerald-500",
  aggressive_entry: "bg-amber-500",
  conservative_entry: "bg-blue-500",
  avoid_above: "bg-red-500",
};

function EntryPlanCard({ plan }: { plan: any }) {
  const [showSignals, setShowSignals] = useState(plan.readiness === "BUY_NOW" || plan.readiness === "SCALE_IN");
  const [showZones, setShowZones] = useState(false);
  const [showPosition, setShowPosition] = useState(false);
  const [showAccumulation, setShowAccumulation] = useState(false);

  const style = READINESS_STYLES[plan.readiness] || READINESS_STYLES.WAIT_FOR_CONFIRMATION;
  const bullish = plan.signals.filter((s: any) => s.type === "bullish").length;
  const bearish = plan.signals.filter((s: any) => s.type === "bearish").length;

  return (
    <div className={`${style.bg} rounded-xl border ${style.border} shadow-card overflow-hidden`}>
      {/* Header */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${style.text} border ${style.border}`}>
              {style.label}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Readiness: <span className="font-bold">{plan.readiness_score}</span>/100
            </span>
            <div className="w-24 h-1.5 bg-slate-200 dark:bg-navy-700 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${plan.readiness_score >= 60 ? "bg-emerald-500" : plan.readiness_score >= 40 ? "bg-amber-500" : "bg-red-500"}`}
                style={{ width: `${plan.readiness_score}%` }}
              />
            </div>
          </div>
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">LTP ₹{plan.ltp?.toLocaleString("en-IN")}</span>
        </div>
        <p className={`text-sm ${style.text} leading-relaxed`}>{plan.summary}</p>
      </div>

      {/* Key Levels */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4 pb-4">
        {plan.ideal_entry != null && (
          <div><div className="text-[10px] uppercase text-slate-400 dark:text-slate-500 tracking-wide">Ideal Entry</div><div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">₹{plan.ideal_entry.toLocaleString("en-IN")}</div></div>
        )}
        {plan.stop_loss != null && (
          <div><div className="text-[10px] uppercase text-slate-400 dark:text-slate-500 tracking-wide">Stop Loss</div><div className="text-sm font-bold text-red-600 dark:text-red-400">₹{plan.stop_loss.toLocaleString("en-IN")}</div></div>
        )}
        {plan.first_target != null && (
          <div><div className="text-[10px] uppercase text-slate-400 dark:text-slate-500 tracking-wide">First Target</div><div className="text-sm font-bold text-blue-600 dark:text-blue-400">₹{plan.first_target.toLocaleString("en-IN")}</div></div>
        )}
        {plan.risk_reward_ratio != null && (
          <div><div className="text-[10px] uppercase text-slate-400 dark:text-slate-500 tracking-wide">Risk:Reward</div><div className="text-sm font-bold text-navy-800 dark:text-gold-400">1:{plan.risk_reward_ratio}</div></div>
        )}
      </div>

      {/* Active Signals */}
      {plan.signals?.length > 0 && (
        <div className="border-t border-slate-200/50 dark:border-navy-700 px-4 py-3">
          <button onClick={() => setShowSignals(!showSignals)} className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Entry Signals &nbsp; <span className="text-emerald-600">{bullish} bullish</span> &nbsp; <span className="text-red-500">{bearish} bearish</span></span>
            <span className="text-xs text-slate-400">{showSignals ? "▲" : "▼"}</span>
          </button>
          {showSignals && (
            <div className="mt-3 space-y-2">
              {plan.signals.map((s: any, i: number) => (
                <div key={i} className={`flex items-start gap-2 px-3 py-2 rounded-lg text-xs ${s.type === "bullish" ? "bg-emerald-50/60 dark:bg-emerald-900/10" : s.type === "bearish" ? "bg-red-50/60 dark:bg-red-900/10" : "bg-slate-50/60 dark:bg-navy-800/50"}`}>
                  <span className={`mt-0.5 ${s.type === "bullish" ? "text-emerald-600" : s.type === "bearish" ? "text-red-500" : "text-slate-400"}`}>
                    {s.type === "bullish" ? "▲" : s.type === "bearish" ? "▼" : "●"}
                  </span>
                  <div>
                    <span className="font-bold text-slate-700 dark:text-slate-200">{s.signal}</span>
                    <span className="text-slate-500 dark:text-slate-400 ml-1.5">{s.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Entry Zones */}
      {plan.entry_zones?.length > 0 && (
        <div className="border-t border-slate-200/50 dark:border-navy-700 px-4 py-3">
          <button onClick={() => setShowZones(!showZones)} className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Entry Zones ({plan.entry_zones.length})</span>
            <span className="text-xs text-slate-400">{showZones ? "▲" : "▼"}</span>
          </button>
          {showZones && (
            <div className="mt-3 space-y-1">
              {plan.entry_zones.map((z: any, i: number) => (
                <div key={i} className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-navy-800 last:border-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${ZONE_COLORS[z.type] || "bg-slate-400"}`} />
                    <span className="text-xs text-slate-600 dark:text-slate-300">{z.label}</span>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-bold ${z.type === "avoid_above" ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                      ₹{z.price.toLocaleString("en-IN")}
                    </span>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 max-w-48 truncate">{z.note}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Position Sizing Guide */}
      {plan.position_guide?.length > 0 && (
        <div className="border-t border-slate-200/50 dark:border-navy-700 px-4 py-3">
          <button onClick={() => setShowPosition(!showPosition)} className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Position Sizing Guide</span>
            <span className="text-xs text-slate-400">{showPosition ? "▲" : "▼"}</span>
          </button>
          {showPosition && (
            <div className="mt-3 space-y-2">
              {plan.position_guide.map((g: any, i: number) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <div className="shrink-0 w-12 h-12 rounded-lg bg-navy-100 dark:bg-navy-800 flex items-center justify-center">
                    <span className="text-sm font-bold text-navy-800 dark:text-gold-400">{g.allocation_pct}%</span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{g.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{g.trigger}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Accumulation Plan */}
      {plan.accumulation_plan?.length > 0 && (
        <div className="border-t border-slate-200/50 dark:border-navy-700 px-4 py-3">
          <button onClick={() => setShowAccumulation(!showAccumulation)} className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Accumulation Plan</span>
            <span className="text-xs text-slate-400">{showAccumulation ? "▲" : "▼"}</span>
          </button>
          {showAccumulation && (
            <div className="mt-3 space-y-1">
              {plan.accumulation_plan.map((m: any, i: number) => (
                <div key={i} className={`flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-navy-800 last:border-0 ${m.pct_from_ltp === 0 ? "bg-navy-50/50 dark:bg-navy-800/50 rounded px-2 -mx-2" : ""}`}>
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${m.pct_from_ltp <= 0 ? "bg-emerald-500" : "bg-red-400"}`} />
                    <span className="text-xs text-slate-600 dark:text-slate-300">{m.label}</span>
                    {m.pct_from_ltp !== 0 && <span className="text-[10px] text-slate-400">({m.pct_from_ltp > 0 ? "+" : ""}{m.pct_from_ltp}%)</span>}
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">₹{m.price.toLocaleString("en-IN")}</span>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 max-w-52 truncate">{m.action}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
