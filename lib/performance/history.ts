import { all } from "../db";
import { ensureTables } from "../schema";
import { cached } from "../cache";
import type { RecHistoryRow, PricePoint } from "./types";

const PRICE_HISTORY_TTL = 10 * 60 * 1000; // 10 minutes

export async function getAllRecHistory(
  tickers?: string[],
  horizon?: string,
  from?: string,
  to?: string
): Promise<RecHistoryRow[]> {
  await ensureTables();

  const conditions: string[] = [];
  const args: (string | number)[] = [];

  if (tickers?.length) {
    conditions.push(`ticker IN (${tickers.map(() => "?").join(",")})`);
    args.push(...tickers.map(t => t.toUpperCase()));
  }

  if (horizon) {
    conditions.push("horizon = ?");
    args.push(horizon);
  }

  if (from) {
    conditions.push("created_at >= ?");
    args.push(from);
  }

  if (to) {
    conditions.push("created_at <= ?");
    args.push(to);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  return all<RecHistoryRow>(
    `SELECT * FROM rec_history ${where} ORDER BY created_at ASC`,
    args
  );
}

export async function getDistinctTickers(): Promise<string[]> {
  await ensureTables();
  const rows = await all<{ ticker: string }>(
    "SELECT DISTINCT ticker FROM rec_history ORDER BY ticker"
  );
  return rows.map(r => r.ticker);
}

export async function getRecHistoryForTicker(
  ticker: string,
  horizon = "medium"
): Promise<RecHistoryRow[]> {
  await ensureTables();
  return all<RecHistoryRow>(
    "SELECT * FROM rec_history WHERE ticker = ? AND horizon = ? ORDER BY created_at ASC",
    [ticker.toUpperCase(), horizon]
  );
}

export async function fetchPriceHistory(symbol: string): Promise<PricePoint[]> {
  const { resolveYahoo } = await import("../markets");
  const ticker = resolveYahoo(symbol);
  return cached(`perf:price:${ticker}`, PRICE_HISTORY_TTL, () => fetchYahooDailyCloses(ticker));
}

export async function fetchNiftyHistory(): Promise<PricePoint[]> {
  return cached("perf:price:^NSEI", PRICE_HISTORY_TTL, () => fetchYahooDailyCloses("^NSEI"));
}

const YF_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
  Accept: "application/json",
};

async function fetchYahooDailyCloses(ticker: string): Promise<PricePoint[]> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1y`;
    const res = await fetch(url, { headers: YF_HEADERS, cache: "no-store" });
    if (!res.ok) return [];

    const json = await res.json();
    const result = json.chart?.result?.[0];
    if (!result) return [];

    const timestamps: number[] = result.timestamp ?? [];
    const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];

    const points: PricePoint[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (c == null) continue;
      points.push({
        date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
        close: c,
      });
    }
    return points;
  } catch (e) {
    console.error(`fetchYahooDailyCloses failed for ${ticker}:`, e);
    return [];
  }
}
