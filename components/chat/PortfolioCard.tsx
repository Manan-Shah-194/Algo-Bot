"use client";

interface PortfolioCardData {
  total_invested: number;
  total_current: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  realized_pnl: number;
  total_return: number;
  total_return_pct: number;
  xirr: number | null;
  positions_count: number;
}

interface PortfolioCardProps {
  data: PortfolioCardData;
}

function fmtINR(n: number) {
  const abs = Math.abs(n);
  if (abs >= 10000000) return `${(n / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${(n / 100000).toFixed(2)} L`;
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function pnlColor(n: number) {
  if (n > 0) return "text-emerald-600 dark:text-emerald-400";
  if (n < 0) return "text-red-600 dark:text-red-400";
  return "text-slate-600 dark:text-slate-400";
}

export default function PortfolioCard({ data }: PortfolioCardProps) {
  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50 dark:bg-navy-900/50">
      <h4 className="text-xs font-semibold uppercase text-slate-500 mb-3">Portfolio Summary</h4>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
        <MetricBox label="Invested" value={`₹${fmtINR(data.total_invested)}`} />
        <MetricBox label="Current" value={`₹${fmtINR(data.total_current)}`} />
        <MetricBox
          label="Unrealized P&L"
          value={`${data.unrealized_pnl >= 0 ? "+" : ""}₹${fmtINR(data.unrealized_pnl)}`}
          valueClass={pnlColor(data.unrealized_pnl)}
          sub={`${data.unrealized_pnl_pct >= 0 ? "+" : ""}${data.unrealized_pnl_pct.toFixed(1)}%`}
        />
        <MetricBox
          label="Total Return"
          value={`${data.total_return >= 0 ? "+" : ""}₹${fmtINR(data.total_return)}`}
          valueClass={pnlColor(data.total_return)}
          sub={`${data.total_return_pct >= 0 ? "+" : ""}${data.total_return_pct.toFixed(1)}%`}
        />
      </div>

      <div className="flex items-center gap-4 text-[11px] text-slate-500">
        <span>{data.positions_count} positions</span>
        {data.xirr != null && (
          <span className={pnlColor(data.xirr)}>
            XIRR: {(data.xirr * 100).toFixed(1)}%
          </span>
        )}
        {data.realized_pnl !== 0 && (
          <span className={pnlColor(data.realized_pnl)}>
            Realized: ₹{fmtINR(data.realized_pnl)}
          </span>
        )}
      </div>
    </div>
  );
}

function MetricBox({ label, value, valueClass, sub }: {
  label: string;
  value: string;
  valueClass?: string;
  sub?: string;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase text-slate-500 mb-0.5">{label}</div>
      <div className={`text-sm font-semibold ${valueClass ?? "text-navy-900 dark:text-white"}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}
