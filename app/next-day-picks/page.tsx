"use client";

import { useState, useEffect } from "react";

interface NewsSentimentSummary {
  label: "positive" | "negative" | "neutral";
  avgScore: number;
  count: number;
  topHeadlines: { title: string; sentiment: "positive" | "negative" | "neutral"; score: number }[];
}

interface PredictionRecord {
  id: number;
  target_date: string;
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: string;
  entry_price: number;
  stop_loss_pct: number;
  target_pct: number;
  status: string;
  actual_return_pct: number | null;
}

interface AccuracyStats {
  total_predictions: number;
  graded_count: number;
  pending_count: number;
  active_count?: number;
  wins: number;
  losses: number;
  flat_count: number;
  target_hits: number;
  partial_hits?: number;
  sl_hits: number;
  win_rate_pct: number | null;
  avg_return_pct: number | null;
  recent_predictions: PredictionRecord[];
}

interface AINextDayPick {
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: "high" | "medium" | "low";
  entry_price?: number;
  entry_zone?: string;
  stop_loss_price?: number;
  target_price?: number;
  support?: number | null;
  resistance?: number | null;
  expected_move_pct: { low: number; mid: number; high: number };
  entry_strategy: string;
  stop_loss_pct: number;
  target_pct: number;
  risk_reward: number;
  reasoning: string;
  key_factors: string[];
  news_sentiment?: NewsSentimentSummary;
  chart_patterns?: string[];
  indicators?: {
    rsi14: number | null;
    volume_surge: number;
    atr_pct: number | null;
  };
  live_status?: string;
  live_price?: number | null;
  live_return_pct?: number | null;
  day_high?: number | null;
  day_low?: number | null;
}

interface MarketRegime {
  regime: string;
  confidence: number;
  trend_direction: "up" | "down" | "flat";
  trend_strength: "strong" | "moderate" | "weak";
  volatility_state: "low" | "normal" | "high";
}

interface SectorPrediction {
  sector: string;
  direction: "bullish" | "bearish" | "neutral";
  momentum_score: number;
  activity_score: number;
  avg_change_pct: number;
  avg_close_strength: number;
  advancing: number;
  declining: number;
  stock_count: number;
  top_movers: { symbol: string; change_pct: number; score: number }[];
  expected_move_bias: string;
  reasons: string[];
}

interface AINextDayReport {
  scan_time: string;
  market_date: string;
  target_date: string;
  data_from_date: string;
  data_source?: "nse" | "yahoo_fallback";
  scope?: ScanScope;
  locked?: boolean;
  locked_at?: string;
  pending_next_scan_note?: string;
  market_outlook: string;
  market_breadth: { advances: number; declines: number; unchanged: number };
  market_regime?: MarketRegime | null;
  top_sectors?: SectorPrediction[];
  fii_dii_summary: string;
  total_scanned: number;
  top_bullish: AINextDayPick[];
  top_bearish: AINextDayPick[];
  raw_bullish_count: number;
  raw_bearish_count: number;
  disclaimer: string;
  model_source?: "gemini" | "groq" | "deterministic";
  validation_note?: string;
  diagnostics?: {
    eligible_instruments: number;
    daily_bullish_candidates: number;
    daily_bearish_candidates: number;
    historical_checked: number;
    historical_confirmed: number;
    news_checked?: number;
    bullish_picks: number;
    bearish_picks: number;
    rejected: Record<string, number>;
  };
  accuracy?: AccuracyStats;
}

function formatDateLabel(dateStr: string): string {
  try {
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  } catch { return dateStr; }
}

const CONVICTION_CONFIG = {
  high: { label: "HIGH", color: "text-green-400", bg: "bg-green-500/15 border-green-500/40" },
  medium: { label: "MEDIUM", color: "text-amber-400", bg: "bg-amber-500/15 border-amber-500/40" },
  low: { label: "LOW", color: "text-slate-400", bg: "bg-slate-500/15 border-slate-500/40" },
};

function statusBadge(status: string): string {
  if (status === "target_hit" || status === "win") return "bg-green-500/15 text-green-400 border-green-500/30";
  if (status === "partial_hit") return "bg-cyan-500/15 text-cyan-400 border-cyan-500/30";
  if (status === "sl_hit" || status === "loss") return "bg-red-500/15 text-red-400 border-red-500/30";
  if (status === "active") return "bg-indigo-500/15 text-indigo-400 border-indigo-500/30";
  if (status === "pending") return "bg-amber-500/15 text-amber-400 border-amber-500/30";
  return "bg-slate-500/15 text-slate-400 border-slate-500/30";
}

function formatLiveStatusLabel(pick: AINextDayPick): string | null {
  const s = pick.live_status;
  if (!s) return null;
  const retStr = pick.live_return_pct != null ? ` (${pick.live_return_pct >= 0 ? "+" : ""}${pick.live_return_pct}%)` : "";
  if (s === "target_hit") return `TARGET HIT${retStr}`;
  if (s === "partial_hit") return `PARTIAL HIT${retStr}`;
  if (s === "sl_hit") return `SL HIT${retStr}`;
  if (s === "active") return `LIVE${retStr}${pick.live_price ? ` · ₹${pick.live_price}` : ""}`;
  if (s === "win") return `CLOSED WIN${retStr}`;
  if (s === "loss") return `CLOSED LOSS${retStr}`;
  if (s === "pending") return "PENDING OPEN";
  return s.replaceAll("_", " ").toUpperCase();
}

type ScanScope = "liquid" | "all_nse";

export default function NextDayPicksPage() {
  const [report, setReport] = useState<AINextDayReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedPick, setExpandedPick] = useState<string | null>(null);
  const [tab, setTab] = useState<"bullish" | "bearish">("bullish");
  const [showLedger, setShowLedger] = useState(false);
  const [scope, setScope] = useState<ScanScope>("all_nse");

  useEffect(() => {
    loadReport(scope, false, false);
  }, [scope]);

  async function loadReport(selectedScope: ScanScope = scope, forceRescan = false, statusOnly = false) {
    setLoading(true);
    setError(null);
    try {
      if (statusOnly && !forceRescan) {
        const lockedRes = await fetch(`/api/next-day-picks?mode=locked&scope=${selectedScope}`);
        if (lockedRes.ok) {
          const lockedPayload = await lockedRes.json();
          if (lockedPayload?.report) {
            setReport(lockedPayload.report);
            setLoading(false);
            return;
          }
        }
      }

      const res = await fetch(`/api/next-day-picks?mode=ai&scope=${selectedScope}${forceRescan ? "&force=1" : ""}`);
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setReport(data);
    } catch (e: any) {
      setError(e.message || "Failed to load predictions");
    } finally {
      setLoading(false);
    }
  }

  function renderPickCard(pick: AINextDayPick, idx: number) {
    const isBullish = pick.direction === "bullish";
    const conv = CONVICTION_CONFIG[pick.conviction] || CONVICTION_CONFIG.low;
    const cardKey = `${pick.symbol}-${pick.direction}`;
    const isExpanded = expandedPick === cardKey;
    const news = pick.news_sentiment;

    return (
      <div key={cardKey}
        className={`rounded-xl border overflow-hidden transition-all ${isBullish ? "border-green-500/20 bg-green-500/[0.02]" : "border-red-500/20 bg-red-500/[0.02]"}`}>
        <div className="p-4 cursor-pointer hover:bg-white/[0.02] transition-colors" onClick={() => setExpandedPick(isExpanded ? null : cardKey)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-500 font-mono">#{idx + 1}</span>
                <span className="font-bold text-base text-slate-900 dark:text-white">{pick.symbol}</span>
                {pick.entry_price ? (
                  <span className="text-xs text-slate-500 font-mono">₹{pick.entry_price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                ) : null}
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-semibold uppercase tracking-wider ${conv.bg} ${conv.color}`}>{conv.label}</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${isBullish ? "bg-green-500/15 text-green-400" : "bg-red-500/15 text-red-400"}`}>
                  {isBullish ? "▲ BULLISH" : "▼ BEARISH"}
                </span>
                {pick.live_status && (
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-semibold ${statusBadge(pick.live_status)}`}>
                    {formatLiveStatusLabel(pick)}
                  </span>
                )}
                {news && news.count > 0 && (
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-semibold ${
                    news.label === "positive" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : news.label === "negative" ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                    : "bg-slate-500/10 text-slate-400 border-slate-500/30"
                  }`}>
                    News: {news.label} ({news.avgScore}/100)
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 mt-1.5 line-clamp-2">{pick.reasoning}</div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className={`text-lg font-bold ${isBullish ? "text-green-500" : "text-red-400"}`}>
                {pick.expected_move_pct.mid >= 0 ? "+" : ""}{pick.expected_move_pct.mid}%
              </div>
              <div className="text-[10px] text-slate-500">expected</div>
            </div>
          </div>

          {/* Indicator + Pattern + Key Factor chips */}
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {pick.indicators?.rsi14 != null && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400">RSI {pick.indicators.rsi14}</span>
            )}
            {pick.indicators && pick.indicators.volume_surge > 0 && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400">Vol {pick.indicators.volume_surge}x (20D)</span>
            )}
            {pick.chart_patterns && pick.chart_patterns.slice(0, 2).map((pat, i) => (
              <span key={`pat-${i}`} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400">{pat}</span>
            ))}
            {pick.key_factors.slice(0, 3).map((f, i) => (
              <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400">{f}</span>
            ))}
          </div>
        </div>

        {/* Expanded detail */}
        {isExpanded && (
          <div className="border-t border-slate-200 dark:border-slate-700/40 p-4 bg-slate-50 dark:bg-[#0a0f1e] space-y-4">
            {/* Expected Move Range */}
            <div>
              <h5 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Expected Move Range</h5>
              <div className="flex gap-3">
                <div className="flex-1 text-center bg-white dark:bg-[#131b30] rounded-lg py-2 border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[9px] text-slate-500">Bear Case</div>
                  <div className={`text-sm font-bold ${pick.expected_move_pct.low >= 0 ? "text-green-500" : "text-red-400"}`}>
                    {pick.expected_move_pct.low >= 0 ? "+" : ""}{pick.expected_move_pct.low}%
                  </div>
                </div>
                <div className="flex-1 text-center bg-white dark:bg-[#131b30] rounded-lg py-2 border-2 border-amber-500/30">
                  <div className="text-[9px] text-amber-500">Expected</div>
                  <div className={`text-lg font-bold ${pick.expected_move_pct.mid >= 0 ? "text-green-500" : "text-red-400"}`}>
                    {pick.expected_move_pct.mid >= 0 ? "+" : ""}{pick.expected_move_pct.mid}%
                  </div>
                </div>
                <div className="flex-1 text-center bg-white dark:bg-[#131b30] rounded-lg py-2 border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[9px] text-slate-500">Bull Case</div>
                  <div className={`text-sm font-bold ${pick.expected_move_pct.high >= 0 ? "text-green-500" : "text-red-400"}`}>
                    {pick.expected_move_pct.high >= 0 ? "+" : ""}{pick.expected_move_pct.high}%
                  </div>
                </div>
              </div>
            </div>

            {/* Trade Setup */}
            <div>
              <h5 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Chart-Anchored Trade Setup</h5>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">Entry Zone</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{pick.entry_zone || (pick.entry_price ? `₹${pick.entry_price}` : "Market")}</div>
                </div>
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">Stop Loss</div>
                  <div className="text-xs font-bold text-red-400">
                    {pick.stop_loss_price ? `₹${pick.stop_loss_price}` : ""} ({pick.stop_loss_pct}%)
                  </div>
                </div>
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">Target</div>
                  <div className="text-xs font-bold text-green-500">
                    {pick.target_price ? `₹${pick.target_price}` : ""} ({pick.target_pct}%)
                  </div>
                </div>
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">R:R Ratio</div>
                  <div className="text-xs font-bold text-amber-500">1:{pick.risk_reward}</div>
                </div>
              </div>
              {(pick.support != null || pick.resistance != null) && (
                <div className="flex gap-4 text-[11px] text-slate-500 mt-2">
                  {pick.support != null && <span>Nearest Support: <strong className="text-slate-700 dark:text-slate-300">₹{pick.support}</strong></span>}
                  {pick.resistance != null && <span>Nearest Resistance: <strong className="text-slate-700 dark:text-slate-300">₹{pick.resistance}</strong></span>}
                </div>
              )}
            </div>

            {/* Entry Strategy */}
            <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1">Entry Strategy</div>
              <div className="text-xs text-slate-700 dark:text-slate-300">{pick.entry_strategy}</div>
            </div>

            {/* News Headlines */}
            {news && news.topHeadlines.length > 0 && (
              <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
                <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">
                  News Catalysts ({news.count} articles · {news.avgScore}/100)
                </div>
                <ul className="space-y-1">
                  {news.topHeadlines.map((h, i) => (
                    <li key={i} className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                      <span className="truncate">{h.title}</span>
                      <span className={`shrink-0 text-[10px] uppercase font-semibold ${
                        h.sentiment === "positive" ? "text-emerald-400" : h.sentiment === "negative" ? "text-rose-400" : "text-slate-400"
                      }`}>{h.sentiment}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Full Reasoning */}
            <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1">AI Reasoning</div>
              <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{pick.reasoning}</div>
            </div>

            {/* Link to stock detail */}
            <a href={`/stock/${pick.symbol}`} className="text-xs text-amber-500 hover:text-amber-400 underline">View full stock analysis →</a>
          </div>
        )}
      </div>
    );
  }

  const acc = report?.accuracy;

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Picks for {report ? formatDateLabel(report.target_date) : "Tomorrow"}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Next-day momentum predictions combining news sentiment, chart patterns, 20D volume surge, market regime &amp; NSE closing data
          </p>
          {report && report.data_from_date !== report.target_date && (
            <p className="text-xs text-amber-500 mt-1">
              Based on market data from {formatDateLabel(report.data_from_date)}
            </p>
          )}
          {report?.model_source && (
            <p className="text-[11px] text-slate-500 mt-1">
              Model: {report.model_source === "deterministic" ? "deterministic scanner" : `${report.model_source} with validated candidates`}
              {report.data_source === "yahoo_fallback" ? " · Source: Yahoo Finance NSE liquid universe (NSE API timed out)" : " · Source: NSE + Yahoo Finance"}
              {report.locked ? " · 🔒 Locked Daily Picks (constant until next 7 PM IST scan)" : ""}. {report.validation_note || ""}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as "liquid" | "all_nse")}
            disabled={loading}
            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-medium"
          >
            <option value="all_nse">All ~2,000 NSE Stocks (7 PM Auto-Lock)</option>
            <option value="liquid">Top 300+ Liquid NSE (~10s)</option>
          </select>
          <button onClick={() => loadReport(scope, false, true)} disabled={loading}
            className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-white font-medium px-4 py-2 rounded-xl text-sm flex items-center gap-2">
            <span className={loading ? "animate-spin inline-block" : ""}>&#x21bb;</span>
            {loading ? "Updating..." : "Refresh Live Status"}
          </button>
          <button
            onClick={() => loadReport(scope, true)}
            disabled={loading}
            title="Override today's locked picks with a fresh scan"
            className="border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-600 dark:text-slate-300 font-medium px-3 py-2 rounded-xl text-xs"
          >
            Force Re-scan
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-400">
          {error}
          <button onClick={() => loadReport(scope, false)} className="ml-3 underline">Retry</button>
        </div>
      )}

      {loading && !report && (
        <div className="text-center py-16">
          <div className="inline-flex items-center gap-3 text-sm text-slate-500">
            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            Analyzing NSE closing data, 20D volume, chart patterns, news sentiment &amp; grading past picks...
          </div>
        </div>
      )}

      {report && (
        <div className="space-y-6">
          {(report.pending_next_scan_note || report.data_source === "yahoo_fallback") && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 space-y-1">
              {report.pending_next_scan_note && (
                <p className="font-semibold">🔒 {report.pending_next_scan_note}</p>
              )}
              {report.data_source === "yahoo_fallback" && (
                <p>
                  ⚠️ NSE Bhavcopy / FII-DII API did not respond yet (NSE typically finalizes EOD Bhavcopy after 6:30–7:00 PM IST). Check back post <strong>7:00 PM IST</strong> when the automatic 2,000+ NSE scan locks fresh EOD picks — current numbers used live Yahoo Finance OHLCV + news + Gemini.
                </p>
              )}
            </div>
          )}

          {report.diagnostics && report.top_bullish.length === 0 && report.top_bearish.length === 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-700 dark:text-amber-300">
              <p className="font-semibold">No stock passed the publication gate</p>
              <p className="text-xs mt-1">Scanned {report.diagnostics.eligible_instruments} eligible NSE equity/ETF instruments; {report.diagnostics.daily_bullish_candidates} bullish and {report.diagnostics.daily_bearish_candidates} bearish daily candidates reached historical validation. {report.diagnostics.historical_confirmed} passed the historical check.</p>
              {Object.keys(report.diagnostics.rejected).length > 0 && <p className="text-xs mt-1">Rejected: {Object.entries(report.diagnostics.rejected).map(([reason, count]) => `${reason.replaceAll("_", " ")} (${count})`).join(" · ")}</p>}
            </div>
          )}

          {/* Market Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Breadth */}
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">Market Breadth</div>
              <div className="flex items-center gap-3">
                <span className="text-green-500 font-bold text-lg">{report.market_breadth.advances}</span>
                <span className="text-slate-400 text-xs">vs</span>
                <span className="text-red-400 font-bold text-lg">{report.market_breadth.declines}</span>
              </div>
              <div className="flex items-center gap-1 mt-2 h-2 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700">
                <div className="h-full bg-green-500 rounded-l-full" style={{ width: `${report.market_breadth.advances / Math.max(1, report.market_breadth.advances + report.market_breadth.declines + report.market_breadth.unchanged) * 100}%` }} />
                <div className="h-full bg-red-500 rounded-r-full" style={{ width: `${report.market_breadth.declines / Math.max(1, report.market_breadth.advances + report.market_breadth.declines + report.market_breadth.unchanged) * 100}%` }} />
              </div>
              <div className="text-[10px] text-slate-500 mt-1">{report.total_scanned} stocks scanned</div>
            </div>

            {/* Market Regime */}
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">NIFTY Regime</div>
              {report.market_regime ? (
                <>
                  <div className={`text-base font-bold ${
                    report.market_regime.regime.includes("BULL") ? "text-green-500"
                    : report.market_regime.regime.includes("BEAR") ? "text-red-400"
                    : "text-amber-400"
                  }`}>
                    {report.market_regime.regime.replaceAll("_", " ")}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {report.market_regime.confidence}% conf · {report.market_regime.volatility_state} volatility
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-500">Regime unavailable</div>
              )}
            </div>

            {/* FII/DII */}
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">FII / DII Activity</div>
              <div className="text-xs text-slate-700 dark:text-slate-300">{report.fii_dii_summary}</div>
            </div>

            {/* Signal Count */}
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">Signals Detected</div>
              <div className="flex items-center gap-4">
                <div>
                  <span className="text-green-500 font-bold text-lg">{report.raw_bullish_count}</span>
                  <span className="text-[10px] text-slate-500 ml-1">Bullish</span>
                </div>
                <div>
                  <span className="text-red-400 font-bold text-lg">{report.raw_bearish_count}</span>
                  <span className="text-[10px] text-slate-500 ml-1">Bearish</span>
                </div>
              </div>
              <div className="text-[10px] text-slate-500 mt-1.5">
                Top {report.top_bullish.length} bullish, {report.top_bearish.length} bearish · {report.diagnostics?.news_checked ?? 0} news-checked
              </div>
            </div>
          </div>

          {/* Live Prediction Accuracy Scorecard */}
          {acc && (
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Prediction Accuracy Ledger</div>
                  <div className="text-xs text-slate-500">Auto-graded against next-session NSE Open/High/Low/Close</div>
                </div>
                {acc.recent_predictions.length > 0 && (
                  <button
                    onClick={() => setShowLedger(v => !v)}
                    className="text-xs text-accent-400 hover:underline font-medium"
                  >
                    {showLedger ? "Hide history" : `View ${acc.recent_predictions.length} logged picks`}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <div className="rounded-lg bg-slate-50 dark:bg-[#131b30] p-2.5 text-center">
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {acc.win_rate_pct != null ? `${acc.win_rate_pct}%` : "—"}
                  </div>
                  <div className="text-[10px] text-slate-500">Win Rate</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#131b30] p-2.5 text-center">
                  <div className={`text-base font-bold ${
                    acc.avg_return_pct == null ? "text-slate-400" : acc.avg_return_pct >= 0 ? "text-green-500" : "text-red-400"
                  }`}>
                    {acc.avg_return_pct != null ? `${acc.avg_return_pct >= 0 ? "+" : ""}${acc.avg_return_pct}%` : "—"}
                  </div>
                  <div className="text-[10px] text-slate-500">Avg Return</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#131b30] p-2.5 text-center">
                  <div className="text-base font-bold text-green-500">{acc.target_hits}</div>
                  <div className="text-[10px] text-slate-500">Full Target Hits</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#131b30] p-2.5 text-center">
                  <div className="text-base font-bold text-cyan-400">{acc.partial_hits ?? 0}</div>
                  <div className="text-[10px] text-slate-500">Partial Target Hits</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#131b30] p-2.5 text-center">
                  <div className="text-base font-bold text-red-400">{acc.sl_hits}</div>
                  <div className="text-[10px] text-slate-500">Stop-Loss Hits</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#131b30] p-2.5 text-center">
                  <div className="text-base font-bold text-amber-400">{(acc.active_count ?? 0) + acc.pending_count}</div>
                  <div className="text-[10px] text-slate-500">Live / Pending</div>
                </div>
              </div>

              {showLedger && acc.recent_predictions.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-700/60">
                      <tr>
                        <th className="py-2 pr-3">Target Date</th>
                        <th className="py-2 pr-3">Symbol</th>
                        <th className="py-2 pr-3">Dir</th>
                        <th className="py-2 pr-3">Entry</th>
                        <th className="py-2 pr-3">Target / SL</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Return</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {acc.recent_predictions.map(row => (
                        <tr key={row.id}>
                          <td className="py-2 pr-3 font-mono text-slate-500">{row.target_date}</td>
                          <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{row.symbol}</td>
                          <td className={`py-2 pr-3 uppercase font-semibold ${row.direction === "bullish" ? "text-green-500" : "text-red-400"}`}>{row.direction}</td>
                          <td className="py-2 pr-3 font-mono">₹{row.entry_price.toFixed(2)}</td>
                          <td className="py-2 pr-3 text-slate-500">+{row.target_pct}% / -{row.stop_loss_pct}%</td>
                          <td className="py-2 pr-3">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${statusBadge(row.status)}`}>
                              {row.status.replaceAll("_", " ")}
                            </span>
                          </td>
                          <td className={`py-2 text-right font-mono font-semibold ${
                            row.actual_return_pct == null ? "text-slate-400" : row.actual_return_pct >= 0 ? "text-green-500" : "text-red-400"
                          }`}>
                            {row.actual_return_pct != null ? `${row.actual_return_pct >= 0 ? "+" : ""}${row.actual_return_pct}%` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Market Outlook */}
          <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 rounded-xl border border-amber-500/20 p-4">
            <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold uppercase tracking-wider mb-1">AI Market Outlook for {formatDateLabel(report.target_date)}</div>
            <div className="text-sm text-slate-800 dark:text-slate-200">{report.market_outlook}</div>
          </div>

          {/* Top Sectors for Tomorrow */}
          {report.top_sectors && report.top_sectors.length > 0 && (
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Top Sectors for Tomorrow</div>
                  <div className="text-xs text-slate-500">Ranked by breadth, closing strength, 20D volume &amp; expected price movement</div>
                </div>
                <div className="text-[11px] text-slate-500">
                  Leading: <strong className="text-green-500">{report.top_sectors.filter(s => s.direction === "bullish").length} bullish</strong> · <strong className="text-red-400">{report.top_sectors.filter(s => s.direction === "bearish").length} bearish</strong>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {report.top_sectors.slice(0, 6).map(sec => {
                  const isBull = sec.direction === "bullish";
                  const isBear = sec.direction === "bearish";
                  return (
                    <div
                      key={sec.sector}
                      className={`rounded-xl border p-3 ${
                        isBull ? "border-green-500/25 bg-green-500/[0.03]"
                        : isBear ? "border-red-500/25 bg-red-500/[0.03]"
                        : "border-slate-200 dark:border-slate-700/50 bg-slate-50/50 dark:bg-[#131b30]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{sec.sector}</div>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold uppercase ${
                          isBull ? "bg-green-500/15 text-green-400"
                          : isBear ? "bg-red-500/15 text-red-400"
                          : "bg-amber-500/15 text-amber-400"
                        }`}>
                          {isBull ? "▲ Rising" : isBear ? "▼ Weak" : "◆ Active"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mb-2">{sec.expected_move_bias}</div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                        <span>Avg: <strong className={sec.avg_change_pct >= 0 ? "text-green-500" : "text-red-400"}>{sec.avg_change_pct >= 0 ? "+" : ""}{sec.avg_change_pct}%</strong></span>
                        <span>Breadth: <strong className="text-slate-700 dark:text-slate-200">{sec.advancing}/{sec.stock_count}</strong></span>
                        <span>Activity: <strong className="text-amber-400">{sec.activity_score}/100</strong></span>
                      </div>
                      {sec.top_movers.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/40">
                          {sec.top_movers.map(m => (
                            <a
                              key={m.symbol}
                              href={`/stock/${encodeURIComponent(m.symbol)}`}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-accent-400"
                            >
                              {m.symbol} {m.change_pct >= 0 ? "+" : ""}{m.change_pct}%
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab Selector */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1 w-fit">
            <button onClick={() => setTab("bullish")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "bullish" ? "bg-white dark:bg-slate-700 text-green-600 dark:text-green-400 shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}>
              ▲ Bullish Picks ({report.top_bullish.length})
            </button>
            <button onClick={() => setTab("bearish")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "bearish" ? "bg-white dark:bg-slate-700 text-red-500 dark:text-red-400 shadow-sm" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}>
              ▼ Bearish Picks ({report.top_bearish.length})
            </button>
          </div>

          {/* Picks */}
          <div className="space-y-3">
            {tab === "bullish" && (
              report.top_bullish.length > 0
                ? report.top_bullish.map((p, i) => renderPickCard(p, i))
                : <div className="text-center py-8 text-slate-500 text-sm">No strong bullish signals detected today</div>
            )}
            {tab === "bearish" && (
              report.top_bearish.length > 0
                ? report.top_bearish.map((p, i) => renderPickCard(p, i))
                : <div className="text-center py-8 text-slate-500 text-sm">No strong bearish signals detected today</div>
            )}
          </div>

          {/* Scan Info */}
          <div className="text-[10px] text-slate-500 flex items-center gap-3 flex-wrap">
            <span>Scanned: {new Date(report.scan_time).toLocaleString("en-IN")}</span>
            <span>Data from: {formatDateLabel(report.data_from_date)}</span>
            <span>Picks for: {formatDateLabel(report.target_date)}</span>
          </div>

          {/* Disclaimer */}
          <div className="bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-200 dark:border-slate-700/40 p-4">
            <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">Disclaimer</div>
            <div className="text-[11px] text-slate-500 leading-relaxed">{report.disclaimer}</div>
            <div className="text-[11px] text-slate-500 mt-2 space-y-0.5">
              <div><span className="font-medium text-slate-600 dark:text-slate-400">Data Sources:</span> NSE Bhavcopy (OHLCV), Delivery %, Bulk/Block Deals, FII/DII, News RSS + LLM Sentiment, NIFTY Regime</div>
              <div><span className="font-medium text-slate-600 dark:text-slate-400">Signals:</span> Closing pattern, delivery conviction, 20D volume surge, chart patterns, RSI/MACD/ATR, news catalyst</div>
              <div><span className="font-medium text-slate-600 dark:text-slate-400">Strategy:</span> BTST (Buy Today Sell Tomorrow) / Next-day intraday plays</div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
