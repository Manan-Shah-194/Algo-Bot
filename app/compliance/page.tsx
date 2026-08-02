"use client";

import { useState, useEffect, useCallback } from "react";

const TABS = [
  { id: "capital-gains", label: "Capital Gains" },
  { id: "itr-annexure", label: "ITR Annexure" },
  { id: "dividend-income", label: "Dividend Income" },
  { id: "tax-optimization", label: "Tax Optimization" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function currentFY(): number {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() + 1 : now.getFullYear();
}

export default function CompliancePage() {
  const [tab, setTab] = useState<TabId>("capital-gains");
  const [fy, setFy] = useState(currentFY());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    if (tab === "itr-annexure") return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/compliance?tab=${tab}&fy=${fy}`);
      if (!res.ok) throw new Error("Failed to fetch");
      setData(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, fy]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function downloadCSV() {
    window.open(`/api/compliance?tab=itr-annexure&fy=${fy}`, "_blank");
  }

  const fyOptions = Array.from({ length: 5 }, (_, i) => currentFY() - i);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">
            Tax Compliance
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Capital gains, ITR reports, dividend income & tax-loss harvesting
          </p>
        </div>
        <select
          value={fy}
          onChange={(e) => setFy(Number(e.target.value))}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-sm text-navy-950 dark:text-white"
        >
          {fyOptions.map((y) => (
            <option key={y} value={y}>
              FY {y - 1}-{String(y).slice(2)}
            </option>
          ))}
        </select>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 dark:bg-navy-800 p-1 rounded-xl mb-6 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.id
                ? "bg-white dark:bg-navy-700 text-navy-950 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-navy-800 dark:hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-xl text-sm">
          {error}
        </div>
      )}

      {!loading && !error && tab === "capital-gains" && data && (
        <CapitalGainsTab data={data} />
      )}
      {!loading && !error && tab === "itr-annexure" && (
        <ITRAnnexureTab fy={fy} onDownload={downloadCSV} />
      )}
      {!loading && !error && tab === "dividend-income" && data && (
        <DividendTab data={data} />
      )}
      {!loading && !error && tab === "tax-optimization" && data && (
        <TaxOptimizationTab data={data} />
      )}
    </div>
  );
}

function Card({ title, value, subtitle, color = "gold" }: { title: string; value: string; subtitle?: string; color?: string }) {
  const colors: Record<string, string> = {
    gold: "border-gold-500/20 bg-gold-500/5",
    green: "border-emerald-500/20 bg-emerald-500/5",
    red: "border-red-500/20 bg-red-500/5",
    blue: "border-blue-500/20 bg-blue-500/5",
  };
  return (
    <div className={`border rounded-xl p-4 ${colors[color] || colors.gold}`}>
      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">{title}</div>
      <div className="text-xl font-bold text-navy-950 dark:text-white">{value}</div>
      {subtitle && <div className="text-xs text-slate-400 mt-1">{subtitle}</div>}
    </div>
  );
}

function formatINR(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  return sign + "₹" + abs.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function CapitalGainsTab({ data }: { data: any }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card title="Total LTCG" value={formatINR(data.totalLTCG)} subtitle="Tax @ 12.5%" color={data.totalLTCG >= 0 ? "green" : "red"} />
        <Card title="Total STCG" value={formatINR(data.totalSTCG)} subtitle="Tax @ 20%" color={data.totalSTCG >= 0 ? "green" : "red"} />
        <Card title="Net Capital Gain" value={formatINR(data.netGain)} color={data.netGain >= 0 ? "green" : "red"} />
        <Card title="Total Transactions" value={String(data.ltcg.length + data.stcg.length)} color="blue" />
      </div>

      {data.ltcg.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-navy-950 dark:text-white mb-3">Long Term Capital Gains ({data.ltcg.length})</h3>
          <GainTable entries={data.ltcg} />
        </div>
      )}

      {data.stcg.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-navy-950 dark:text-white mb-3">Short Term Capital Gains ({data.stcg.length})</h3>
          <GainTable entries={data.stcg} />
        </div>
      )}

      {data.ltcg.length === 0 && data.stcg.length === 0 && (
        <div className="text-center py-16 text-slate-400 dark:text-slate-500">
          No capital gains found for this financial year
        </div>
      )}
    </div>
  );
}

function GainTable({ entries }: { entries: any[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-navy-700">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 dark:bg-navy-800">
          <tr>
            <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Ticker</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Buy Date</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Sell Date</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Qty</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Buy Price</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Sell Price</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Gain/Loss</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Days</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
          {entries.map((e: any, i: number) => (
            <tr key={i} className="hover:bg-slate-50 dark:hover:bg-navy-800/50">
              <td className="px-3 py-2 font-medium text-navy-950 dark:text-white">{e.ticker}</td>
              <td className="px-3 py-2 text-slate-500">{e.buyDate}</td>
              <td className="px-3 py-2 text-slate-500">{e.sellDate}</td>
              <td className="px-3 py-2 text-right">{e.quantity}</td>
              <td className="px-3 py-2 text-right">{formatINR(e.buyPrice)}</td>
              <td className="px-3 py-2 text-right">{formatINR(e.sellPrice)}</td>
              <td className={`px-3 py-2 text-right font-medium ${e.gain >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                {formatINR(e.gain)}
              </td>
              <td className="px-3 py-2 text-right text-slate-400">{e.holdingDays}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ITRAnnexureTab({ fy, onDownload }: { fy: number; onDownload: () => void }) {
  return (
    <div className="text-center py-20 space-y-6">
      <div className="w-16 h-16 mx-auto bg-gold-500/10 rounded-2xl flex items-center justify-center">
        <svg className="w-8 h-8 text-gold-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      </div>
      <div>
        <h3 className="text-lg font-semibold text-navy-950 dark:text-white">
          Schedule 112A — FY {fy - 1}-{String(fy).slice(2)}
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
          Download CSV formatted for ITR e-filing. Includes LTCG (with CII adjustment) and STCG sections with all sale transactions.
        </p>
      </div>
      <button
        onClick={onDownload}
        className="px-6 py-3 bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold rounded-xl transition-colors"
      >
        Download CSV
      </button>
    </div>
  );
}

function DividendTab({ data }: { data: any }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Card title="Total Dividend Income" value={formatINR(data.totalDividendIncome)} color="green" />
        <Card title="TDS Deducted" value={formatINR(data.tdsDeducted)} subtitle="10% if > ₹5,000" color="red" />
        <Card title="Net Dividend" value={formatINR(data.netDividend)} color="gold" />
      </div>

      {data.entries.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-navy-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-navy-800">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Ticker</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Shares</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Per Share</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Total</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Payouts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
              {data.entries.map((e: any) => (
                <tr key={e.ticker} className="hover:bg-slate-50 dark:hover:bg-navy-800/50">
                  <td className="px-3 py-2 font-medium text-navy-950 dark:text-white">{e.ticker}</td>
                  <td className="px-3 py-2 text-right">{e.totalShares}</td>
                  <td className="px-3 py-2 text-right">{formatINR(e.dividendPerShare)}</td>
                  <td className="px-3 py-2 text-right font-medium text-emerald-600">{formatINR(e.totalDividend)}</td>
                  <td className="px-3 py-2 text-right text-slate-400">{e.transactions.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-16 text-slate-400 dark:text-slate-500">
          No dividend income found for this financial year
        </div>
      )}
    </div>
  );
}

function TaxOptimizationTab({ data }: { data: any }) {
  const { opportunities, totalUnrealizedLoss, estimatedTaxSavings, summary } = data;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card title="Total Unrealized Loss" value={formatINR(totalUnrealizedLoss)} color="red" />
        <Card title="Est. Tax Savings" value={formatINR(estimatedTaxSavings)} subtitle="If harvested at STCG rate" color="green" />
        <Card title="Opportunities" value={String(opportunities.length)} color="blue" />
        <Card title="Severe (>20% loss)" value={String(summary.severe)} color="red" />
      </div>

      {opportunities.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-navy-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-navy-800">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Ticker</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Qty</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Avg Cost</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">CMP</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Loss</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Loss %</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Tax Savings</th>
                <th className="px-3 py-2 text-center text-xs font-medium text-slate-500">Wash Sale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
              {opportunities.map((o: any) => (
                <tr key={o.ticker} className="hover:bg-slate-50 dark:hover:bg-navy-800/50">
                  <td className="px-3 py-2 font-medium text-navy-950 dark:text-white">
                    {o.ticker}
                    <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                      o.category === "severe"
                        ? "bg-red-100 dark:bg-red-900/30 text-red-600"
                        : o.category === "moderate"
                        ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}>
                      {o.category}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">{o.quantity}</td>
                  <td className="px-3 py-2 text-right">{formatINR(o.avgCost)}</td>
                  <td className="px-3 py-2 text-right">{formatINR(o.currentPrice)}</td>
                  <td className="px-3 py-2 text-right text-red-500 font-medium">{formatINR(o.unrealizedLoss)}</td>
                  <td className="px-3 py-2 text-right text-red-500">{o.lossPct}%</td>
                  <td className="px-3 py-2 text-right text-emerald-600 font-medium">{formatINR(o.estimatedTaxSavings)}</td>
                  <td className="px-3 py-2 text-center">
                    {o.washSaleRisk ? (
                      <span className="text-amber-500" title={o.washSaleDetail}>⚠</span>
                    ) : (
                      <span className="text-emerald-500">✓</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-16 text-slate-400 dark:text-slate-500">
          No tax-loss harvesting opportunities found — all positions are in profit
        </div>
      )}
    </div>
  );
}
