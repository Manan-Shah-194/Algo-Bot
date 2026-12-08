import { getSnapshots } from "@/lib/snapshots";
import { calculateDailyReturns, calculateMaxDrawdown } from "./advanced-metrics";

export interface RecoveryScenario {
  label: string;
  annual_return_pct: number;
  days_to_recovery: number;
  months_to_recovery: number;
}

export interface DrawdownRecoveryResult {
  data_status: "ready" | "no_history";
  snapshot_count: number;
  current_drawdown_pct: number;
  peak_value: number;
  current_value: number;
  max_historical_drawdown_pct: number;
  scenarios: RecoveryScenario[];
  presets: DrawdownPreset[];
}

export interface DrawdownPreset {
  drawdown_pct: number;
  scenarios: RecoveryScenario[];
}

function projectRecoveryDays(drawdownPct: number, annualReturnPct: number): number {
  if (drawdownPct >= 0 || annualReturnPct <= 0) return 0;
  const dailyReturn = (1 + annualReturnPct / 100) ** (1 / 252) - 1;
  if (dailyReturn <= 0) return Infinity;
  const recoveryFactor = 1 / (1 + drawdownPct / 100);
  return Math.ceil(Math.log(recoveryFactor) / Math.log(1 + dailyReturn));
}

function buildScenarios(drawdownPct: number): RecoveryScenario[] {
  const configs = [
    { label: "Pessimistic", annual_return_pct: 8 },
    { label: "Base", annual_return_pct: 12 },
    { label: "Optimistic", annual_return_pct: 18 },
  ];
  return configs.map((c) => {
    const days = projectRecoveryDays(drawdownPct, c.annual_return_pct);
    return {
      label: c.label,
      annual_return_pct: c.annual_return_pct,
      days_to_recovery: days,
      months_to_recovery: Math.round((days / 30) * 10) / 10,
    };
  });
}

export async function computeDrawdownRecovery(): Promise<DrawdownRecoveryResult> {
  const snapshots = await getSnapshots();

  let peakValue = 0;
  let currentValue = 0;
  const values = snapshots.map((s) => s.current);

  if (values.length > 0) {
    peakValue = Math.max(...values);
    currentValue = values[values.length - 1];
  }

  const currentDrawdown = peakValue > 0 ? ((currentValue - peakValue) / peakValue) * 100 : 0;
  const maxDD = calculateMaxDrawdown(values) * 100;

  const presets: DrawdownPreset[] = [-10, -20, -30, -40, -50].map((dd) => ({
    drawdown_pct: dd,
    scenarios: buildScenarios(dd),
  }));

  return {
    data_status: snapshots.length > 0 ? "ready" : "no_history",
    snapshot_count: snapshots.length,
    current_drawdown_pct: Math.round(currentDrawdown * 100) / 100,
    peak_value: peakValue,
    current_value: currentValue,
    max_historical_drawdown_pct: Math.round(maxDD * 100) / 100,
    scenarios: buildScenarios(currentDrawdown),
    presets,
  };
}
