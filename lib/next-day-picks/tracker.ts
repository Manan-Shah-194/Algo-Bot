import { all, run } from "../db";
import { ensureTables } from "../schema";
import { getProvider } from "../data-providers";
import type { Candle } from "../data-providers/types";

export type PredictionStatus =
  | "pending"
  | "target_hit"
  | "sl_hit"
  | "win"
  | "loss"
  | "flat"
  | "ungraded";

export interface PredictionRecord {
  id: number;
  target_date: string;
  data_from_date: string;
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: string;
  entry_price: number;
  stop_loss_pct: number;
  target_pct: number;
  expected_mid_pct: number;
  confidence: number;
  model_source: string;
  factors_json: string;
  status: PredictionStatus;
  actual_open: number | null;
  actual_high: number | null;
  actual_low: number | null;
  actual_close: number | null;
  actual_return_pct: number | null;
  graded_at: string | null;
  created_at: string;
}

export interface AccuracyStats {
  total_predictions: number;
  graded_count: number;
  pending_count: number;
  wins: number;
  losses: number;
  flat_count: number;
  target_hits: number;
  sl_hits: number;
  win_rate_pct: number | null;
  avg_return_pct: number | null;
  recent_predictions: PredictionRecord[];
}

export interface SavePredictionInput {
  target_date: string;
  data_from_date: string;
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: string;
  entry_price: number;
  stop_loss_pct: number;
  target_pct: number;
  expected_mid_pct: number;
  confidence: number;
  model_source: string;
  factors: Record<string, unknown>;
}

/** Convert candle unix seconds to YYYY-MM-DD in IST (+05:30). */
export function candleDateIST(unixSeconds: number): string {
  const istMs = (unixSeconds + 19800) * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

/** Get current YYYY-MM-DD in IST (+05:30). */
export function todayIST(): string {
  const istMs = Date.now() + 19800 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

/**
 * Pure outcome grader for a single prediction against the target day's OHLC candle.
 * Uses conservative ordering: if both stop-loss and target are breached on the same bar,
 * stop-loss is assumed to have triggered first unless open already cleared target cleanly.
 */
export function gradeBarOutcome(
  pred: {
    direction: "bullish" | "bearish";
    entry_price: number;
    stop_loss_pct: number;
    target_pct: number;
  },
  bar: Pick<Candle, "open" | "high" | "low" | "close">
): { status: Exclude<PredictionStatus, "pending" | "ungraded">; actual_return_pct: number } {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const entry = pred.entry_price;
  if (!Number.isFinite(entry) || entry <= 0) {
    return { status: "flat", actual_return_pct: 0 };
  }

  if (pred.direction === "bullish") {
    const stopPrice = entry * (1 - pred.stop_loss_pct / 100);
    const targetPrice = entry * (1 + pred.target_pct / 100);
    const hitStop = bar.low <= stopPrice;
    const hitTarget = bar.high >= targetPrice;

    if (hitStop && hitTarget) {
      if (bar.open >= targetPrice) {
        return { status: "target_hit", actual_return_pct: round2(((bar.open - entry) / entry) * 100) };
      }
      return { status: "sl_hit", actual_return_pct: round2(-pred.stop_loss_pct) };
    }
    if (hitTarget) {
      return { status: "target_hit", actual_return_pct: round2(pred.target_pct) };
    }
    if (hitStop) {
      return { status: "sl_hit", actual_return_pct: round2(-pred.stop_loss_pct) };
    }

    const ret = round2(((bar.close - entry) / entry) * 100);
    if (ret > 0.15) return { status: "win", actual_return_pct: ret };
    if (ret < -0.15) return { status: "loss", actual_return_pct: ret };
    return { status: "flat", actual_return_pct: ret };
  }

  // Bearish prediction (profit when price falls)
  const stopPrice = entry * (1 + pred.stop_loss_pct / 100);
  const targetPrice = entry * (1 - pred.target_pct / 100);
  const hitStop = bar.high >= stopPrice;
  const hitTarget = bar.low <= targetPrice;

  if (hitStop && hitTarget) {
    if (bar.open <= targetPrice) {
      return { status: "target_hit", actual_return_pct: round2(((entry - bar.open) / entry) * 100) };
    }
    return { status: "sl_hit", actual_return_pct: round2(-pred.stop_loss_pct) };
  }
  if (hitTarget) {
    return { status: "target_hit", actual_return_pct: round2(pred.target_pct) };
  }
  if (hitStop) {
    return { status: "sl_hit", actual_return_pct: round2(-pred.stop_loss_pct) };
  }

  const ret = round2(((entry - bar.close) / entry) * 100);
  if (ret > 0.15) return { status: "win", actual_return_pct: ret };
  if (ret < -0.15) return { status: "loss", actual_return_pct: ret };
  return { status: "flat", actual_return_pct: ret };
}

export async function savePredictions(items: SavePredictionInput[], targetDate?: string): Promise<void> {
  try {
    await ensureTables();
    const resolvedTarget = targetDate || items[0]?.target_date;
    if (resolvedTarget) {
      // Replace still-pending predictions for the same target_date so the ledger matches the active scan
      await run(
        "DELETE FROM next_day_predictions WHERE target_date = ? AND status = 'pending'",
        [resolvedTarget]
      );
    }
    if (!items.length) return;
    for (const item of items) {
      if (!item.entry_price || item.entry_price <= 0) continue;
      await run(
        `INSERT INTO next_day_predictions (
          target_date, data_from_date, symbol, direction, conviction,
          entry_price, stop_loss_pct, target_pct, expected_mid_pct,
          confidence, model_source, factors_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        ON CONFLICT(target_date, symbol, direction) DO UPDATE SET
          conviction = excluded.conviction,
          entry_price = excluded.entry_price,
          stop_loss_pct = excluded.stop_loss_pct,
          target_pct = excluded.target_pct,
          expected_mid_pct = excluded.expected_mid_pct,
          confidence = excluded.confidence,
          model_source = excluded.model_source,
          factors_json = excluded.factors_json
        WHERE next_day_predictions.status = 'pending'`,
        [
          item.target_date,
          item.data_from_date,
          item.symbol.toUpperCase(),
          item.direction,
          item.conviction,
          item.entry_price,
          item.stop_loss_pct,
          item.target_pct,
          item.expected_mid_pct,
          item.confidence,
          item.model_source,
          JSON.stringify(item.factors),
        ]
      );
    }
  } catch (err) {
    console.warn("[next-day-tracker] Failed to save predictions:", (err as Error).message);
  }
}

export async function gradePendingPredictions(): Promise<number> {
  try {
    await ensureTables();
    // Clean up invalid rows where target_date <= data_from_date (caused by earlier IST offset bug)
    await run("DELETE FROM next_day_predictions WHERE target_date <= data_from_date");

    const today = todayIST();
    const nowIstHour = new Date(Date.now() + 19800 * 1000).getUTCHours();
    // Only grade today's target_date after market close (16:00 IST); always grade past dates.
    const pending = await all<PredictionRecord>(
      nowIstHour >= 16
        ? "SELECT * FROM next_day_predictions WHERE status = 'pending' AND target_date <= ? AND target_date > data_from_date ORDER BY target_date DESC LIMIT 50"
        : "SELECT * FROM next_day_predictions WHERE status = 'pending' AND target_date < ? AND target_date > data_from_date ORDER BY target_date DESC LIMIT 50",
      [today]
    );
    if (!pending.length) return 0;

    const symbols = Array.from(new Set(pending.map((p) => p.symbol)));
    const candleMap = new Map<string, Candle[]>();
    const provider = getProvider();

    for (let i = 0; i < symbols.length; i += 5) {
      const batch = symbols.slice(i, i + 5);
      const fetched = await Promise.allSettled(
        batch.map(async (sym) => ({ sym, candles: await provider.getOHLC(sym, "1mo") }))
      );
      for (const r of fetched) {
        if (r.status === "fulfilled") candleMap.set(r.value.sym, r.value.candles);
      }
    }

    let graded = 0;
    const nowIso = new Date().toISOString();
    for (const pred of pending) {
      const candles = candleMap.get(pred.symbol);
      if (!candles?.length) continue;

      const bar = candles.find((c) => {
        const d = candleDateIST(c.time);
        return d === pred.target_date && d > pred.data_from_date;
      });
      if (!bar) {
        // Mark very old (>7 days) missing dates as ungraded so they don't clog the queue
        const ageDays = (Date.now() - new Date(pred.target_date + "T00:00:00Z").getTime()) / 86_400_000;
        if (ageDays > 7) {
          await run(
            "UPDATE next_day_predictions SET status = 'ungraded', graded_at = ? WHERE id = ?",
            [nowIso, pred.id]
          );
        }
        continue;
      }

      const outcome = gradeBarOutcome(pred, bar);
      await run(
        `UPDATE next_day_predictions SET
          status = ?, actual_open = ?, actual_high = ?, actual_low = ?,
          actual_close = ?, actual_return_pct = ?, graded_at = ?
        WHERE id = ?`,
        [
          outcome.status,
          bar.open,
          bar.high,
          bar.low,
          bar.close,
          outcome.actual_return_pct,
          nowIso,
          pred.id,
        ]
      );
      graded++;
    }
    return graded;
  } catch (err) {
    console.warn("[next-day-tracker] Failed to grade pending predictions:", (err as Error).message);
    return 0;
  }
}

export function computeAccuracySummary(rows: PredictionRecord[]): AccuracyStats {
  const graded = rows.filter((r) => ["target_hit", "sl_hit", "win", "loss", "flat"].includes(r.status));
  const pendingCount = rows.filter((r) => r.status === "pending").length;
  const targetHits = graded.filter((r) => r.status === "target_hit").length;
  const slHits = graded.filter((r) => r.status === "sl_hit").length;
  const wins = graded.filter((r) => r.status === "target_hit" || r.status === "win").length;
  const losses = graded.filter((r) => r.status === "sl_hit" || r.status === "loss").length;
  const flatCount = graded.filter((r) => r.status === "flat").length;

  const decided = wins + losses;
  const winRate = decided > 0 ? Math.round((wins / decided) * 1000) / 10 : null;
  const returns = graded
    .map((r) => r.actual_return_pct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgReturn = returns.length > 0
    ? Math.round((returns.reduce((s, v) => s + v, 0) / returns.length) * 100) / 100
    : null;

  return {
    total_predictions: rows.length,
    graded_count: graded.length,
    pending_count: pendingCount,
    wins,
    losses,
    flat_count: flatCount,
    target_hits: targetHits,
    sl_hits: slHits,
    win_rate_pct: winRate,
    avg_return_pct: avgReturn,
    recent_predictions: rows.slice(0, 25),
  };
}

export async function getAccuracyStats(): Promise<AccuracyStats> {
  try {
    await ensureTables();
    const rows = await all<PredictionRecord>(
      "SELECT * FROM next_day_predictions ORDER BY target_date DESC, id DESC LIMIT 200"
    );
    return computeAccuracySummary(rows);
  } catch (err) {
    console.warn("[next-day-tracker] Failed to load accuracy stats:", (err as Error).message);
    return computeAccuracySummary([]);
  }
}
