"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { formatINR, signPrefix } from "@/lib/format";

interface Position {
  ticker: string;
  exchange: string;
  quantity: number;
  avg_cost: number;
  invested: number;
  realized_pnl: number;
  dividend_income: number;
  total_fees: number;
}

interface Snapshot {
  date: string;
  invested: number;
  current: number;
  pnl: number;
  nifty: number | null;
}

interface Quote {
  ltp: number;
  name: string;
  change_pct: number;
}

interface AnalyticsData {
  positions: Position[];
  snapshots: Snapshot[];
  quotes: Record<string, Quote>;
  totalInvested: number;
  totalCurrent: number;
  unrealizedPnl: number;
  realizedPnl: number;
  dividendIncome: number;
  totalReturn: number;
  totalReturnPct: number;
  xirr: number | null;
  maxDrawdown: number;
  volatility: number | null;
  sharpe: number | null;
  portfolioBeta: number | null;
  largestPosition: { ticker: string; pct: number } | null;
  top3Concentration: number;
  sectorAllocation: { sector: string; pct: number }[];
  niftyReturn: number | null;
}

function safe(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "—";
  return n.toFixed(2);
}

export default function PortfolioAnalyticsView({ onGoToHoldings }: { onGoToHoldings?: () => void }) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const posRes = await fetch("/api/analytics");
      if (!posRes.ok) throw new Error("Failed to load analytics");
      const analytics: AnalyticsData = await posRes.json();
      setData(analytics);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div>
        <h2 className="text-xl font-bold text-navy-950 dark:text-slate-100 mb-6">Performance &amp; Risk Analytics</h2>
        <div className="animate-pulse space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white dark:bg-navy-900 rounded-xl p-5 border border-slate-200 dark:border-navy-700 shadow-card">
              <div className="h-5 w-32 bg-slate-200 dark:bg-navy-700 rounded mb-3" />
              <div className="h-4 w-64 bg-slate-100 dark:bg-navy-800 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div>
        <h2 className="text-xl font-bold text-navy-950 dark:text-slate-100 mb-6">Performance &amp; Risk Analytics</h2>
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4 text-red-700 dark:text-red-400">
          {error || "No data available"}
        </div>
      </div>
    );
  }

  if (data.positions.length === 0) {
    return (
      <div>
        <h2 className="text-xl font-bold text-navy-950 dark:text-slate-100 mb-6">Performance &amp; Risk Analytics</h2>
        <div className="text-center py-16">
          <p className="text-lg text-slate-400 dark:text-slate-500 mb-2">No holdings yet.</p>
          <p className="text-sm text-slate-400 dark:text-slate-500">Add stocks to your portfolio to see analytics here.</p>
          {onGoToHoldings ? (
            <button onClick={onGoToHoldings} className="inline-block mt-4 px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium">
              Go to Holdings
            </button>
          ) : (
            <Link href="/portfolio-tracking" className="inline-block mt-4 px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium">
              Go to Holdings
            </Link>
          )}
        </div>
      </div>
    );
  }

  const METRIC_TOOLTIPS: Record<string, string> = {
    "Unrealized P&L": "Profit or loss on holdings you still own",
    "Realized P&L": "Profit or loss from stocks you have sold",
    "XIRR": "Annualized return accounting for timing of each buy/sell",
    "Max Drawdown": "Largest peak-to-trough decline in portfolio value",
    "Volatility (Ann.)": "How much your portfolio value fluctuates per year",
    "Sharpe Ratio": "Return per unit of risk — above 1 is good, above 2 is great",
    "Portfolio Beta": "Sensitivity to NIFTY — 1.0 moves with market, >1 is more volatile",
    "NIFTY Return": "Benchmark return over the same period for comparison",
  };

  const metrics: [string, string, string?][] = [
    ["Total Invested", formatINR(data.totalInvested)],
    ["Current Value", formatINR(data.totalCurrent)],
    ["Unrealized P&L", `${signPrefix(data.unrealizedPnl)}${formatINR(Math.abs(data.unrealizedPnl))}`, data.unrealizedPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"],
    ["Realized P&L", `${signPrefix(data.realizedPnl)}${formatINR(Math.abs(data.realizedPnl))}`, data.realizedPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"],
    ["Dividend Income", formatINR(data.dividendIncome), "text-emerald-600 dark:text-emerald-400"],
    ["Total Return", `${signPrefix(data.totalReturnPct)}${safe(data.totalReturnPct)}%`, data.totalReturnPct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"],
    ["XIRR", data.xirr != null ? `${(data.xirr * 100).toFixed(2)}%` : "—"],
    ["Max Drawdown", data.maxDrawdown > 0 ? `-${(data.maxDrawdown * 100).toFixed(2)}%` : "—", "text-red-600 dark:text-red-400"],
    ["Volatility (Ann.)", data.volatility != null ? `${(data.volatility * 100).toFixed(1)}%` : "—"],
    ["Sharpe Ratio", data.sharpe != null ? safe(data.sharpe) : "—"],
    ["Portfolio Beta", data.portfolioBeta != null ? safe(data.portfolioBeta) : "—"],
    ["NIFTY Return", data.niftyReturn != null ? `${signPrefix(data.niftyReturn)}${safe(data.niftyReturn)}%` : "—"],
  ];

  return (
    <div>
      <h2 className="text-xl font-bold text-navy-950 dark:text-slate-100 mb-6">Performance &amp; Risk Analytics</h2>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-8">
        {metrics.map(([label, value, color]) => (
          <div key={label} className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4" title={METRIC_TOOLTIPS[label] || ""}>
            <div className="text-xs text-slate-400 dark:text-slate-500 mb-1">
              {label}
              {METRIC_TOOLTIPS[label] && <span className="ml-1 text-slate-300 dark:text-slate-600 cursor-help">ⓘ</span>}
            </div>
            <div className={`text-lg font-bold ${color || "text-navy-950 dark:text-slate-100"}`}>{value}</div>
          </div>
        ))}
      </div>

      {data.largestPosition && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Concentration</h3>
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-400 dark:text-slate-500 mb-1">Largest Position</div>
                <div className="font-semibold text-navy-950 dark:text-slate-100">
                  {data.largestPosition.ticker} ({data.largestPosition.pct.toFixed(1)}%)
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400 dark:text-slate-500 mb-1">Top-3 Concentration</div>
                <div className="font-semibold text-navy-950 dark:text-slate-100">{data.top3Concentration.toFixed(1)}%</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {data.sectorAllocation.length > 0 && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Sector Allocation</h3>
          <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
            <div className="space-y-2">
              {data.sectorAllocation.map(({ sector, pct }) => (
                <div key={sector} className="flex items-center gap-3">
                  <div className="w-28 text-sm text-slate-600 dark:text-slate-300 truncate">{sector}</div>
                  <div className="flex-1 bg-slate-100 dark:bg-navy-800 rounded-full h-3 overflow-hidden">
                    <div className="bg-navy-600 dark:bg-gold-500 h-3 rounded-full transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                  <div className="w-12 text-right text-sm font-medium text-navy-950 dark:text-slate-100">{pct.toFixed(1)}%</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {data.positions.length > 0 && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Position Details</h3>
          <div className="overflow-x-auto bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Ticker</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden sm:table-cell">Qty</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden sm:table-cell">Avg Cost</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Invested</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium">Realized P&L</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden md:table-cell">Dividends</th>
                  <th className="text-right px-4 py-2.5 text-xs text-slate-400 dark:text-slate-500 font-medium hidden md:table-cell">Fees</th>
                </tr>
              </thead>
              <tbody>
                {data.positions.map((p) => (
                  <tr key={p.ticker} className="border-b border-slate-100 dark:border-navy-800 last:border-0">
                    <td className="px-4 py-2.5">
                      <Link href={`/stock/${encodeURIComponent(p.ticker)}`} className="font-medium text-navy-950 dark:text-slate-100 hover:text-navy-600 dark:hover:text-gold-400">
                        {p.ticker}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300 hidden sm:table-cell">{p.quantity}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300 hidden sm:table-cell">{formatINR(p.avg_cost, 2)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">{formatINR(p.invested)}</td>
                    <td className={`px-4 py-2.5 text-right font-medium ${p.realized_pnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                      {signPrefix(p.realized_pnl)}{formatINR(Math.abs(p.realized_pnl))}
                    </td>
                    <td className="px-4 py-2.5 text-right text-emerald-600 dark:text-emerald-400 hidden md:table-cell">{formatINR(p.dividend_income)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-400 hidden md:table-cell">{formatINR(p.total_fees)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
