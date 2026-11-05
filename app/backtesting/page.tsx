"use client";

import React, { useState } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";
import type {
  BacktestResult,
  BucketStats,
  RegimeBucketStats,
  SignalValidation,
  ThresholdCalibration,
  ForwardHorizon,
  ScoreBucket,
} from "@/lib/backtesting";

interface BacktestMeta {
  requested: number;
  successful: number;
  failed_tickers: string[];
  nifty_available: boolean;
  generated_at: string;
}

const HORIZON_LABELS: Record<ForwardHorizon, string> = {
  5: "1W",
  20: "1M",
  60: "3M",
  120: "6M",
};

function returnColor(v: number | null): string {
  if (v == null) return "text-slate-500";
  if (v > 5) return "text-emerald-400";
  if (v > 0) return "text-emerald-300";
  if (v > -5) return "text-orange-400";
  return "text-red-400";
}

function fmtReturn(v: number | null): string {
  if (v == null) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function fmtPct(v: number | null): string {
  if (v == null) return "—";
  return `${v.toFixed(1)}%`;
}

function BucketTable({ stats, title }: { stats: BucketStats[]; title: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-300 mb-2">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-slate-500 border-b border-navy-700">
              <th className="text-left py-1 pr-3">Bucket</th>
              <th className="text-right py-1 px-2">N</th>
              {([5, 20, 60, 120] as ForwardHorizon[]).map(h => (
                <th key={h} className="text-right py-1 px-2" colSpan={2}>
                  {HORIZON_LABELS[h]}
                </th>
              ))}
            </tr>
            <tr className="text-slate-600 border-b border-navy-700/50">
              <th></th>
              <th></th>
              {([5, 20, 60, 120] as ForwardHorizon[]).map(h => (
                <React.Fragment key={h}>
                  <th className="text-right py-0.5 px-2 font-normal">Avg</th>
                  <th className="text-right py-0.5 px-2 font-normal">Win%</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.map(s => (
              <tr key={s.bucket} className="border-b border-navy-700/30 hover:bg-navy-700/30">
                <td className="py-1.5 pr-3 font-medium text-white">{s.bucket}</td>
                <td className="text-right py-1.5 px-2 text-slate-400">{s.count}</td>
                {([5, 20, 60, 120] as ForwardHorizon[]).map(h => (
                  <React.Fragment key={h}>
                    <td className={`text-right py-1.5 px-2 ${returnColor(s.avg_return[h])}`}>
                      {fmtReturn(s.avg_return[h])}
                    </td>
                    <td className={`text-right py-1.5 px-2 ${returnColor(s.win_rate[h] != null ? s.win_rate[h]! - 50 : null)}`}>
                      {fmtPct(s.win_rate[h])}
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SignalTable({ validations }: { validations: SignalValidation[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-300 mb-2">Signal Family Validation</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-slate-500 border-b border-navy-700">
              <th className="text-left py-1 pr-3">Signal</th>
              <th className="text-right py-1 px-2">Threshold</th>
              <th className="text-right py-1 px-2">N</th>
              {([5, 20, 60, 120] as ForwardHorizon[]).map(h => (
                <th key={h} className="text-right py-1 px-2">{HORIZON_LABELS[h]} Avg</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {validations.map((v, i) => (
              <tr key={i} className="border-b border-navy-700/30 hover:bg-navy-700/30">
                <td className="py-1.5 pr-3 font-medium text-white">{v.family}</td>
                <td className="text-right py-1.5 px-2 text-slate-400">
                  {v.direction === "above" ? "≥" : "≤"}{v.threshold}
                </td>
                <td className="text-right py-1.5 px-2 text-slate-400">{v.count}</td>
                {([5, 20, 60, 120] as ForwardHorizon[]).map(h => (
                  <td key={h} className={`text-right py-1.5 px-2 ${returnColor(v.avg_forward_return[h])}`}>
                    {fmtReturn(v.avg_forward_return[h])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CalibrationCard({ cal }: { cal: ThresholdCalibration }) {
  return (
    <div className="p-4 rounded-xl bg-navy-800/50 border border-navy-700">
      <h3 className="text-sm font-semibold text-slate-300 mb-3">Threshold Calibration</h3>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <span className="text-slate-500">Current Buy</span>
          <p className="text-white font-bold text-lg">{cal.current_buy_threshold}</p>
        </div>
        <div>
          <span className="text-slate-500">Suggested Buy</span>
          <p className={`font-bold text-lg ${cal.suggested_buy_threshold !== cal.current_buy_threshold ? "text-amber-400" : "text-white"}`}>
            {cal.suggested_buy_threshold}
          </p>
        </div>
        <div>
          <span className="text-slate-500">Current Sell</span>
          <p className="text-white font-bold text-lg">{cal.current_sell_threshold}</p>
        </div>
        <div>
          <span className="text-slate-500">Suggested Sell</span>
          <p className={`font-bold text-lg ${cal.suggested_sell_threshold !== cal.current_sell_threshold ? "text-amber-400" : "text-white"}`}>
            {cal.suggested_sell_threshold}
          </p>
        </div>
      </div>
      {cal.walk_forward_sharpe != null && (
        <p className="text-xs text-slate-400 mt-2">Walk-forward Sharpe: {cal.walk_forward_sharpe}</p>
      )}
      <p className="text-xs text-slate-500 mt-1">{cal.note}</p>
    </div>
  );
}

function ResultCard({ result }: { result: BacktestResult }) {
  const [expanded, setExpanded] = useState(false);
  const [showRegime, setShowRegime] = useState(false);

  return (
    <div className="rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left p-4 flex items-center gap-3"
      >
        <span className="font-bold text-lg text-navy-950 dark:text-white">{result.ticker}</span>
        <span className="text-xs text-slate-400">{result.total_signals} signals</span>
        <span className="text-xs text-slate-500 ml-auto">
          Bars {result.date_range.start_index}–{result.date_range.end_index}
        </span>
        <svg
          className={`w-4 h-4 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="border-t border-slate-200 dark:border-navy-700 p-4 space-y-6">
          {result.total_signals === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-slate-400 mb-2">Not enough historical data to run the backtest.</p>
              <p className="text-xs text-slate-500">The backtesting engine needs at least 320 daily bars (~1.3 years of trading history). This stock may be recently listed or have limited data on Yahoo Finance.</p>
            </div>
          ) : <>
          {/* Benchmark returns */}
          <div className="flex flex-wrap gap-4 text-xs">
            <span className="text-slate-500">Avg benchmark return:</span>
            {([5, 20, 60, 120] as ForwardHorizon[]).map(h => (
              <span key={h} className={returnColor(result.benchmark_returns[h])}>
                {HORIZON_LABELS[h]}: {fmtReturn(result.benchmark_returns[h])}
              </span>
            ))}
          </div>

          {/* Score bucket table */}
          <BucketTable stats={result.bucket_stats} title="Score Bucket Performance" />

          {/* Regime toggle */}
          {result.regime_stats.length > 0 && (
            <div>
              <button
                onClick={() => setShowRegime(!showRegime)}
                className="text-xs text-gold-400 hover:text-gold-300 mb-2"
              >
                {showRegime ? "Hide" : "Show"} regime breakdown ({result.regime_stats.length} regimes)
              </button>
              {showRegime && result.regime_stats.map(rs => (
                <div key={rs.regime} className="mb-4">
                  <BucketTable
                    stats={rs.stats.filter(s => s.count > 0)}
                    title={`Regime: ${rs.regime.replace(/_/g, " ")}`}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Signal validation */}
          <SignalTable validations={result.signal_validations} />

          {/* Threshold calibration */}
          <CalibrationCard cal={result.threshold_calibration} />

          {/* Limitations */}
          <div>
            <h3 className="text-sm font-semibold text-slate-300 mb-2">Limitations</h3>
            <ul className="space-y-0.5">
              {result.limitations.map((l, i) => (
                <li key={i} className="text-xs text-slate-500">• {l}</li>
              ))}
            </ul>
          </div>
          </>}
        </div>
      )}
    </div>
  );
}

export default function BacktestingPage() {
  const [tickerInput, setTickerInput] = useState("RELIANCE,TCS,INFY");
  const [results, setResults] = useState<BacktestResult[]>([]);
  const [meta, setMeta] = useState<BacktestMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runBacktest() {
    setLoading(true);
    setError(null);
    try {
      const tickers = tickerInput.split(",").map(t => t.trim()).filter(Boolean).join(",");
      if (!tickers) throw new Error("Enter at least one ticker");
      const res = await fetch(`/api/backtesting?tickers=${encodeURIComponent(tickers)}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Backtest failed (${res.status})`);
      }
      const data = await res.json();
      setResults(data.results);
      setMeta(data.meta);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Backtesting</h1>
      <p className="text-sm text-slate-400 mb-6">
        Historical validation of technical signal scores against forward returns.
        Tests only technical/market-data signals — fundamentals and sentiment are not historically reconstructed.
      </p>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex-1 min-w-[200px]">
          <TickerAutocomplete
            value={tickerInput}
            onChange={setTickerInput}
            placeholder="RELIANCE, TCS, INFY"
            multiple
            className="bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm w-full dark:text-slate-100"
          />
        </div>
        <button
          onClick={runBacktest}
          disabled={loading}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50 transition-colors"
        >
          {loading ? "Running…" : "Run Backtest"}
        </button>
      </div>

      {/* Meta */}
      {meta && (
        <div className="mb-6 p-4 rounded-xl bg-navy-800/50 border border-navy-700">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span className="text-slate-400">
              {meta.successful}/{meta.requested} backtested
            </span>
            <span className="text-slate-500">
              NIFTY benchmark: {meta.nifty_available ? "available" : "unavailable"}
            </span>
            {meta.failed_tickers.length > 0 && (
              <span className="text-red-400">
                Failed: {meta.failed_tickers.join(", ")}
              </span>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Running historical backtest… This may take a while.
        </div>
      )}

      {/* Results */}
      {!loading && results.length > 0 && (
        <div className="space-y-4">
          {results.map(r => (
            <ResultCard key={r.ticker} result={r} />
          ))}
        </div>
      )}

      {!loading && !error && results.length === 0 && meta === null && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">Enter tickers and click Run Backtest.</p>
          <p className="text-sm">
            The engine computes technical scores at historical points using only data available at that time,
            then measures forward returns across 1W, 1M, 3M, and 6M horizons.
          </p>
        </div>
      )}
    </main>
  );
}
