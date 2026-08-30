import { all, one, run } from "./db";
import { ensureTables } from "./schema";
import { getProvider } from "./data-providers";

export interface Snapshot {
  id: number;
  date: string;
  invested: number;
  current: number;
  pnl: number;
  nifty: number | null;
  breakdown: string | null;
  created_at: string;
}

export function istToday(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function captureDailySnapshot(userId?: string): Promise<void> {
  try {
    await ensureTables();
    const today = istToday();
    const uid = userId || "";
    const existing = await one(
      "SELECT id FROM portfolio_snapshots WHERE date = ? AND user_id = ?",
      [today, uid]
    );
    if (existing) return;

    const holdings = await all<{ ticker: string; quantity: number; avg_buy_price: number }>(
      "SELECT ticker, quantity, avg_buy_price FROM holdings WHERE user_id = ?",
      [uid]
    );
    if (!holdings.length) return;

    const provider = getProvider();
    const tickers = [...new Set(holdings.map((h) => h.ticker))];
    const quotes: Record<string, number> = {};
    await Promise.allSettled(
      tickers.map(async (t) => {
        quotes[t] = (await provider.getQuote(t)).ltp;
      })
    );

    let invested = 0;
    let current = 0;
    const breakdown: Record<string, number> = {};
    for (const h of holdings) {
      invested += h.avg_buy_price * h.quantity;
      const ltp = quotes[h.ticker] ?? h.avg_buy_price;
      const value = ltp * h.quantity;
      current += value;
      breakdown[h.ticker] = (breakdown[h.ticker] ?? 0) + value;
    }

    let nifty: number | null = null;
    try {
      nifty = (await provider.getQuote("NIFTY")).ltp;
    } catch {
      // NIFTY quote is supplementary
    }

    await run(
      `INSERT OR IGNORE INTO portfolio_snapshots (date, invested, current, pnl, nifty, breakdown, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [today, invested, current, current - invested, nifty, JSON.stringify(breakdown), uid]
    );
  } catch (e) {
    console.error("snapshot capture failed:", e);
  }
}

export async function getSnapshots(userId?: string): Promise<Snapshot[]> {
  await ensureTables();
  const uid = userId || "";
  return all<Snapshot>("SELECT * FROM portfolio_snapshots WHERE user_id = ? ORDER BY date ASC", [uid]);
}
