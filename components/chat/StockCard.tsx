"use client";

import Link from "next/link";

interface StockCardData {
  ticker: string;
  recommendation: string;
  recommendation_score: number;
  confidence: number;
  horizon: string;
  factors: {
    technical: { score: number; available: boolean };
    fundamental: { score: number; available: boolean };
    valuation: { score: number; available: boolean };
    sentiment: { score: number; available: boolean };
    risk: { score: number; available: boolean };
  };
  data_quality: number;
}

interface StockCardProps {
  data: StockCardData;
}

function callColor(call: string) {
  if (call === "Buy") return "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20";
  if (call === "Sell") return "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20";
  return "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20";
}

export default function StockCard({ data }: StockCardProps) {
  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
      <div className="flex items-center justify-between mb-3">
        <Link
          href={`/stock/${data.ticker}`}
          className="font-semibold text-navy-900 dark:text-white hover:text-navy-600 dark:hover:text-gold-400 transition-colors"
        >
          {data.ticker}
        </Link>
        <span className={`text-xs font-bold px-2 py-1 rounded-md ${callColor(data.recommendation)}`}>
          {data.recommendation}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center mb-3">
        <div>
          <div className="text-lg font-bold text-navy-900 dark:text-white">{data.recommendation_score}</div>
          <div className="text-[10px] text-slate-500 uppercase">Score</div>
        </div>
        <div>
          <div className="text-lg font-bold text-navy-900 dark:text-white">{data.confidence}%</div>
          <div className="text-[10px] text-slate-500 uppercase">Confidence</div>
        </div>
        <div>
          <div className="text-lg font-bold text-navy-900 dark:text-white">{data.data_quality}%</div>
          <div className="text-[10px] text-slate-500 uppercase">Data Quality</div>
        </div>
      </div>

      <div className="space-y-1.5">
        {Object.entries(data.factors).map(([name, val]) => (
          <div key={name} className="flex items-center gap-2">
            <span className="text-[10px] uppercase text-slate-500 w-20 shrink-0">{name}</span>
            <div className="flex-1 h-1.5 bg-slate-200 dark:bg-navy-700 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-navy-600 dark:bg-gold-500 transition-all"
                style={{ width: `${val.available ? val.score : 0}%` }}
              />
            </div>
            <span className="text-[10px] text-slate-600 dark:text-slate-400 w-7 text-right">
              {val.available ? val.score : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
