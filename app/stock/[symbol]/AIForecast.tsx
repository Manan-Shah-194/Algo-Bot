"use client";

import { useState, useEffect, useRef, useCallback } from "react";

interface ForecastData {
  ticker: string;
  currentPrice: number;
  forecasts: {
    day: number;
    date: string;
    predicted: number;
    upperBound: number;
    lowerBound: number;
    confidence: number;
  }[];
  targets: { d7: number; d30: number; d90: number };
  trend: string;
  annualizedVol: number;
  meanReversion: number;
  method: string;
}

interface AnomalyData {
  ticker: string;
  anomalies: {
    type: string;
    severity: string;
    date: string;
    description: string;
    signal: string;
  }[];
  recentCount: number;
  riskLevel: string;
}

interface SignalData {
  ticker: string;
  totalSignals: number;
  buyAccuracy: number;
  sellAccuracy: number;
  holdAccuracy: number;
  overallAccuracy: number;
  avgReturnOnBuy: number;
  avgReturnOnSell: number;
  currentSignalStrength: number;
}

function formatINR(n: number): string {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function Card({ title, value, subtitle, color = "gold" }: { title: string; value: string; subtitle?: string; color?: string }) {
  const colors: Record<string, string> = {
    gold: "border-gold-500/20 bg-gold-500/5",
    green: "border-emerald-500/20 bg-emerald-500/5",
    red: "border-red-500/20 bg-red-500/5",
    blue: "border-blue-500/20 bg-blue-500/5",
    purple: "border-purple-500/20 bg-purple-500/5",
  };
  return (
    <div className={`border rounded-xl p-3 ${colors[color] || colors.gold}`}>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">{title}</div>
      <div className="text-lg font-bold text-navy-950 dark:text-white">{value}</div>
      {subtitle && <div className="text-[11px] text-slate-400 mt-0.5">{subtitle}</div>}
    </div>
  );
}

export default function AIForecast({ symbol }: { symbol: string }) {
  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyData | null>(null);
  const [signal, setSignal] = useState<SignalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [guideCollapsed, setGuideCollapsed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [fRes, aRes, sRes] = await Promise.all([
        fetch(`/api/ml/predict?ticker=${symbol}&tab=forecast`),
        fetch(`/api/ml/predict?ticker=${symbol}&tab=anomalies`),
        fetch(`/api/ml/predict?ticker=${symbol}&tab=signal`),
      ]);
      if (!fRes.ok) throw new Error("Failed to fetch forecast");
      setForecast(await fRes.json());
      if (aRes.ok) setAnomalies(await aRes.json());
      if (sRes.ok) setSignal(await sRes.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!forecast || !canvasRef.current) return;
    drawChart(canvasRef.current, forecast);
  }, [forecast, expanded]);

  if (loading) {
    return (
      <div className="border border-slate-200 dark:border-navy-700 rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-navy-950 dark:text-white mb-4">AI Price Forecast</h3>
        <div className="flex justify-center py-8">
          <div className="w-6 h-6 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-slate-200 dark:border-navy-700 rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-navy-950 dark:text-white mb-2">AI Price Forecast</h3>
        <p className="text-sm text-red-500">{error}</p>
      </div>
    );
  }

  if (!forecast) return null;

  const trendColor = forecast.trend === "bullish" ? "text-emerald-500" : forecast.trend === "bearish" ? "text-red-500" : "text-slate-400";
  const d30Change = ((forecast.targets.d30 - forecast.currentPrice) / forecast.currentPrice) * 100;

  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-2xl p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-navy-950 dark:text-white">AI Price Forecast</h3>
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-gold-500 hover:text-gold-600"
        >
          {expanded ? "Collapse" : "Expand"}
        </button>
      </div>

      {/* Guide banner */}
      <div className="rounded-lg border border-accent-500/20 bg-accent-500/5 overflow-hidden">
        <button
          onClick={() => setGuideCollapsed(!guideCollapsed)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-left"
        >
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-accent-500/20 flex items-center justify-center text-accent-400 text-xs font-bold shrink-0">i</span>
            <span className="text-xs text-slate-300 leading-relaxed">AI predicts price targets for 7, 30, and 90 days using historical data, volume, and momentum patterns.</span>
          </div>
          <svg className={`w-4 h-4 text-slate-500 shrink-0 ml-2 transition-transform ${guideCollapsed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {!guideCollapsed && (
          <div className="px-4 pb-3 pt-0 space-y-1.5">
            {[
              "Green cards = predicted gain, Red = predicted loss from current price",
              "The shaded cone on the chart shows 95% probability range — wider = more uncertain",
              "Short-term (7-day) forecasts are more reliable than long-term (90-day)",
              "Trend = overall direction. Volatility = how much the stock swings — higher = riskier",
              "Cross-check with Technical Analysis and Statistical Forecast before acting",
            ].map((b, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
                <span className="mt-1.5 w-1 h-1 rounded-full bg-accent-400 shrink-0" />
                {b}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Price targets */}
      <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
        <Card title="Current" value={formatINR(forecast.currentPrice)} color="blue" />
        <Card title="7-Day Target" value={formatINR(forecast.targets.d7)} color={forecast.targets.d7 >= forecast.currentPrice ? "green" : "red"} />
        <Card title="30-Day Target" value={formatINR(forecast.targets.d30)} subtitle={`${d30Change >= 0 ? "+" : ""}${d30Change.toFixed(2)}%`} color={d30Change >= 0 ? "green" : "red"} />
        <Card title="Trend" value={forecast.trend.charAt(0).toUpperCase() + forecast.trend.slice(1)} color={forecast.trend === "bullish" ? "green" : forecast.trend === "bearish" ? "red" : "gold"} />
        <Card title="Volatility" value={`${forecast.annualizedVol}%`} subtitle="Annualized" color="purple" />
      </div>

      {/* Forecast chart */}
      <div className="bg-slate-50 dark:bg-navy-800/50 rounded-xl p-3">
        <canvas ref={canvasRef} className="w-full" height={expanded ? 300 : 180} />
      </div>

      <div className="text-[10px] text-slate-400 dark:text-slate-500">
        Method: {forecast.method} · Confidence cone shows 95% probability range · Not investment advice
      </div>

      {/* Signal accuracy */}
      {signal && signal.totalSignals > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-navy-950 dark:text-white mb-2">Signal Accuracy (Historical)</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card title="Overall" value={`${signal.overallAccuracy}%`} subtitle={`${signal.totalSignals} signals`} color={signal.overallAccuracy >= 60 ? "green" : "red"} />
            <Card title="Buy Accuracy" value={`${signal.buyAccuracy}%`} subtitle={`Avg return: ${signal.avgReturnOnBuy}%`} color={signal.buyAccuracy >= 50 ? "green" : "red"} />
            <Card title="Sell Accuracy" value={`${signal.sellAccuracy}%`} color={signal.sellAccuracy >= 50 ? "green" : "red"} />
            <Card title="Signal Strength" value={`${signal.currentSignalStrength}%`} color={signal.currentSignalStrength >= 70 ? "green" : "gold"} />
          </div>
        </div>
      )}

      {/* Anomaly warnings */}
      {anomalies && anomalies.anomalies.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h4 className="text-xs font-semibold text-navy-950 dark:text-white">Anomaly Alerts</h4>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
              anomalies.riskLevel === "high"
                ? "bg-red-100 dark:bg-red-900/30 text-red-600"
                : anomalies.riskLevel === "elevated"
                ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600"
                : "bg-slate-100 dark:bg-slate-800 text-slate-500"
            }`}>
              {anomalies.riskLevel} risk
            </span>
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {anomalies.anomalies.slice(0, expanded ? 20 : 5).map((a, i) => (
              <div key={i} className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-navy-800">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  a.severity === "critical" ? "bg-red-500" :
                  a.severity === "high" ? "bg-amber-500" :
                  a.severity === "medium" ? "bg-yellow-400" : "bg-slate-300"
                }`} />
                <span className="text-slate-500 dark:text-slate-400 shrink-0">{a.date}</span>
                <span className={`font-medium ${
                  a.type === "pump" || a.type === "gap_up" ? "text-emerald-600" :
                  a.type === "dump" || a.type === "gap_down" ? "text-red-500" :
                  "text-navy-950 dark:text-white"
                }`}>
                  {a.type.replace("_", " ")}
                </span>
                <span className="text-slate-400 truncate">{a.description}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function drawChart(canvas: HTMLCanvasElement, data: ForecastData) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  const pad = { top: 20, right: 60, bottom: 30, left: 10 };

  const isDark = document.documentElement.classList.contains("dark");
  const bgColor = isDark ? "#0f172a" : "#f8fafc";
  const gridColor = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
  const textColor = isDark ? "#94a3b8" : "#64748b";
  const lineColor = "#eab308";
  const coneColor = isDark ? "rgba(234,179,8,0.1)" : "rgba(234,179,8,0.12)";

  ctx.clearRect(0, 0, w, h);

  const forecasts = data.forecasts;
  if (forecasts.length === 0) return;

  const allPrices = forecasts.flatMap((f) => [f.upperBound, f.lowerBound]);
  allPrices.push(data.currentPrice);
  const minP = Math.min(...allPrices) * 0.98;
  const maxP = Math.max(...allPrices) * 1.02;

  const xScale = (i: number) => pad.left + (i / (forecasts.length - 1)) * (w - pad.left - pad.right);
  const yScale = (p: number) => pad.top + (1 - (p - minP) / (maxP - minP)) * (h - pad.top - pad.bottom);

  // Grid lines
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 5; i++) {
    const y = pad.top + (i / 4) * (h - pad.top - pad.bottom);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    const price = maxP - (i / 4) * (maxP - minP);
    ctx.fillStyle = textColor;
    ctx.font = "10px system-ui";
    ctx.textAlign = "left";
    ctx.fillText(formatINR(price), w - pad.right + 4, y + 3);
  }

  // Confidence cone
  ctx.fillStyle = coneColor;
  ctx.beginPath();
  ctx.moveTo(xScale(0), yScale(data.currentPrice));
  for (let i = 0; i < forecasts.length; i++) {
    ctx.lineTo(xScale(i), yScale(forecasts[i].upperBound));
  }
  for (let i = forecasts.length - 1; i >= 0; i--) {
    ctx.lineTo(xScale(i), yScale(forecasts[i].lowerBound));
  }
  ctx.closePath();
  ctx.fill();

  // Upper bound
  ctx.strokeStyle = isDark ? "rgba(234,179,8,0.3)" : "rgba(234,179,8,0.35)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (let i = 0; i < forecasts.length; i++) {
    const x = xScale(i);
    const y = yScale(forecasts[i].upperBound);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Lower bound
  ctx.beginPath();
  for (let i = 0; i < forecasts.length; i++) {
    const x = xScale(i);
    const y = yScale(forecasts[i].lowerBound);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Predicted line
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(xScale(0), yScale(data.currentPrice));
  for (let i = 0; i < forecasts.length; i++) {
    ctx.lineTo(xScale(i), yScale(forecasts[i].predicted));
  }
  ctx.stroke();

  // Current price marker
  ctx.fillStyle = lineColor;
  ctx.beginPath();
  ctx.arc(xScale(0), yScale(data.currentPrice), 4, 0, Math.PI * 2);
  ctx.fill();

  // Date labels
  ctx.fillStyle = textColor;
  ctx.font = "9px system-ui";
  ctx.textAlign = "center";
  const labelIndices = [0, 6, 29, 59, 89].filter((i) => i < forecasts.length);
  for (const i of labelIndices) {
    const label = forecasts[i].date.slice(5);
    ctx.fillText(label, xScale(i), h - 8);
  }

  // Target markers
  ctx.fillStyle = textColor;
  ctx.font = "9px system-ui";
  ctx.textAlign = "left";
  const markers = [
    { idx: 6, label: "7D" },
    { idx: 29, label: "30D" },
    { idx: 89, label: "90D" },
  ];
  for (const m of markers) {
    if (m.idx >= forecasts.length) continue;
    const x = xScale(m.idx);
    const y = yScale(forecasts[m.idx].predicted);
    ctx.fillStyle = lineColor;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.fillText(m.label, x + 5, y - 5);
  }
}
