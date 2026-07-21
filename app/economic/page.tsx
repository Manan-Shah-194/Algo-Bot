"use client";

import { useState, useEffect } from "react";

interface EconomicIndicatorData {
  name: string;
  value: number;
  previous_value: number | null;
  change: number | null;
  change_pct: number | null;
  unit: string;
  trend: "rising" | "falling" | "stable";
  last_updated: string;
  source: string;
}

interface MacroTrend {
  indicator: string;
  direction: "bullish" | "bearish" | "neutral";
  impact: string;
  affected_sectors: string[];
}

interface SectorImpact {
  sector: string;
  impact: "positive" | "negative" | "neutral";
  reasoning: string;
  macro_drivers: string[];
}

interface EconomicCalendarEvent {
  date: string;
  event: string;
  country: string;
  impact: "high" | "medium" | "low";
}

interface MacroSummary {
  overall_outlook: "bullish" | "bearish" | "mixed" | "neutral";
  confidence: number;
  key_themes: string[];
  risks: string[];
  opportunities: string[];
}

interface PortfolioMacroExposure {
  rate_sensitive_pct: number;
  commodity_sensitive_pct: number;
  export_sensitive_pct: number;
  defensive_pct: number;
  cyclical_pct: number;
  risk_factors: string[];
}

interface EconomicDashboard {
  indicators: EconomicIndicatorData[];
  trends: MacroTrend[];
  sector_impacts: SectorImpact[];
  calendar: EconomicCalendarEvent[];
  summary: MacroSummary;
  portfolio_exposure: PortfolioMacroExposure | null;
  generated_at: string;
}

const OUTLOOK_COLORS: Record<string, string> = {
  bullish: "text-emerald-400",
  bearish: "text-red-400",
  mixed: "text-amber-400",
  neutral: "text-slate-400",
};

const OUTLOOK_BG: Record<string, string> = {
  bullish: "bg-emerald-500/10 border-emerald-500/30",
  bearish: "bg-red-500/10 border-red-500/30",
  mixed: "bg-amber-500/10 border-amber-500/30",
  neutral: "bg-slate-500/10 border-slate-500/30",
};

const TREND_ARROWS: Record<string, string> = {
  rising: "↑",
  falling: "↓",
  stable: "→",
};

const IMPACT_COLORS: Record<string, string> = {
  high: "text-red-400",
  medium: "text-amber-400",
  low: "text-slate-400",
};

export default function EconomicPage() {
  const [data, setData] = useState<EconomicDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/economic");
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error || `Failed (${res.status})`);
        }
        setData(await res.json());
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Economic Intelligence</h1>
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-8 h-8 border-2 border-gold-400 border-t-transparent rounded-full mx-auto mb-4" />
          Loading economic data…
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-6">Economic Intelligence</h1>
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error || "No data available"}
        </div>
      </main>
    );
  }

  const marketIndicators = data.indicators.filter(i => !["RBI Repo Rate", "India CPI Inflation", "India GDP Growth"].includes(i.name));
  const macroIndicators = data.indicators.filter(i => ["RBI Repo Rate", "India CPI Inflation", "India GDP Growth"].includes(i.name));

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">Economic Intelligence</h1>
      <p className="text-sm text-slate-400 mb-6">Macro analysis and its impact on your portfolio sectors.</p>

      {/* Overall Outlook */}
      <div className={`mb-6 p-4 rounded-xl border ${OUTLOOK_BG[data.summary.overall_outlook]}`}>
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <span className={`text-lg font-bold ${OUTLOOK_COLORS[data.summary.overall_outlook]}`}>
            {data.summary.overall_outlook.toUpperCase()} OUTLOOK
          </span>
          <span className="text-xs text-slate-400">({data.summary.confidence}% confidence)</span>
        </div>
        <div className="flex flex-wrap gap-2 mb-2">
          {data.summary.key_themes.map((t, i) => (
            <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-navy-700 text-slate-300">{t}</span>
          ))}
        </div>
        {data.summary.risks.length > 0 && (
          <div className="text-xs text-slate-400 mt-1">
            <span className="text-red-400 font-medium">Risks: </span>
            {data.summary.risks.join(" · ")}
          </div>
        )}
        {data.summary.opportunities.length > 0 && (
          <div className="text-xs text-slate-400 mt-1">
            <span className="text-emerald-400 font-medium">Opportunities: </span>
            {data.summary.opportunities.join(" · ")}
          </div>
        )}
      </div>

      {/* Market Indicators */}
      <div className="mb-6">
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Market Indicators</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {marketIndicators.map(ind => (
            <div key={ind.name} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="text-xs text-slate-400 mb-1">{ind.name}</div>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-bold text-navy-950 dark:text-white">
                  {ind.value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-slate-500">{ind.unit}</span>
              </div>
              {ind.change_pct != null && (
                <div className={`text-xs font-medium mt-1 ${ind.change_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {TREND_ARROWS[ind.trend]} {ind.change_pct >= 0 ? "+" : ""}{ind.change_pct.toFixed(2)}%
                </div>
              )}
              <div className="text-[10px] text-slate-500 mt-1">{ind.source}</div>
            </div>
          ))}
        </div>
      </div>

      {/* India Macro */}
      {macroIndicators.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">India Macro</h2>
          <div className="grid grid-cols-3 gap-3">
            {macroIndicators.map(ind => (
              <div key={ind.name} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="text-xs text-slate-400 mb-1">{ind.name}</div>
                <div className="text-lg font-bold text-navy-950 dark:text-white">
                  {ind.value}{ind.unit.includes("%") ? "" : ind.unit}
                </div>
                <div className={`text-xs mt-1 ${ind.trend === "rising" ? "text-amber-400" : ind.trend === "falling" ? "text-emerald-400" : "text-slate-400"}`}>
                  {TREND_ARROWS[ind.trend]} {ind.trend}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Macro Trends */}
      {data.trends.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Macro Trends</h2>
          <div className="space-y-2">
            {data.trends.map((t, i) => (
              <div key={i} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-navy-950 dark:text-white">{t.indicator}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                    t.direction === "bullish" ? "bg-emerald-500/20 text-emerald-400"
                    : t.direction === "bearish" ? "bg-red-500/20 text-red-400"
                    : "bg-slate-500/20 text-slate-400"
                  }`}>{t.direction}</span>
                </div>
                <p className="text-xs text-slate-400">{t.impact}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {t.affected_sectors.map(s => (
                    <span key={s} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{s}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sector Impact */}
      {data.sector_impacts.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Sector Impact</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.sector_impacts.map(s => (
              <div key={s.sector} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-navy-950 dark:text-white">{s.sector}</span>
                  <span className={`text-xs font-bold ${
                    s.impact === "positive" ? "text-emerald-400" : s.impact === "negative" ? "text-red-400" : "text-slate-400"
                  }`}>{s.impact.toUpperCase()}</span>
                </div>
                <p className="text-xs text-slate-400">{s.reasoning}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Portfolio Macro Exposure */}
      {data.portfolio_exposure && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Your Portfolio Exposure</h2>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-3">
              <ExposureBar label="Rate Sensitive" pct={data.portfolio_exposure.rate_sensitive_pct} />
              <ExposureBar label="Commodity" pct={data.portfolio_exposure.commodity_sensitive_pct} />
              <ExposureBar label="Export" pct={data.portfolio_exposure.export_sensitive_pct} />
              <ExposureBar label="Defensive" pct={data.portfolio_exposure.defensive_pct} />
              <ExposureBar label="Cyclical" pct={data.portfolio_exposure.cyclical_pct} />
            </div>
            {data.portfolio_exposure.risk_factors.length > 0 && (
              <div className="border-t border-slate-200 dark:border-navy-700 pt-3 mt-3">
                <ul className="space-y-1">
                  {data.portfolio_exposure.risk_factors.map((r, i) => (
                    <li key={i} className="text-xs text-amber-400">⚠ {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Economic Calendar */}
      {data.calendar.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Upcoming Events</h2>
          <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-navy-700">
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Date</th>
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Event</th>
                  <th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Country</th>
                  <th className="text-center px-4 py-2.5 text-xs text-slate-400 font-medium">Impact</th>
                </tr>
              </thead>
              <tbody>
                {data.calendar.slice(0, 10).map((ev, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-navy-700/50 last:border-0">
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{new Date(ev.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                    <td className="px-4 py-2.5 text-navy-950 dark:text-white font-medium">{ev.event}</td>
                    <td className="px-4 py-2.5 text-slate-500">{ev.country}</td>
                    <td className={`px-4 py-2.5 text-center text-xs font-semibold ${IMPACT_COLORS[ev.impact]}`}>{ev.impact.toUpperCase()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}

function ExposureBar({ label, pct }: { label: string; pct: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="text-slate-300 font-medium">{pct.toFixed(0)}%</span>
      </div>
      <div className="w-full bg-slate-700 rounded-full h-2">
        <div className="bg-gold-500 h-2 rounded-full" style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
    </div>
  );
}
