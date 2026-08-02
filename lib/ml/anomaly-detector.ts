import { getProvider } from "@/lib/data-providers";

export type AnomalyType =
  | "pump"
  | "dump"
  | "volume_spike"
  | "volatility_spike"
  | "gap_up"
  | "gap_down";

export type Severity = "low" | "medium" | "high" | "critical";

export interface Anomaly {
  type: AnomalyType;
  severity: Severity;
  date: string;
  description: string;
  value: number;
  threshold: number;
  signal: "bullish" | "bearish" | "neutral";
}

export interface AnomalyReport {
  ticker: string;
  anomalies: Anomaly[];
  recentCount: number;
  riskLevel: "low" | "elevated" | "high";
  analyzedBars: number;
  generatedAt: string;
}

function zScore(value: number, mean: number, std: number): number {
  if (std === 0) return 0;
  return (value - mean) / std;
}

function severityFromZ(z: number): Severity {
  const abs = Math.abs(z);
  if (abs >= 4) return "critical";
  if (abs >= 3) return "high";
  if (abs >= 2) return "medium";
  return "low";
}

export async function detectAnomalies(
  ticker: string,
  lookbackDays = 90
): Promise<AnomalyReport> {
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "1y");

  if (candles.length < 30) {
    return {
      ticker: ticker.toUpperCase(),
      anomalies: [],
      recentCount: 0,
      riskLevel: "low",
      analyzedBars: candles.length,
      generatedAt: new Date().toISOString(),
    };
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  // Daily returns
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }

  const meanReturn = returns.reduce((s, v) => s + v, 0) / returns.length;
  const stdReturn = Math.sqrt(
    returns.reduce((s, v) => s + (v - meanReturn) ** 2, 0) / (returns.length - 1)
  );

  // Volume stats (trailing 20-day)
  const anomalies: Anomaly[] = [];
  const cutoffIdx = Math.max(0, candles.length - lookbackDays);

  for (let i = Math.max(20, cutoffIdx); i < candles.length; i++) {
    const date = new Date(candles[i].time * 1000).toISOString().slice(0, 10);
    const ret = (closes[i] - closes[i - 1]) / closes[i - 1];
    const retZ = zScore(ret, meanReturn, stdReturn);

    // Price pumps/dumps (>2 std dev move)
    if (Math.abs(retZ) >= 2) {
      const type: AnomalyType = ret > 0 ? "pump" : "dump";
      anomalies.push({
        type,
        severity: severityFromZ(retZ),
        date,
        description: `${(ret * 100).toFixed(2)}% move (${Math.abs(retZ).toFixed(1)}σ)`,
        value: Math.round(ret * 10000) / 100,
        threshold: Math.round(stdReturn * 2 * 10000) / 100,
        signal: type === "pump" ? "bullish" : "bearish",
      });
    }

    // Gap detection
    const gap = (candles[i].open - candles[i - 1].close) / candles[i - 1].close;
    if (Math.abs(gap) >= 0.02) {
      const gapZ = zScore(gap, 0, stdReturn);
      anomalies.push({
        type: gap > 0 ? "gap_up" : "gap_down",
        severity: severityFromZ(gapZ),
        date,
        description: `${(gap * 100).toFixed(2)}% gap ${gap > 0 ? "up" : "down"} at open`,
        value: Math.round(gap * 10000) / 100,
        threshold: 2,
        signal: gap > 0 ? "bullish" : "bearish",
      });
    }

    // Volume anomalies (vs 20-day average)
    const vol20 = volumes.slice(Math.max(0, i - 20), i);
    const avgVol = vol20.reduce((s, v) => s + v, 0) / vol20.length;
    const stdVol = Math.sqrt(
      vol20.reduce((s, v) => s + (v - avgVol) ** 2, 0) / Math.max(1, vol20.length - 1)
    );
    const volZ = zScore(volumes[i], avgVol, stdVol);

    if (volZ >= 2.5) {
      const ratio = volumes[i] / avgVol;
      anomalies.push({
        type: "volume_spike",
        severity: severityFromZ(volZ),
        date,
        description: `Volume ${ratio.toFixed(1)}x average (${volZ.toFixed(1)}σ)`,
        value: Math.round(ratio * 100) / 100,
        threshold: 2.5,
        signal: ret > 0 ? "bullish" : ret < 0 ? "bearish" : "neutral",
      });
    }

    // Intraday volatility spikes (range vs ATR)
    if (i >= 14) {
      const atrSlice = candles.slice(i - 14, i);
      const avgATR =
        atrSlice.reduce((s, c) => s + (c.high - c.low), 0) / atrSlice.length;
      const todayRange = candles[i].high - candles[i].low;
      if (avgATR > 0 && todayRange / avgATR >= 2.5) {
        anomalies.push({
          type: "volatility_spike",
          severity: todayRange / avgATR >= 4 ? "high" : "medium",
          date,
          description: `Intraday range ${(todayRange / avgATR).toFixed(1)}x ATR(14)`,
          value: Math.round((todayRange / avgATR) * 100) / 100,
          threshold: 2.5,
          signal: "neutral",
        });
      }
    }
  }

  // Sort by date descending
  anomalies.sort((a, b) => b.date.localeCompare(a.date));

  const recentCutoff = new Date();
  recentCutoff.setDate(recentCutoff.getDate() - 7);
  const recentStr = recentCutoff.toISOString().slice(0, 10);
  const recentCount = anomalies.filter((a) => a.date >= recentStr).length;

  const riskLevel =
    recentCount >= 5 ? "high" : recentCount >= 2 ? "elevated" : "low";

  return {
    ticker: ticker.toUpperCase(),
    anomalies: anomalies.slice(0, 50),
    recentCount,
    riskLevel,
    analyzedBars: candles.length,
    generatedAt: new Date().toISOString(),
  };
}
