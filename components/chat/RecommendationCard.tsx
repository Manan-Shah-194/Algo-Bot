"use client";

import Link from "next/link";

interface RecommendationCardData {
  ticker: string;
  call: string;
  score: number;
  confidence: number;
  strengths: string[];
  weaknesses: string[];
}

interface RecommendationCardProps {
  data: RecommendationCardData;
}

function callColor(call: string) {
  if (call === "Buy") return "text-emerald-600 dark:text-emerald-400";
  if (call === "Sell") return "text-red-600 dark:text-red-400";
  return "text-amber-600 dark:text-amber-400";
}

export default function RecommendationCard({ data }: RecommendationCardProps) {
  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
      <div className="flex items-center justify-between mb-3">
        <Link
          href={`/stock/${data.ticker}`}
          className="font-semibold text-navy-900 dark:text-white hover:text-navy-600 dark:hover:text-gold-400 transition-colors"
        >
          {data.ticker}
        </Link>
        <div className="flex items-center gap-2">
          <span className={`text-sm font-bold ${callColor(data.call)}`}>{data.call}</span>
          <span className="text-xs text-slate-500 bg-slate-100 dark:bg-navy-700 px-1.5 py-0.5 rounded">
            {data.score}/100
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {data.strengths.length > 0 && (
          <div>
            <div className="text-[10px] uppercase font-medium text-emerald-600 dark:text-emerald-400 mb-1">Strengths</div>
            <ul className="space-y-0.5">
              {data.strengths.slice(0, 4).map((s, i) => (
                <li key={i} className="text-[11px] text-slate-600 dark:text-slate-400 flex gap-1">
                  <span className="text-emerald-500 shrink-0">+</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {data.weaknesses.length > 0 && (
          <div>
            <div className="text-[10px] uppercase font-medium text-red-600 dark:text-red-400 mb-1">Weaknesses</div>
            <ul className="space-y-0.5">
              {data.weaknesses.slice(0, 4).map((w, i) => (
                <li key={i} className="text-[11px] text-slate-600 dark:text-slate-400 flex gap-1">
                  <span className="text-red-500 shrink-0">-</span>
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-3 text-[10px] text-slate-500">
        <span>Confidence: {data.confidence}%</span>
      </div>
    </div>
  );
}
