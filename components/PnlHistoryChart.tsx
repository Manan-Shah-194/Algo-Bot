"use client";

import { useEffect, useRef, useState } from "react";
import {
  createChart,
  LineSeries,
  AreaSeries,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { formatINR, signPrefix } from "@/lib/format";

interface Snapshot {
  date: string;
  invested: number;
  current: number;
  pnl: number;
  nifty: number | null;
}

type View = "value" | "benchmark";

const GOLD = "#d4a72c";
const NIFTY_COLOR = "#64748b";

function isDark(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

function chartColors(dark: boolean) {
  return {
    layout: {
      background: { color: "transparent" },
      textColor: dark ? "#94a3b8" : "#64748b",
    },
    grid: {
      vertLines: { color: dark ? "#1e2a45" : "#f1f5f9" },
      horzLines: { color: dark ? "#1e2a45" : "#f1f5f9" },
    },
    timeScale: { borderColor: dark ? "#2d3c5e" : "#e2e8f0" },
    rightPriceScale: { borderColor: dark ? "#2d3c5e" : "#e2e8f0" },
  };
}

function toTime(date: string): UTCTimestamp {
  return (new Date(date + "T00:00:00Z").getTime() / 1000) as UTCTimestamp;
}

export default function PnlHistoryChart() {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [view, setView] = useState<View>("value");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/snapshots")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => !cancelled && Array.isArray(data) && setSnapshots(data))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || snapshots.length < 2) return;

    const chart = createChart(el, {
      height: 240,
      width: el.clientWidth,
      ...chartColors(isDark()),
      timeScale: { ...chartColors(isDark()).timeScale, timeVisible: false },
    });
    chartRef.current = chart;

    if (view === "value") {
      const area = chart.addSeries(AreaSeries, {
        lineColor: GOLD,
        topColor: "rgba(212,167,44,0.25)",
        bottomColor: "rgba(212,167,44,0.02)",
        priceFormat: { type: "custom", formatter: (v: number) => formatINR(v) },
      });
      area.setData(snapshots.map((s) => ({ time: toTime(s.date), value: s.current })));
    } else {
      const base = snapshots[0];
      const you = chart.addSeries(LineSeries, {
        color: GOLD,
        lineWidth: 2,
        title: "You",
        priceFormat: { type: "custom", formatter: (v: number) => v.toFixed(1) },
      });
      you.setData(
        snapshots.map((s) => ({ time: toTime(s.date), value: (s.current / base.current) * 100 }))
      );
      const withNifty = snapshots.filter((s) => s.nifty != null);
      if (withNifty.length >= 2) {
        const niftyBase = withNifty[0].nifty!;
        const nifty = chart.addSeries(LineSeries, {
          color: NIFTY_COLOR,
          lineWidth: 2,
          title: "NIFTY",
          priceFormat: { type: "custom", formatter: (v: number) => v.toFixed(1) },
        });
        nifty.setData(
          withNifty.map((s) => ({ time: toTime(s.date), value: (s.nifty! / niftyBase) * 100 }))
        );
      }
    }
    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => chart.applyOptions({ width: el.clientWidth }));
    ro.observe(el);
    const mo = new MutationObserver(() => chart.applyOptions(chartColors(isDark())));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      ro.disconnect();
      mo.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [snapshots, view]);

  if (loading || snapshots.length === 0) return null;

  const first = snapshots[0];
  const last = snapshots[snapshots.length - 1];
  const youPct = first.current ? ((last.current - first.current) / first.current) * 100 : 0;
  const niftySnaps = snapshots.filter((s) => s.nifty != null);
  const niftyPct =
    niftySnaps.length >= 2
      ? ((niftySnaps[niftySnaps.length - 1].nifty! - niftySnaps[0].nifty!) / niftySnaps[0].nifty!) * 100
      : null;

  return (
    <div className="mb-8 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">
            Portfolio History
          </h2>
          {snapshots.length >= 2 && (
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Since {first.date}: <span className={youPct >= 0 ? "text-emerald-500 font-semibold" : "text-red-500 font-semibold"}>You {signPrefix(youPct)}{youPct.toFixed(2)}%</span>
              {niftyPct != null && (
                <> · NIFTY <span className={niftyPct >= 0 ? "text-emerald-500 font-semibold" : "text-red-500 font-semibold"}>{signPrefix(niftyPct)}{niftyPct.toFixed(2)}%</span></>
              )}
            </p>
          )}
        </div>
        {snapshots.length >= 2 && (
          <div className="flex items-center gap-1.5">
            {([["value", "Value"], ["benchmark", "vs NIFTY"]] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  view === key
                    ? "bg-navy-800 text-white"
                    : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {snapshots.length < 2 ? (
        <p className="text-sm text-slate-400 py-2">
          History starts today ({first.date}) — check back tomorrow to see your P&L over time.
        </p>
      ) : (
        <div ref={containerRef} className="w-full" />
      )}
    </div>
  );
}
