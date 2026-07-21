import { formatINR, signPrefix } from "@/lib/format";

interface PortfolioSummaryProps {
  invested: number;
  current: number;
  pnl: number;
  pnlPct: number;
  recsLoading: boolean;
  recsProgress: { done: number; total: number };
  buyCount: number;
  holdCount: number;
  sellCount: number;
  hasRecs: boolean;
}

export default function PortfolioSummary({
  invested,
  current,
  pnl,
  pnlPct,
  recsLoading,
  recsProgress,
  buyCount,
  holdCount,
  sellCount,
  hasRecs,
}: PortfolioSummaryProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
      <SummaryCard label="Invested">
        <div className="text-xl font-bold text-navy-950 dark:text-slate-100 mt-1">{formatINR(invested)}</div>
      </SummaryCard>

      <SummaryCard label="Current Value">
        <div className="text-xl font-bold text-navy-950 dark:text-slate-100 mt-1">{formatINR(current)}</div>
      </SummaryCard>

      <SummaryCard label="Total P&L">
        <div className={`text-xl font-bold mt-1 ${pnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
          {signPrefix(pnl)}{formatINR(Math.abs(pnl))}
          <span className="text-sm font-medium ml-1">
            ({signPrefix(pnlPct)}{pnlPct.toFixed(2)}%)
          </span>
        </div>
      </SummaryCard>

      <SummaryCard label="Signals">
        <div className="flex gap-3 mt-2 text-sm font-semibold">
          {recsLoading ? (
            <span className="text-slate-400">
              Analysing {recsProgress.done}/{recsProgress.total}…
            </span>
          ) : hasRecs ? (
            <>
              <span className="text-emerald-600 dark:text-emerald-400">{buyCount} Buy</span>
              <span className="text-amber-600 dark:text-amber-400">{holdCount} Hold</span>
              <span className="text-red-600 dark:text-red-400">{sellCount} Sell</span>
            </>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </div>
      </SummaryCard>
    </div>
  );
}

function SummaryCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-navy-900 rounded-xl p-4 border border-slate-200 dark:border-navy-700 shadow-card">
      <div className="text-xs font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide">{label}</div>
      {children}
    </div>
  );
}
