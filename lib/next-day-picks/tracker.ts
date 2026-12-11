import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import { parseTimestampMs } from "../format";
import { getProvider } from "../data-providers";
import type { Candle } from "../data-providers/types";
import type { AINextDayReport } from "./ai-picks";

export type PredictionStatus =
  | "pending"
  | "active"
  | "partial_hit"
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
  active_count: number;
  wins: number;
  losses: number;
  flat_count: number;
  target_hits: number;
  partial_hits: number;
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

/** Current IST clock components (hours, minutes, dateIso). */
export function currentISTClock(): { iso: string; hours: number; minutes: number } {
  const d = new Date(Date.now() + 19800 * 1000);
  return {
    iso: d.toISOString().slice(0, 10),
    hours: d.getUTCHours(),
    minutes: d.getUTCMinutes(),
  };
}

/**
 * Pure outcome grader for a single prediction against a session's OHLC candle (intraday or EOD).
 * - target_hit: full target reached
 * - sl_hit: stop-loss breached (conservative tie-breaker if both touched unless open gapped past target)
 * - partial_hit: moved >= 50% of the way to target without breaching stop-loss
 * - live mode (isLiveSession = true): returns `active` if still between SL and partial target
 * - EOD mode (isLiveSession = false): returns `win` / `loss` / `flat` on close if neither SL nor target hit
 */
export function gradeBarOutcome(
  pred: {
    direction: "bullish" | "bearish";
    entry_price: number;
    stop_loss_pct: number;
    target_pct: number;
  },
  bar: Pick<Candle, "open" | "high" | "low" | "close">,
  isLiveSession = false
): { status: Exclude<PredictionStatus, "pending" | "ungraded">; actual_return_pct: number } {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const entry = pred.entry_price;
  if (!Number.isFinite(entry) || entry <= 0) {
    return { status: "flat", actual_return_pct: 0 };
  }

  if (pred.direction === "bullish") {
    const stopPrice = entry * (1 - pred.stop_loss_pct / 100);
    const targetPrice = entry * (1 + pred.target_pct / 100);
    const partialPrice = entry * (1 + (pred.target_pct * 0.5) / 100);
    const hitStop = bar.low <= stopPrice;
    const hitTarget = bar.high >= targetPrice;
    const hitPartial = bar.high >= partialPrice;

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
    if (hitPartial) {
      const bestMove = round2(((bar.high - entry) / entry) * 100);
      return { status: "partial_hit", actual_return_pct: ret > 0 ? ret : bestMove };
    }
    if (isLiveSession) {
      return { status: "active", actual_return_pct: ret };
    }
    if (ret > 0.15) return { status: "win", actual_return_pct: ret };
    if (ret < -0.15) return { status: "loss", actual_return_pct: ret };
    return { status: "flat", actual_return_pct: ret };
  }

  // Bearish prediction (profit when price falls)
  const stopPrice = entry * (1 + pred.stop_loss_pct / 100);
  const targetPrice = entry * (1 - pred.target_pct / 100);
  const partialPrice = entry * (1 - (pred.target_pct * 0.5) / 100);
  const hitStop = bar.high >= stopPrice;
  const hitTarget = bar.low <= targetPrice;
  const hitPartial = bar.low <= partialPrice;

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
  if (hitPartial) {
    const bestMove = round2(((entry - bar.low) / entry) * 100);
    return { status: "partial_hit", actual_return_pct: ret > 0 ? ret : bestMove };
  }
  if (isLiveSession) {
    return { status: "active", actual_return_pct: ret };
  }
  if (ret > 0.15) return { status: "win", actual_return_pct: ret };
  if (ret < -0.15) return { status: "loss", actual_return_pct: ret };
  return { status: "flat", actual_return_pct: ret };
}

export async function getLockedReport(targetDate: string, scope: string): Promise<{
  report: AINextDayReport;
  locked: boolean;
  locked_at: string;
} | null> {
  try {
    await ensureTables();
    const row = await one<{ report_json: string; locked: number; locked_at: string }>(
      "SELECT report_json, locked, locked_at FROM next_day_reports WHERE target_date = ? AND scope = ?",
      [targetDate, scope]
    );
    if (!row) return null;
    const report = JSON.parse(row.report_json) as AINextDayReport;
    return {
      report,
      locked: row.locked === 1,
      locked_at: row.locked_at,
    };
  } catch {
    return null;
  }
}

export function isFinalizedAfter7PM(lockedAt: string | null | undefined, istDate: string): boolean {
  const lockedMs = parseTimestampMs(lockedAt);
  if (!Number.isFinite(lockedMs)) return false;
  const sevenPmUtc = Date.parse(`${istDate}T13:30:00Z`);
  return Number.isFinite(sevenPmUtc) && lockedMs >= sevenPmUtc;
}

export async function getLatestLockedReport(scope: string): Promise<{
  report: AINextDayReport;
  locked: boolean;
  locked_at: string;
} | null> {
  try {
    await ensureTables();
    const row = await one<{ report_json: string; locked: number; locked_at: string }>(
      "SELECT report_json, locked, locked_at FROM next_day_reports WHERE scope = ? ORDER BY target_date DESC LIMIT 1",
      [scope]
    );
    if (!row) return null;
    const report = JSON.parse(row.report_json) as AINextDayReport;
    return {
      report,
      locked: row.locked === 1,
      locked_at: row.locked_at,
    };
  } catch {
    return null;
  }
}

export async function saveLockedReport(
  report: AINextDayReport,
  scope: string,
  locked = true
): Promise<void> {
  try {
    await ensureTables();
    const cleanReport: AINextDayReport = { ...report, accuracy: undefined };
    await run(
      `INSERT INTO next_day_reports (target_date, scope, data_from_date, report_json, locked, locked_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(target_date, scope) DO UPDATE SET
         data_from_date = excluded.data_from_date,
         report_json = excluded.report_json,
         locked = excluded.locked,
         locked_at = CURRENT_TIMESTAMP`,
      [report.target_date, scope, report.data_from_date, JSON.stringify(cleanReport), locked ? 1 : 0]
    );
  } catch (err) {
    console.warn("[next-day-tracker] Failed to save locked report:", (err as Error).message);
  }
}

export async function savePredictions(items: SavePredictionInput[], targetDate?: string): Promise<void> {
  try {
    await ensureTables();
    const resolvedTarget = targetDate || items[0]?.target_date;
    if (resolvedTarget) {
      // Replace unfinalized rows for the same target_date (never overwrite already-hit/graded rows)
      await run(
        "DELETE FROM next_day_predictions WHERE target_date = ? AND status IN ('pending', 'active')",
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
        WHERE next_day_predictions.status IN ('pending', 'active')`,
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

/**
 * Updates live intraday statuses (active / partial_hit / target_hit / sl_hit) during market hours
 * AND finalizes EOD statuses (target_hit / partial_hit / sl_hit / win / loss / flat) after close.
 */
export async function gradePendingPredictions(): Promise<number> {
  try {
    await ensureTables();
    // Clean up invalid rows where target_date <= data_from_date (caused by earlier IST offset bug)
    await run("DELETE FROM next_day_predictions WHERE target_date <= data_from_date");

    const { iso: today, hours, minutes } = currentISTClock();
    const isMarketOpenOrPast = hours > 9 || (hours === 9 && minutes >= 15);
    const isAfterClose = hours > 15 || (hours === 15 && minutes >= 35);

    // Rows that still need either live intraday tracking (today) or final EOD grading (past dates / after close)
    const rowsToCheck = await all<PredictionRecord>(
      isMarketOpenOrPast
        ? "SELECT * FROM next_day_predictions WHERE status IN ('pending', 'active', 'partial_hit') AND target_date <= ? AND target_date > data_from_date ORDER BY target_date DESC LIMIT 60"
        : "SELECT * FROM next_day_predictions WHERE status IN ('pending', 'active', 'partial_hit') AND target_date < ? AND target_date > data_from_date ORDER BY target_date DESC LIMIT 60",
      [today]
    );
    if (!rowsToCheck.length) return 0;

    const symbols = Array.from(new Set(rowsToCheck.map((p) => p.symbol)));
    const candleMap = new Map<string, Candle[]>();
    const liveQuoteMap = new Map<string, Pick<Candle, "open" | "high" | "low" | "close">>();
    const provider = getProvider();

    const needsLiveQuotes = rowsToCheck.some(r => r.target_date === today && isMarketOpenOrPast && !isAfterClose);

    for (let i = 0; i < symbols.length; i += 6) {
      const batch = symbols.slice(i, i + 6);
      await Promise.allSettled(
        batch.map(async (sym) => {
          const [candles, quote] = await Promise.all([
            provider.getOHLC(sym, "1mo").catch(() => []),
            needsLiveQuotes ? provider.getQuote(sym).catch(() => null) : Promise.resolve(null),
          ]);
          if (candles.length) candleMap.set(sym, candles);
          if (quote && quote.ltp > 0) {
            liveQuoteMap.set(sym, {
              open: quote.open || quote.ltp,
              high: quote.day_high || quote.ltp,
              low: quote.day_low || quote.ltp,
              close: quote.ltp,
            });
          }
        })
      );
    }

    let updated = 0;
    const nowIso = new Date().toISOString();
    for (const pred of rowsToCheck) {
      const isTodayLive = pred.target_date === today && !isAfterClose;
      let bar: Pick<Candle, "open" | "high" | "low" | "close"> | undefined;

      if (isTodayLive) {
        bar = liveQuoteMap.get(pred.symbol);
        if (!bar) {
          const candles = candleMap.get(pred.symbol);
          bar = candles?.find((c) => candleDateIST(c.time) === pred.target_date);
        }
      } else {
        const candles = candleMap.get(pred.symbol);
        bar = candles?.find((c) => {
          const d = candleDateIST(c.time);
          return d === pred.target_date && d > pred.data_from_date;
        });
        if (!bar && pred.target_date === today && isAfterClose) {
          bar = liveQuoteMap.get(pred.symbol);
        }
      }

      if (!bar) {
        const ageDays = (Date.now() - new Date(pred.target_date + "T00:00:00Z").getTime()) / 86_400_000;
        if (ageDays > 7 && pred.status === "pending") {
          await run(
            "UPDATE next_day_predictions SET status = 'ungraded', graded_at = ? WHERE id = ?",
            [nowIso, pred.id]
          );
        }
        continue;
      }

      const outcome = gradeBarOutcome(pred, bar, isTodayLive);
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
      updated++;
    }
    return updated;
  } catch (err) {
    console.warn("[next-day-tracker] Failed to grade predictions:", (err as Error).message);
    return 0;
  }
}

export function computeAccuracySummary(rows: PredictionRecord[]): AccuracyStats {
  const finalized = rows.filter((r) =>
    ["target_hit", "partial_hit", "sl_hit", "win", "loss", "flat"].includes(r.status)
  );
  const pendingCount = rows.filter((r) => r.status === "pending").length;
  const activeCount = rows.filter((r) => r.status === "active").length;
  const targetHits = finalized.filter((r) => r.status === "target_hit").length;
  const partialHits = finalized.filter((r) => r.status === "partial_hit").length;
  const slHits = finalized.filter((r) => r.status === "sl_hit").length;
  const wins = finalized.filter((r) =>
    r.status === "target_hit" || r.status === "partial_hit" || r.status === "win"
  ).length;
  const losses = finalized.filter((r) => r.status === "sl_hit" || r.status === "loss").length;
  const flatCount = finalized.filter((r) => r.status === "flat").length;

  const decided = wins + losses;
  const winRate = decided > 0 ? Math.round((wins / decided) * 1000) / 10 : null;
  const returns = finalized
    .map((r) => r.actual_return_pct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgReturn = returns.length > 0
    ? Math.round((returns.reduce((s, v) => s + v, 0) / returns.length) * 100) / 100
    : null;

  return {
    total_predictions: rows.length,
    graded_count: finalized.length,
    pending_count: pendingCount,
    active_count: activeCount,
    wins,
    losses,
    flat_count: flatCount,
    target_hits: targetHits,
    partial_hits: partialHits,
    sl_hits: slHits,
    win_rate_pct: winRate,
    avg_return_pct: avgReturn,
    recent_predictions: rows.slice(0, 30),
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

export async function getPredictionsForDate(targetDate: string): Promise<PredictionRecord[]> {
  try {
    await ensureTables();
    return await all<PredictionRecord>(
      "SELECT * FROM next_day_predictions WHERE target_date = ?",
      [targetDate]
    );
  } catch {
    return [];
  }
}
