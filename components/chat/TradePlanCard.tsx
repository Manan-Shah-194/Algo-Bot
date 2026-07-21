"use client";

import Link from "next/link";

interface TradePlanCardData {
  ticker: string;
  entry_zone: { low: number; high: number; reason: string };
  stop_loss: { price: number; reason: string; distance_pct: number };
  targets: { price: number; label: string; reward_pct: number }[];
  risk_reward_ratio: number;
  holding_horizon: string;
  confidence: number;
}

interface TradePlanCardProps {
  data: TradePlanCardData;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export default function TradePlanCard({ data }: TradePlanCardProps) {
  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Link
            href={`/stock/${data.ticker}`}
            className="font-semibold text-navy-900 dark:text-white hover:text-navy-600 dark:hover:text-gold-400 transition-colors"
          >
            {data.ticker}
          </Link>
          <span className="text-[10px] uppercase font-medium text-slate-500 bg-slate-100 dark:bg-navy-700 px-1.5 py-0.5 rounded">
            Trade Plan
          </span>
        </div>
        <div className="text-right">
          <div className="text-xs font-bold text-navy-900 dark:text-white">R:R {data.risk_reward_ratio.toFixed(1)}</div>
          <div className="text-[10px] text-slate-500">{data.holding_horizon.replace(/_/g, " ")}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="bg-white dark:bg-navy-800 rounded-lg p-2.5 border border-slate-100 dark:border-navy-700">
          <div className="text-[10px] uppercase text-slate-500 mb-1">Entry Zone</div>
          <div className="text-sm font-semibold text-navy-900 dark:text-white">
            {fmt(data.entry_zone.low)} – {fmt(data.entry_zone.high)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{data.entry_zone.reason}</div>
        </div>
        <div className="bg-white dark:bg-navy-800 rounded-lg p-2.5 border border-red-100 dark:border-red-900/30">
          <div className="text-[10px] uppercase text-red-500 mb-1">Stop Loss</div>
          <div className="text-sm font-semibold text-red-600 dark:text-red-400">
            {fmt(data.stop_loss.price)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {data.stop_loss.distance_pct.toFixed(1)}% below • {data.stop_loss.reason}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        {data.targets.map((t, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold flex items-center justify-center">
                {i + 1}
              </span>
              <span className="text-xs text-slate-700 dark:text-slate-300">{t.label}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-navy-900 dark:text-white">{fmt(t.price)}</span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400">+{t.reward_pct.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500">
        <span>Confidence: {data.confidence}%</span>
      </div>
    </div>
  );
}
