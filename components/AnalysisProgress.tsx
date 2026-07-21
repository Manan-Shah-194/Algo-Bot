interface AnalysisProgressProps {
  done: number;
  total: number;
}

export default function AnalysisProgress({ done, total }: AnalysisProgressProps) {
  const pct = total ? (done / total) * 100 : 0;

  return (
    <div className="fixed bottom-6 right-6 bg-navy-900 text-white px-4 py-3 rounded-xl shadow-lg text-sm">
      Analysing {done}/{total} tickers…
      <div className="mt-1 h-1 bg-navy-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-gold-400 rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
