"use client";

import Link from "next/link";

interface ComparisonEntry {
  ticker: string;
  recommendation: string;
  recommendation_score: number;
  opportunity_score: number;
  entry_score: number | null;
  risk_reward: number | null;
  relative_strength: number;
}

interface ComparisonCardProps {
  data: { stocks: ComparisonEntry[]; summary: string };
}

function callBadge(call: string) {
  if (call === "Buy") return "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400";
  if (call === "Sell") return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400";
  return "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400";
}

export default function ComparisonCard({ data }: ComparisonCardProps) {
  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
      <h4 className="text-xs font-semibold uppercase text-slate-500 mb-3">Comparison</h4>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-slate-500 border-b border-slate-200 dark:border-navy-700">
              <th className="text-left py-1.5 font-medium">Stock</th>
              <th className="text-center py-1.5 font-medium">Call</th>
              <th className="text-right py-1.5 font-medium">Score</th>
              <th className="text-right py-1.5 font-medium">Opp</th>
              <th className="text-right py-1.5 font-medium">R:R</th>
              <th className="text-right py-1.5 font-medium">RS</th>
            </tr>
          </thead>
          <tbody>
            {data.stocks.map((s) => (
              <tr key={s.ticker} className="border-b border-slate-100 dark:border-navy-800 last:border-0">
                <td className="py-2">
                  <Link
                    href={`/stock/${s.ticker}`}
                    className="font-medium text-navy-900 dark:text-white hover:text-navy-600 dark:hover:text-gold-400"
                  >
                    {s.ticker}
                  </Link>
                </td>
                <td className="text-center py-2">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${callBadge(s.recommendation)}`}>
                    {s.recommendation}
                  </span>
                </td>
                <td className="text-right py-2 font-medium text-slate-700 dark:text-slate-300">{s.recommendation_score}</td>
                <td className="text-right py-2 text-slate-600 dark:text-slate-400">{s.opportunity_score}</td>
                <td className="text-right py-2 text-slate-600 dark:text-slate-400">
                  {s.risk_reward != null ? `${s.risk_reward.toFixed(1)}` : "—"}
                </td>
                <td className="text-right py-2 text-slate-600 dark:text-slate-400">{s.relative_strength}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.summary && (
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 italic">{data.summary}</p>
      )}
    </div>
  );
}
