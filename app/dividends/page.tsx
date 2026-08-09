"use client";

import { useState } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface DividendAnalysis {
  ticker: string; name: string; current_price: number; dividend_yield: number;
  annual_dividend: number; payout_ratio: number; dividend_cagr_3y: number;
  dividend_cagr_5y: number; consistency_score: number; sustainability_score: number;
  growth_rating: string; history: { date: string; amount: number; type: string }[];
  sector_avg_yield: number; relative_yield: string; risk_factors: string[];
  strengths: string[]; ai_summary: string;
}

interface PortfolioDiv {
  total_annual_income: number; monthly_income_estimate: number; portfolio_yield: number;
  income_by_ticker: { ticker: string; annual_income: number; yield: number; weight_pct: number }[];
  reinvestment_projection: { year: number; value: number; income: number }[];
  top_yielders: string[]; sustainability_risks: string[]; ai_summary: string;
}

interface ScreenerStock {
  ticker: string; name: string; price: number; yield: number; payout_ratio: number;
  cagr_5y: number; consistency: number; sustainability: number; recommendation: string; score: number;
}

export default function DividendsPage() {
  const [tab, setTab] = useState<"stock" | "portfolio" | "screener">("stock");
  const [ticker, setTicker] = useState("");
  const [analysis, setAnalysis] = useState<DividendAnalysis | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioDiv | null>(null);
  const [screener, setScreener] = useState<ScreenerStock[]>([]);
  const [loading, setLoading] = useState(false);

  async function analyzeStock() {
    if (!ticker.trim()) return;
    setLoading(true);
    const res = await fetch(`/api/dividends?ticker=${ticker.trim().toUpperCase()}`);
    setAnalysis(await res.json());
    setLoading(false);
  }

  async function loadPortfolio() {
    setLoading(true);
    const res = await fetch("/api/dividends?action=portfolio");
    setPortfolio(await res.json());
    setLoading(false);
  }

  async function loadScreener() {
    setLoading(true);
    const res = await fetch("/api/dividends?action=screener");
    const data = await res.json();
    setScreener(data.stocks ?? []);
    setLoading(false);
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Dividend Intelligence</h1>
        <p className="text-sm text-slate-400">Complete dividend analysis, income tracking, and yield screening.</p>
      </div>

      <div className="flex gap-2 mb-6">
        {(["stock", "portfolio", "screener"] as const).map(t => (
          <button key={t} onClick={() => { setTab(t); if (t === "portfolio") loadPortfolio(); if (t === "screener") loadScreener(); }}
            className={`px-4 py-2 rounded-xl text-sm font-medium ${tab === t ? "bg-gold-500 text-navy-950" : "bg-navy-800 text-slate-300 hover:bg-navy-700"}`}>
            {t === "stock" ? "Stock Analysis" : t === "portfolio" ? "Portfolio Income" : "Dividend Screener"}
          </button>
        ))}
      </div>

      {tab === "stock" && (
        <>
          <div className="flex gap-2 mb-6">
            <div className="w-48">
              <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. ITC)"
                className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm w-full" />
            </div>
            <button onClick={analyzeStock} disabled={loading} className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-5 py-2.5 rounded-xl text-sm">
              {loading ? "Analyzing…" : "Analyze"}
            </button>
          </div>

          {analysis && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-navy-950 dark:text-white">{analysis.ticker}</h2>
                    <p className="text-sm text-slate-400">{analysis.name} — ₹{analysis.current_price.toFixed(2)}</p>
                  </div>
                  <div className={`text-center px-4 py-2 rounded-xl ${analysis.growth_rating === "excellent" ? "bg-green-500/20 text-green-400" : analysis.growth_rating === "good" ? "bg-green-500/10 text-green-300" : "bg-navy-700 text-slate-300"}`}>
                    <div className="text-lg font-bold">{analysis.dividend_yield.toFixed(1)}%</div>
                    <div className="text-[10px]">Yield</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                  <div className="bg-navy-900 rounded-xl p-3 text-center"><div className="text-lg font-bold text-gold-500">₹{analysis.annual_dividend.toFixed(2)}</div><div className="text-[10px] text-slate-400">Annual Dividend</div></div>
                  <div className="bg-navy-900 rounded-xl p-3 text-center"><div className="text-lg font-bold text-gold-500">{analysis.payout_ratio.toFixed(0)}%</div><div className="text-[10px] text-slate-400">Payout Ratio</div></div>
                  <div className="bg-navy-900 rounded-xl p-3 text-center"><div className="text-lg font-bold text-gold-500">{analysis.consistency_score}</div><div className="text-[10px] text-slate-400">Consistency</div></div>
                  <div className="bg-navy-900 rounded-xl p-3 text-center"><div className="text-lg font-bold text-gold-500">{analysis.sustainability_score}</div><div className="text-[10px] text-slate-400">Sustainability</div></div>
                </div>

                <p className="text-sm text-slate-300 mb-4">{analysis.ai_summary}</p>

                <div className="grid grid-cols-2 gap-4">
                  {analysis.strengths.length > 0 && (
                    <div><div className="text-xs font-semibold text-green-400 mb-1">Strengths</div>
                      {analysis.strengths.map((s, i) => <div key={i} className="text-xs text-slate-300">+ {s}</div>)}</div>
                  )}
                  {analysis.risk_factors.length > 0 && (
                    <div><div className="text-xs font-semibold text-red-400 mb-1">Risks</div>
                      {analysis.risk_factors.map((r, i) => <div key={i} className="text-xs text-slate-300">- {r}</div>)}</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "portfolio" && (
        <>
          {loading && <div className="text-center py-8 text-slate-400 animate-pulse">Loading portfolio dividends…</div>}
          {portfolio && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700 text-center">
                  <div className="text-xl font-bold text-gold-500">₹{portfolio.total_annual_income.toLocaleString("en-IN")}</div><div className="text-xs text-slate-400">Annual Income</div></div>
                <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700 text-center">
                  <div className="text-xl font-bold text-gold-500">₹{portfolio.monthly_income_estimate.toLocaleString("en-IN")}</div><div className="text-xs text-slate-400">Monthly Estimate</div></div>
                <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700 text-center">
                  <div className="text-xl font-bold text-gold-500">{portfolio.portfolio_yield.toFixed(1)}%</div><div className="text-xs text-slate-400">Portfolio Yield</div></div>
                <div className="bg-white dark:bg-navy-800 rounded-xl p-4 border border-slate-200 dark:border-navy-700 text-center">
                  <div className="text-xl font-bold text-gold-500">{portfolio.top_yielders.length}</div><div className="text-xs text-slate-400">Yielders</div></div>
              </div>

              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <p className="text-sm text-slate-300 mb-4">{portfolio.ai_summary}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-navy-700">
                      <th className="text-left py-2 px-3 text-xs text-slate-400">Ticker</th>
                      <th className="text-right py-2 px-3 text-xs text-slate-400">Yield</th>
                      <th className="text-right py-2 px-3 text-xs text-slate-400">Annual Income</th>
                      <th className="text-right py-2 px-3 text-xs text-slate-400">Weight</th>
                    </tr></thead>
                    <tbody>{portfolio.income_by_ticker.map(t => (
                      <tr key={t.ticker} className="border-b border-navy-700/50">
                        <td className="py-2 px-3 text-gold-500 font-medium">{t.ticker}</td>
                        <td className="py-2 px-3 text-slate-300 text-right">{t.yield.toFixed(1)}%</td>
                        <td className="py-2 px-3 text-slate-300 text-right">₹{Math.round(t.annual_income).toLocaleString("en-IN")}</td>
                        <td className="py-2 px-3 text-slate-300 text-right">{t.weight_pct.toFixed(1)}%</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "screener" && (
        <>
          {loading && <div className="text-center py-8 text-slate-400 animate-pulse">Screening dividend stocks…</div>}
          {screener.length > 0 && (
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-navy-700">
                  <th className="text-left py-3 px-3 text-xs text-slate-400">Ticker</th>
                  <th className="text-right py-3 px-3 text-xs text-slate-400">Price</th>
                  <th className="text-right py-3 px-3 text-xs text-slate-400">Yield</th>
                  <th className="text-right py-3 px-3 text-xs text-slate-400">Payout</th>
                  <th className="text-right py-3 px-3 text-xs text-slate-400">Consistency</th>
                  <th className="text-right py-3 px-3 text-xs text-slate-400">Sustainability</th>
                  <th className="text-left py-3 px-3 text-xs text-slate-400">Rec</th>
                </tr></thead>
                <tbody>{screener.map(s => (
                  <tr key={s.ticker} className="border-b border-navy-700/50">
                    <td className="py-2 px-3"><span className="text-gold-500 font-medium">{s.ticker}</span><br /><span className="text-[10px] text-slate-500">{s.name}</span></td>
                    <td className="py-2 px-3 text-slate-300 text-right">₹{s.price.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right font-medium text-green-400">{s.yield.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-slate-300 text-right">{s.payout_ratio.toFixed(0)}%</td>
                    <td className="py-2 px-3 text-slate-300 text-right">{s.consistency}</td>
                    <td className="py-2 px-3 text-slate-300 text-right">{s.sustainability}</td>
                    <td className="py-2 px-3"><span className={`text-xs px-1.5 py-0.5 rounded ${s.recommendation === "BUY" ? "bg-green-500/20 text-green-400" : s.recommendation === "SELL" ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>{s.recommendation}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}
