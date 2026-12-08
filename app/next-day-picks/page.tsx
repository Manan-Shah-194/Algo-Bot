"use client";

import { useState, useEffect } from "react";

interface AINextDayPick {
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: "high" | "medium" | "low";
  expected_move_pct: { low: number; mid: number; high: number };
  entry_strategy: string;
  stop_loss_pct: number;
  target_pct: number;
  risk_reward: number;
  reasoning: string;
  key_factors: string[];
}

interface AINextDayReport {
  scan_time: string;
  market_date: string;
  target_date: string;
  data_from_date: string;
  market_outlook: string;
  market_breadth: { advances: number; declines: number; unchanged: number };
  fii_dii_summary: string;
  total_scanned: number;
  top_bullish: AINextDayPick[];
  top_bearish: AINextDayPick[];
  raw_bullish_count: number;
  raw_bearish_count: number;
  disclaimer: string;
  model_source?: "gemini" | "groq" | "deterministic";
  validation_note?: string;
  diagnostics?: { eligible_instruments: number; daily_bullish_candidates: number; daily_bearish_candidates: number; historical_checked: number; historical_confirmed: number; bullish_picks: number; bearish_picks: number; rejected: Record<string, number> };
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

export default function NextDayPicksPage() {
  const [report, setReport] = useState<AINextDayReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedPick, setExpandedPick] = useState<string | null>(null);
  const [tab, setTab] = useState<"bullish" | "bearish">("bullish");

  useEffect(() => {
    loadReport();
  }, []);

  async function loadReport() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/next-day-picks?mode=ai");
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

    return (
      <div key={cardKey}
        className={`rounded-xl border overflow-hidden transition-all ${isBullish ? "border-green-500/20 bg-green-500/[0.02]" : "border-red-500/20 bg-red-500/[0.02]"}`}>
        <div className="p-4 cursor-pointer hover:bg-white/[0.02] transition-colors" onClick={() => setExpandedPick(isExpanded ? null : cardKey)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-500 font-mono">#{idx + 1}</span>
                <span className="font-bold text-base text-slate-900 dark:text-white">{pick.symbol}</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-semibold uppercase tracking-wider ${conv.bg} ${conv.color}`}>{conv.label}</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${isBullish ? "bg-green-500/15 text-green-400" : "bg-red-500/15 text-red-400"}`}>
                  {isBullish ? "▲ BULLISH" : "▼ BEARISH"}
                </span>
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

          {/* Key factors chips */}
          {pick.key_factors.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {pick.key_factors.slice(0, 4).map((f, i) => (
                <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400">{f}</span>
              ))}
            </div>
          )}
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
              <h5 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Trade Setup</h5>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">Stop Loss</div>
                  <div className="text-xs font-bold text-red-400">{pick.stop_loss_pct}%</div>
                </div>
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">Target</div>
                  <div className="text-xs font-bold text-green-500">{pick.target_pct}%</div>
                </div>
                <div className="bg-white dark:bg-[#131b30] rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/40">
                  <div className="text-[10px] text-slate-500">R:R Ratio</div>
                  <div className="text-xs font-bold text-amber-500">1:{pick.risk_reward}</div>
                </div>
              </div>
            </div>

            {/* Entry Strategy */}
            <div className="bg-white dark:bg-[#131b30] rounded-lg p-3 border border-slate-200 dark:border-slate-700/40">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1">Entry Strategy</div>
              <div className="text-xs text-slate-700 dark:text-slate-300">{pick.entry_strategy}</div>
            </div>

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

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Picks for {report ? formatDateLabel(report.target_date) : "Tomorrow"}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            AI-powered rally predictions based on NSE closing data, delivery %, volume, candle patterns &amp; institutional activity
          </p>
          {report && report.data_from_date !== report.target_date && (
            <p className="text-xs text-amber-500 mt-1">
              Based on market data from {formatDateLabel(report.data_from_date)}
            </p>
          )}
          {report?.model_source && (
            <p className="text-[11px] text-slate-500 mt-1">
              Model: {report.model_source === "deterministic" ? "deterministic scanner" : `${report.model_source} with validated candidates`}. {report.validation_note || ""}
            </p>
          )}
        </div>
        <button onClick={loadReport} disabled={loading}
          className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-white font-medium px-4 py-2 rounded-xl text-sm flex items-center gap-2">
          <span className={loading ? "animate-spin inline-block" : ""}>&#x21bb;</span>
          {loading ? "Scanning..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-400">
          {error}
          <button onClick={loadReport} className="ml-3 underline">Retry</button>
        </div>
      )}

      {loading && !report && (
        <div className="text-center py-16">
          <div className="inline-flex items-center gap-3 text-sm text-slate-500">
            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            Fetching NSE bhavcopy, delivery data, bulk/block deals, FII/DII activity...
          </div>
        </div>
      )}

      {report && (
        <div className="space-y-6">
          {report.diagnostics && report.top_bullish.length === 0 && report.top_bearish.length === 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-700 dark:text-amber-300">
              <p className="font-semibold">No stock passed the publication gate</p>
              <p className="text-xs mt-1">Scanned {report.diagnostics.eligible_instruments} eligible NSE equity/ETF instruments; {report.diagnostics.daily_bullish_candidates} bullish and {report.diagnostics.daily_bearish_candidates} bearish daily candidates reached historical validation. {report.diagnostics.historical_confirmed} passed the historical check.</p>
              {Object.keys(report.diagnostics.rejected).length > 0 && <p className="text-xs mt-1">Rejected: {Object.entries(report.diagnostics.rejected).map(([reason, count]) => `${reason.replaceAll("_", " ")} (${count})`).join(" · ")}</p>}
            </div>
          )}
          {/* Market Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Breadth */}
            <div className="bg-white dark:bg-[#0f1729] rounded-xl border border-slate-200 dark:border-slate-700/60 p-4">
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1.5">Market Breadth</div>
              <div className="flex items-center gap-3">
                <span className="text-green-500 font-bold text-lg">{report.market_breadth.advances}</span>
                <span className="text-slate-400 text-xs">vs</span>
                <span className="text-red-400 font-bold text-lg">{report.market_breadth.declines}</span>
              </div>
              <div className="flex items-center gap-1 mt-2 h-2 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700">
                <div className="h-full bg-green-500 rounded-l-full" style={{ width: `${report.market_breadth.advances / (report.market_breadth.advances + report.market_breadth.declines + report.market_breadth.unchanged) * 100}%` }} />
                <div className="h-full bg-red-500 rounded-r-full" style={{ width: `${report.market_breadth.declines / (report.market_breadth.advances + report.market_breadth.declines + report.market_breadth.unchanged) * 100}%` }} />
              </div>
              <div className="text-[10px] text-slate-500 mt-1">{report.total_scanned} stocks scanned</div>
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
                Top {report.top_bullish.length} bullish, {report.top_bearish.length} bearish picks by AI
              </div>
            </div>
          </div>

          {/* Market Outlook */}
          <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 rounded-xl border border-amber-500/20 p-4">
            <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold uppercase tracking-wider mb-1">AI Market Outlook for {formatDateLabel(report.target_date)}</div>
            <div className="text-sm text-slate-800 dark:text-slate-200">{report.market_outlook}</div>
          </div>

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
              <div><span className="font-medium text-slate-600 dark:text-slate-400">Data Sources:</span> NSE Bhavcopy (OHLCV), Delivery %, Bulk/Block Deals, FII/DII Activity</div>
              <div><span className="font-medium text-slate-600 dark:text-slate-400">Signals:</span> Closing pattern, delivery conviction, volume surge, candle patterns, institutional deals, momentum</div>
              <div><span className="font-medium text-slate-600 dark:text-slate-400">Strategy:</span> BTST (Buy Today Sell Tomorrow) / Next-day intraday plays</div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
