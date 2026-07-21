interface ScoreBarProps {
  label: string;
  value: number;
  highlight?: boolean;
}

export default function ScoreBar({ label, value, highlight }: ScoreBarProps) {
  const color =
    value >= 65 ? "bg-emerald-500" : value <= 35 ? "bg-red-500" : "bg-amber-400";

  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className={highlight ? "font-semibold text-navy-950 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}>
          {label}
        </span>
        <span className={highlight ? "font-bold text-navy-950 dark:text-slate-100" : "font-medium text-slate-700 dark:text-slate-300"}>
          {value}
        </span>
      </div>
      <div className="h-2 bg-slate-100 dark:bg-navy-700 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all duration-700`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}
