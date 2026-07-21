// Shared types and helpers for the Fundamental Intelligence Engine.
// Every sub-score module produces a FundamentalSubScore so the chatbot can
// explain each aspect of business quality independently.

import type { Statement } from "../data-providers";

export interface FundamentalSubScore {
  score: number; // 0–100
  available: boolean;
  strengths: string[];
  weaknesses: string[];
  explanation: string;
}

export function unavailable(reason: string): FundamentalSubScore {
  return { score: 50, available: false, strengths: [], weaknesses: [reason], explanation: reason };
}

export function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// Statement rows store values newest-first (values[0] = latest fiscal year).
export function getRowValues(stmt: Statement, label: string): (number | null)[] | null {
  const row = stmt.rows.find(r => r.label === label);
  return row ? row.values : null;
}

export function latestValue(values: (number | null)[] | null): number | null {
  if (!values) return null;
  for (const v of values) if (v != null) return v;
  return null;
}

export function nonNull(values: (number | null)[] | null): number[] {
  return (values ?? []).filter((v): v is number => v != null);
}

// Year-over-year growth rates, newest-first: g[i] = (v[i] - v[i+1]) / |v[i+1]|.
// Requires at least 2 non-null consecutive values.
export function yoyGrowthSeries(values: (number | null)[] | null): number[] {
  if (!values) return [];
  const out: number[] = [];
  for (let i = 0; i < values.length - 1; i++) {
    const cur = values[i];
    const prev = values[i + 1];
    if (cur != null && prev != null && prev !== 0) {
      out.push((cur - prev) / Math.abs(prev));
    }
  }
  return out;
}

export function stddev(nums: number[]): number {
  if (nums.length === 0) return 0;
  const mean = nums.reduce((s, v) => s + v, 0) / nums.length;
  const variance = nums.reduce((s, v) => s + (v - mean) ** 2, 0) / nums.length;
  return Math.sqrt(variance);
}

export function pct(v: number, digits = 1): string {
  return `${(v * 100).toFixed(digits)}%`;
}
