"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  AreaSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useStreamingSocket, type StreamMessage } from "@/hooks/useStreamingSocket";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const RANGES = [
  { key: "1d", label: "1D" },
  { key: "5d", label: "5D" },
  { key: "1mo", label: "1M" },
  { key: "6mo", label: "6M" },
  { key: "1y", label: "1Y" },
  { key: "5y", label: "5Y" },
  { key: "max", label: "MAX" },
];

const UP = "#10b981";
const DOWN = "#ef4444";
const LINE_COLOR = "#3b82f6";

type ChartMode = "line" | "candle";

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

export default function PriceChart({ symbol }: { symbol: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const areaRef = useRef<ISeriesApi<"Area"> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const [range, setRange] = useState("1y");
  const [mode, setMode] = useState<ChartMode>("line");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef<Candle[]>([]);

  // Real-time price updates via WebSocket
  const onStreamMessage = useCallback((msg: StreamMessage) => {
    if (msg.type !== "price_update" || msg.ticker !== symbol) return;
    const price = msg.price as number;
    if (!candleRef.current || !areaRef.current || !dataRef.current.length) return;

    const last = dataRef.current[dataRef.current.length - 1];
    if (!last) return;

    const updated = { ...last, close: price, high: Math.max(last.high, price), low: Math.min(last.low, price) };
    dataRef.current[dataRef.current.length - 1] = updated;

    candleRef.current.update({ ...updated, time: updated.time as UTCTimestamp });
    areaRef.current.update({ time: updated.time as UTCTimestamp, value: price });
  }, [symbol]);

  useStreamingSocket({ tickers: [symbol], onMessage: onStreamMessage });

  // create chart once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      height: 380,
      width: el.clientWidth,
      ...chartColors(isDark()),
      timeScale: { ...chartColors(isDark()).timeScale, timeVisible: true, secondsVisible: false },
      crosshair: { mode: 0 },
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      borderUpColor: UP,
      borderDownColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
      visible: false,
    });

    const area = chart.addSeries(AreaSeries, {
      lineColor: LINE_COLOR,
      topColor: "rgba(59,130,246,0.3)",
      bottomColor: "rgba(59,130,246,0.02)",
      lineWidth: 2,
      visible: true,
    });

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    chartRef.current = chart;
    candleRef.current = candles;
    areaRef.current = area;
    volumeRef.current = volume;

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
  }, []);

  // toggle visibility when mode changes
  useEffect(() => {
    if (candleRef.current) candleRef.current.applyOptions({ visible: mode === "candle" });
    if (areaRef.current) areaRef.current.applyOptions({ visible: mode === "line" });
  }, [mode]);

  // load data on symbol/range change
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/markets/ohlc?sym=${encodeURIComponent(symbol)}&range=${range}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json()).error || `Chart data failed (${res.status})`);
        return res.json() as Promise<Candle[]>;
      })
      .then((data) => {
        if (cancelled || !candleRef.current || !areaRef.current || !volumeRef.current) return;
        dataRef.current = data;
        candleRef.current.setData(
          data.map((c) => ({ ...c, time: c.time as UTCTimestamp }))
        );
        areaRef.current.setData(
          data.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }))
        );
        volumeRef.current.setData(
          data.map((c) => ({
            time: c.time as UTCTimestamp,
            value: c.volume,
            color: c.close >= c.open ? "rgba(16,185,129,0.35)" : "rgba(239,68,68,0.35)",
          }))
        );
        requestAnimationFrame(() => {
          chartRef.current?.timeScale().resetTimeScale();
          chartRef.current?.timeScale().fitContent();
        });
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [symbol, range]);

  return (
    <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card p-4">
      <div className="flex items-center gap-1.5 mb-3 flex-wrap">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              range === r.key
                ? "bg-navy-800 text-white"
                : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
            }`}
          >
            {r.label}
          </button>
        ))}

        <span className="w-px h-5 bg-slate-200 dark:bg-navy-700 mx-1" />

        <button
          onClick={() => setMode("line")}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
            mode === "line"
              ? "bg-navy-800 text-white"
              : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
          }`}
          title="Line chart"
        >
          <svg className="w-3.5 h-3.5 inline-block" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <polyline points="1,12 5,6 9,9 15,3" />
          </svg>
        </button>
        <button
          onClick={() => setMode("candle")}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
            mode === "candle"
              ? "bg-navy-800 text-white"
              : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
          }`}
          title="Candlestick chart"
        >
          <svg className="w-3.5 h-3.5 inline-block" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <line x1="4" y1="2" x2="4" y2="14" /><rect x="2.5" y="5" width="3" height="5" fill="currentColor" rx="0.5" />
            <line x1="12" y1="2" x2="12" y2="14" /><rect x="10.5" y="6" width="3" height="5" fill="currentColor" rx="0.5" />
          </svg>
        </button>

        {loading && <span className="text-xs text-slate-400 ml-2 animate-pulse">Loading…</span>}
        {error && <span className="text-xs text-red-500 ml-2">{error}</span>}
      </div>
      <div ref={containerRef} className="w-full" />
    </div>
  );
}
