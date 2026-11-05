"use client";

import { useState, useEffect, useCallback } from "react";

interface ConeData {
  ticker: string;
  date: string;
  mean: number;
  volatility: number;
  forecast_high_68: number;
  forecast_low_68: number;
  forecast_high_95: number;
  forecast_low_95: number;
  days_ahead: number;
}

interface AnomalyData {
  ticker: string;
  anomalies: {
    type: string;
    severity: string;
    date: string;
    description: string;
    zScore: number;
    signal: string;
  }[];
  severity: string;
  action: string;
  analyzedDays: number;
}

interface AccuracyData {
  buy_accuracy: number;
  sell_accuracy: number;
  hold_accuracy: number;
  total_recs: number;
  buy_tested: number;
  sell_tested: number;
  hold_tested: number;
  note: string;
}

interface ForecastData {
  cones: ConeData;
  anomalies: AnomalyData;
  accuracy: AccuracyData;
}

function formatINR(n: number): string {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function SeverityDot({ severity }: { severity: string }) {
  const color =
    severity === "critical" ? "bg-red-500" :
    severity === "high" ? "bg-amber-500" :
    severity === "medium" ? "bg-yellow-400" :
    "bg-slate-300";
  return <span className={`inline-block w-2 h-2 rounded-full ${color}`} />;
}

function GuideBanner({ summary, bullets }: { summary: string; bullets: string[] }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="mb-3 rounded-lg border border-accent-500/20 bg-accent-500/5 overflow-hidden">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left"
      >
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-full bg-accent-500/20 flex items-center justify-center text-accent-400 text-xs font-bold shrink-0">i</span>
          <span className="text-xs text-slate-300 leading-relaxed">{summary}</span>
        </div>
        <svg className={`w-4 h-4 text-slate-500 shrink-0 ml-2 transition-transform ${collapsed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {!collapsed && (
        <div className="px-4 pb-3 pt-0 space-y-1.5">
          {bullets.map((b, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-accent-400 shrink-0" />
              {b}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function StatisticalForecast({ symbol }: { symbol: string }) {
  const [data, setData] = useState<ForecastData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/forecasting?tab=forecast&ticker=${symbol}`);
      if (!res.ok) throw new Error("Failed to load forecast");
      setData(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div className="border border-slate-200 dark:border-navy-700 rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-navy-950 dark:text-white mb-4">Statistical Forecast</h3>
        <div className="flex justify-center py-8">
          <div className="w-6 h-6 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-slate-200 dark:border-navy-700 rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-navy-950 dark:text-white mb-2">Statistical Forecast</h3>
        <p className="text-sm text-red-500">{error}</p>
      </div>
    );
  }

  if (!data) return null;

  const { cones, anomalies, accuracy } = data;

  return (
    <div className="border border-slate-200 dark:border-navy-700 rounded-2xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-navy-950 dark:text-white">Statistical Forecast</h3>
        <span className="text-[10px] text-slate-400">30-day horizon · Updated {cones.date}</span>
      </div>

      {/* Confidence Cones */}
      <div>
        <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Volatility-Calibrated Price Ranges</h4>

        <GuideBanner
          summary="30-day forward forecast — ranges are centered on the current price and scaled using daily return volatility."
          bullets={[
            "Mean Price = today's closing price (the starting point of the forecast, NOT a historical average)",
            "Volatility (σ) = how much the stock moves per day on average (computed from daily % returns over 60 days)",
            "Ranges use σ × √30 scaling — daily volatility projected over 30 trading days",
            "1σ (68% range) = there's a 68% chance the price stays within this band over the next 30 days",
            "2σ (95% range) = 95% probability band — price almost certainly stays here unless something extreme happens",
            "Wider ranges = more volatile/risky stock — tighter ranges = more predictable price movement",
          ]}
        />

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="border border-slate-200 dark:border-navy-700 rounded-xl p-3 text-center">
            <div className="text-[10px] text-slate-400 mb-0.5">Current Price</div>
            <div className="text-base font-bold text-navy-950 dark:text-white">{formatINR(cones.mean)}</div>
          </div>
          <div className="border border-gold-500/20 bg-gold-500/5 rounded-xl p-3 text-center">
            <div className="text-[10px] text-slate-400 mb-0.5">Volatility (σ)</div>
            <div className="text-base font-bold text-gold-500">{formatINR(cones.volatility)}</div>
          </div>
          <div className="border border-blue-500/20 bg-blue-500/5 rounded-xl p-3">
            <div className="text-[10px] text-blue-500 mb-0.5">68% Range (±1σ)</div>
            <div className="text-sm font-semibold text-navy-950 dark:text-white">
              {formatINR(cones.forecast_low_68)} – {formatINR(cones.forecast_high_68)}
            </div>
          </div>
          <div className="border border-purple-500/20 bg-purple-500/5 rounded-xl p-3">
            <div className="text-[10px] text-purple-500 mb-0.5">95% Range (±2σ)</div>
            <div className="text-sm font-semibold text-navy-950 dark:text-white">
              {formatINR(cones.forecast_low_95)} – {formatINR(cones.forecast_high_95)}
            </div>
          </div>
        </div>

        {/* Visual cone bar */}
        <div className="mt-3 relative h-10 bg-slate-100 dark:bg-navy-800 rounded-lg overflow-hidden">
          {(() => {
            const min95 = cones.forecast_low_95;
            const max95 = cones.forecast_high_95;
            const range = max95 - min95;
            if (range <= 0) return null;
            const pct68L = ((cones.forecast_low_68 - min95) / range) * 100;
            const pct68R = ((cones.forecast_high_68 - min95) / range) * 100;
            const pctMean = ((cones.mean - min95) / range) * 100;
            return (
              <>
                <div className="absolute inset-y-0 bg-purple-500/10" style={{ left: "0%", right: "0%" }} />
                <div
                  className="absolute inset-y-1 bg-blue-500/20 rounded"
                  style={{ left: `${pct68L}%`, width: `${pct68R - pct68L}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-gold-500"
                  style={{ left: `${pctMean}%` }}
                />
                <div className="absolute bottom-0.5 text-[9px] text-slate-400" style={{ left: "2px" }}>
                  {formatINR(min95)}
                </div>
                <div className="absolute bottom-0.5 text-[9px] text-slate-400 right-0" style={{ right: "2px" }}>
                  {formatINR(max95)}
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* Signal Accuracy */}
      {accuracy.total_recs > 0 && (
        <div>
          <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Signal Directional Accuracy</h4>

          <GuideBanner
            summary="How often our AI's Buy/Sell/Hold signals were correct — did the price actually move in the predicted direction?"
            bullets={[
              "Checked by looking at price 30 days after each signal — did the move match the call?",
              "Buy Accuracy = % of Buy signals where the price went up within 30 days",
              "Sell Accuracy = % of Sell signals where the price went down. Hold = price stayed within ±5%",
              "Above 55% is good. Below 45% = worse than a coin flip. Small samples (< 10) may not be reliable",
            ]}
          />

          <div className="grid grid-cols-3 gap-3">
            {([
              ["Buy", accuracy.buy_accuracy, accuracy.buy_tested, "green"],
              ["Sell", accuracy.sell_accuracy, accuracy.sell_tested, "red"],
              ["Hold", accuracy.hold_accuracy, accuracy.hold_tested, "gold"],
            ] as const).map(([label, acc, tested, color]) => (
              <div
                key={label}
                className={`border rounded-xl p-3 text-center ${
                  color === "green" ? "border-emerald-500/20 bg-emerald-500/5" :
                  color === "red" ? "border-red-500/20 bg-red-500/5" :
                  "border-gold-500/20 bg-gold-500/5"
                }`}
              >
                <div className="text-[10px] text-slate-400">{label} ({tested} tested)</div>
                <div className={`text-lg font-bold ${
                  acc >= 55 ? "text-emerald-500" : acc >= 45 ? "text-amber-500" : "text-red-500"
                }`}>
                  {acc}%
                </div>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5">{accuracy.note}</p>
        </div>
      )}

      {/* Anomaly Alerts */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">Anomaly Detection</h4>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
            anomalies.severity === "critical" ? "bg-red-100 dark:bg-red-900/30 text-red-600" :
            anomalies.severity === "high" ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600" :
            anomalies.severity === "medium" ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600" :
            "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600"
          }`}>
            {anomalies.severity}
          </span>
        </div>

        <GuideBanner
          summary="Scans the last 30 days for unusual price/volume events by comparing each day against the 60-day baseline."
          bullets={[
            "Z-score = how many standard deviations a value is from the 60-day average — above ±2 is unusual, ±3 is extreme",
            "Pump/Dump = price is 3σ+ away from the 60-day mean — could be a breakout or unsustainable spike",
            "Volume spike = trading volume 3x+ above average — often signals institutional activity",
            "Gap up/down = opening price jumped 2%+ from previous close — news or overnight event",
            "Bullish (green) = upward pressure. Bearish (red) = downward pressure",
          ]}
        />

        {anomalies.anomalies.length > 0 ? (
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {anomalies.anomalies.map((a, i) => (
              <div key={i} className="flex items-start gap-2 text-xs px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-800">
                <SeverityDot severity={a.severity} />
                <span className="text-slate-400 shrink-0 w-[70px]">{a.date}</span>
                <span className={`font-medium shrink-0 w-[100px] ${
                  a.signal === "bullish" ? "text-emerald-600" :
                  a.signal === "bearish" ? "text-red-500" :
                  "text-slate-500"
                }`}>
                  {a.type.replace(/_/g, " ")}
                </span>
                <span className="text-slate-500 dark:text-slate-400 truncate">{a.description}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-2">{anomalies.action}</p>
        )}

        {anomalies.anomalies.length > 0 && (
          <p className="text-[10px] text-slate-400 mt-1.5">{anomalies.action}</p>
        )}
      </div>

      <div className="text-[10px] text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-navy-800 pt-2">
        Forecast centered on current price · Volatility from 60-day daily returns · Z-score anomaly detection · Not investment advice
      </div>
    </div>
  );
}
