"use client";

import { useState, useEffect } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface ReportType { type: string; label: string; description: string; requires_ticker: boolean; }
interface ReportSection { title: string; type: "text" | "table" | "metrics" | "list"; content: string; table_headers?: string[]; table_rows?: string[][]; metrics?: { label: string; value: string; }[]; items?: string[]; }
interface GeneratedReport { title: string; type: string; ticker?: string; generated_at: string; sections: ReportSection[]; }

export default function ReportsPage() {
  const [types, setTypes] = useState<ReportType[]>([]);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [ticker, setTicker] = useState("");
  const [report, setReport] = useState<GeneratedReport | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/reports").then(r => r.json()).then(d => setTypes(d.report_types ?? []));
  }, []);

  async function generate() {
    if (!selectedType) return;
    const rt = types.find(t => t.type === selectedType);
    if (rt?.requires_ticker && !ticker.trim()) { setError("Ticker is required for this report type."); return; }

    setGenerating(true);
    setError("");
    setReport(null);
    const params = new URLSearchParams({ type: selectedType });
    if (ticker.trim()) params.set("ticker", ticker.trim().toUpperCase());

    try {
      const res = await fetch(`/api/reports?${params}`);
      const data = await res.json();
      if (data.error) { setError(data.error); }
      else { setReport(data); }
    } catch { setError("Failed to generate report."); }
    setGenerating(false);
  }

  function renderSection(section: ReportSection, i: number) {
    return (
      <div key={i} className="mb-6">
        <h3 className="text-lg font-semibold text-navy-950 dark:text-white mb-3">{section.title}</h3>

        {section.type === "text" && (
          <pre className="whitespace-pre-wrap text-sm text-slate-300 font-sans leading-relaxed">{section.content}</pre>
        )}

        {section.type === "metrics" && section.metrics && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {section.metrics.map((m, j) => (
              <div key={j} className="bg-navy-900 rounded-xl p-3 text-center">
                <div className="text-lg font-bold text-gold-500">{m.value}</div>
                <div className="text-[10px] text-slate-400 mt-1">{m.label}</div>
              </div>
            ))}
          </div>
        )}

        {section.type === "table" && section.table_headers && section.table_rows && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-700">
                  {section.table_headers.map((h, j) => (
                    <th key={j} className="text-left py-2 px-3 text-xs text-slate-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.table_rows.map((row, j) => (
                  <tr key={j} className="border-b border-navy-700/50">
                    {row.map((cell, k) => (
                      <td key={k} className="py-2 px-3 text-slate-300">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section.type === "list" && section.items && (
          <ul className="space-y-1">
            {section.items.map((item, j) => (
              <li key={j} className="text-sm text-slate-300 flex items-start gap-2">
                <span className="text-gold-500 mt-1">-</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Report Generator</h1>
        <p className="text-sm text-slate-400">Generate comprehensive reports by orchestrating all intelligence engines.</p>
      </div>

      {/* Report Type Selection */}
      {!report && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
            {types.map(rt => (
              <button key={rt.type} onClick={() => { setSelectedType(rt.type); setError(""); }}
                className={`text-left p-4 rounded-xl border transition-all ${
                  selectedType === rt.type
                    ? "bg-gold-500/10 border-gold-500/30"
                    : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700 hover:border-gold-500/20"
                }`}>
                <div className="font-medium text-sm text-navy-950 dark:text-white">{rt.label}</div>
                <div className="text-xs text-slate-400 mt-1">{rt.description}</div>
                {rt.requires_ticker && <div className="text-[10px] text-gold-500 mt-1">Requires ticker</div>}
              </button>
            ))}
          </div>

          {selectedType && (
            <div className="flex flex-wrap gap-3 mb-6">
              {types.find(t => t.type === selectedType)?.requires_ticker && (
                <div className="w-48">
                  <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. RELIANCE)"
                    className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm w-full" />
                </div>
              )}
              <button onClick={generate} disabled={generating}
                className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-6 py-2.5 rounded-xl text-sm transition-colors">
                {generating ? "Generating…" : "Generate Report"}
              </button>
            </div>
          )}

          {error && <div className="text-red-400 text-sm mb-4">{error}</div>}

          {generating && (
            <div className="text-center py-16">
              <div className="text-slate-400 text-sm animate-pulse">Generating report… This may take a moment.</div>
            </div>
          )}
        </>
      )}

      {/* Generated Report */}
      {report && (
        <div>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-navy-950 dark:text-white">{report.title}</h2>
              <div className="flex items-center gap-2 mt-1">
                {report.ticker && <span className="text-xs px-2 py-0.5 rounded-full bg-gold-500/10 text-gold-500">{report.ticker}</span>}
                <span className="text-xs text-slate-500">Generated {new Date(report.generated_at).toLocaleString("en-IN")}</span>
              </div>
            </div>
            <button onClick={() => setReport(null)} className="text-sm px-4 py-2 rounded-xl bg-navy-700 text-slate-300 hover:bg-navy-600 transition-colors">
              New Report
            </button>
          </div>

          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
            {report.sections.map((s, i) => renderSection(s, i))}
          </div>
        </div>
      )}
    </main>
  );
}
