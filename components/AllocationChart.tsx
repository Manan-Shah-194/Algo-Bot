interface Slice {
  label: string;
  value: number;
  color: string;
}

const COLORS = [
  "#1E447F", "#2A5599", "#163566", "#A9851F", "#C9A227",
  "#D9B84A", "#102A52", "#0B1E3D", "#E7CE7E", "#06122A",
];

interface AllocationChartProps {
  holdings: { ticker: string; value: number }[];
}

export default function AllocationChart({ holdings }: AllocationChartProps) {
  if (!holdings.length) return null;

  const total = holdings.reduce((s, h) => s + h.value, 0);
  if (total <= 0) return null;

  const slices: Slice[] = holdings
    .map((h, i) => ({
      label: h.ticker,
      value: h.value,
      color: COLORS[i % COLORS.length],
    }))
    .sort((a, b) => b.value - a.value);

  const size = 160;
  const cx = size / 2;
  const cy = size / 2;
  const r = 60;
  const ir = 38;

  let cumAngle = -Math.PI / 2;
  const paths = slices.map((slice) => {
    const angle = (slice.value / total) * Math.PI * 2;
    const startAngle = cumAngle;
    const endAngle = cumAngle + angle;
    cumAngle = endAngle;

    const large = angle > Math.PI ? 1 : 0;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const ix1 = cx + ir * Math.cos(endAngle);
    const iy1 = cy + ir * Math.sin(endAngle);
    const ix2 = cx + ir * Math.cos(startAngle);
    const iy2 = cy + ir * Math.sin(startAngle);

    const d = [
      `M ${x1} ${y1}`,
      `A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`,
      `L ${ix1} ${iy1}`,
      `A ${ir} ${ir} 0 ${large} 0 ${ix2} ${iy2}`,
      "Z",
    ].join(" ");

    return { ...slice, d };
  });

  return (
    <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
      <div className="text-xs font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">
        Allocation
      </div>
      <div className="flex items-center gap-4">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {paths.map((p, i) => (
            <path key={i} d={p.d} fill={p.color} />
          ))}
        </svg>
        <div className="flex flex-col gap-1 text-xs">
          {slices.slice(0, 8).map((s, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
              <span className="text-slate-600 dark:text-slate-300">{s.label}</span>
              <span className="text-slate-400 ml-auto">{((s.value / total) * 100).toFixed(1)}%</span>
            </div>
          ))}
          {slices.length > 8 && (
            <div className="text-slate-400">+{slices.length - 8} more</div>
          )}
        </div>
      </div>
    </div>
  );
}
