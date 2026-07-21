import { all, one, run } from "./db";
import { ensureTables } from "./schema";
import type { Recommendation, Horizon } from "./types";

export interface RecHistoryEntry {
  id: number;
  ticker: string;
  horizon: string;
  call: string;
  combined_score: number;
  technical_score: number | null;
  fundamental_score: number | null;
  valuation_score: number | null;
  sentiment_score: number | null;
  risk_score: number | null;
  confidence: number | null;
  data_quality: number | null;
  created_at: string;
}

const SCORE_CHANGE_THRESHOLD = 5;
const MIN_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours

export async function recordRecHistory(rec: Recommendation): Promise<void> {
  try {
    if (!rec?.ticker || !rec.call || rec.error) return;
    await ensureTables();

    const horizons: Horizon[] = rec.horizons ? ["short", "medium", "long"] : ["medium"];

    for (const hz of horizons) {
      const hResult = rec.horizons?.[hz];
      const call = hResult?.call ?? rec.call;
      const score = hResult?.combined_score ?? rec.combined_score;
      const confidence = hResult?.confidence ?? rec.confidence;

      const prev = await one<RecHistoryEntry>(
        "SELECT * FROM rec_history WHERE ticker = ? AND horizon = ? ORDER BY id DESC LIMIT 1",
        [rec.ticker, hz]
      );

      if (prev) {
        const timeSince = Date.now() - new Date(prev.created_at).getTime();
        const callChanged = prev.call !== call;
        const scoreChanged = Math.abs(prev.combined_score - score) >= SCORE_CHANGE_THRESHOLD;

        if (!callChanged && !scoreChanged && timeSince < MIN_INTERVAL_MS) continue;
      }

      await run(
        `INSERT INTO rec_history (ticker, horizon, call, combined_score, technical_score, fundamental_score, valuation_score, sentiment_score, risk_score, confidence, data_quality)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          rec.ticker, hz, call, score,
          rec.factors?.technical.score ?? rec.technical_score,
          rec.factors?.fundamental.score ?? null,
          rec.factors?.valuation.score ?? null,
          rec.factors?.sentiment.score ?? rec.sentiment_score,
          rec.factors?.risk.score ?? null,
          confidence,
          rec.data_quality ?? null,
        ]
      );
    }
  } catch (e) {
    console.error("recordRecHistory failed:", e);
  }
}

export async function getRecHistory(ticker: string, horizon = "medium", limit = 50): Promise<RecHistoryEntry[]> {
  await ensureTables();
  return all<RecHistoryEntry>(
    "SELECT * FROM rec_history WHERE ticker = ? AND horizon = ? ORDER BY id DESC LIMIT ?",
    [ticker.toUpperCase(), horizon, limit]
  );
}

export function explainChange(prev: RecHistoryEntry, curr: RecHistoryEntry): string[] {
  const changes: string[] = [];

  if (prev.call !== curr.call) {
    changes.push(`Signal: ${prev.call} → ${curr.call}`);
  }

  const factors: [string, keyof RecHistoryEntry, keyof RecHistoryEntry][] = [
    ["Technical", "technical_score", "technical_score"],
    ["Fundamental", "fundamental_score", "fundamental_score"],
    ["Valuation", "valuation_score", "valuation_score"],
    ["Sentiment", "sentiment_score", "sentiment_score"],
    ["Risk", "risk_score", "risk_score"],
  ];

  for (const [name, key] of factors) {
    const pv = prev[key] as number | null;
    const cv = curr[key] as number | null;
    if (pv != null && cv != null) {
      const diff = Math.round(cv - pv);
      if (Math.abs(diff) >= 3) {
        changes.push(`${name} ${diff > 0 ? "+" : ""}${diff}`);
      }
    }
  }

  return changes;
}
