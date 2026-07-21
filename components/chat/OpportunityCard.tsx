"use client";

import Link from "next/link";

interface OpportunityEntry {
  ticker: string;
  opportunity_score: number;
  classification: string;
  recommendation: string;
  entry_bias: string | null;
  risk_reward: number | null;
  categories: string[];
  strengths: string[];
}

interface OpportunityCardProps {
  data: { opportunities: OpportunityEntry[] };
}

function biasColor(bias: string | null) {
  if (!bias) return "text-slate-500";
  if (bias === "STRONG_ENTRY" || bias === "FAVORABLE") return "text-emerald-600 dark:text-emerald-400";
  if (bias === "UNFAVORABLE" || bias === "AVOID_ENTRY") return "text-red-600 dark:text-red-400";
  return "text-amber-600 dark:text-amber-400";
}

export default function OpportunityCard({ data }: OpportunityCardProps) {
  if (!data.opportunities || data.opportunities.length === 0) {
    return (
      <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
        <p className="text-xs text-slate-500">No opportunities found matching criteria.</p>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
      <h4 className="text-xs font-semibold uppercase text-slate-500 mb-3">Opportunities</h4>

      <div className="space-y-3">
        {data.opportunities.slice(0, 5).map((opp) => (
          <div key={opp.ticker} className="flex items-start justify-between border-b border-slate-100 dark:border-navy-800 pb-2 last:border-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Link
                  href={`/stock/${opp.ticker}`}
                  className="font-medium text-sm text-navy-900 dark:text-white hover:text-navy-600 dark:hover:text-gold-400"
                >
                  {opp.ticker}
                </Link>
                <span className="text-[10px] text-slate-500 bg-slate-100 dark:bg-navy-700 px-1.5 py-0.5 rounded">
                  {opp.classification}
                </span>
              </div>
              {opp.categories.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {opp.categories.slice(0, 3).map(c => (
                    <span key={c} className="text-[9px] px-1.5 py-0.5 rounded bg-gold-300/20 dark:bg-gold-500/10 text-gold-600 dark:text-gold-400 font-medium">
                      {c.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="text-right shrink-0 ml-3">
              <div className="text-sm font-bold text-navy-900 dark:text-white">{opp.opportunity_score}</div>
              <div className={`text-[10px] font-medium ${biasColor(opp.entry_bias)}`}>
                {opp.entry_bias?.replace(/_/g, " ") ?? "—"}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
