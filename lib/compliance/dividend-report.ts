import { all } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import type { Transaction } from "@/lib/types";

export interface DividendEntry {
  ticker: string;
  totalShares: number;
  dividendPerShare: number;
  totalDividend: number;
  transactions: { date: string; quantity: number; amount: number }[];
}

export interface DividendReport {
  fy: string;
  entries: DividendEntry[];
  totalDividendIncome: number;
  tdsDeducted: number;
  netDividend: number;
}

function fyRange(fy: number): { start: string; end: string } {
  return { start: `${fy - 1}-04-01`, end: `${fy}-03-31` };
}

export async function generateDividendReport(fy: number): Promise<DividendReport> {
  await ensureTables();
  const { start, end } = fyRange(fy);

  const txs = await all<Transaction>(
    `SELECT * FROM transactions
     WHERE type = 'DIVIDEND' AND date >= ? AND date <= ?
     ORDER BY ticker ASC, date ASC`,
    [start, end]
  );

  const byTicker = new Map<string, Transaction[]>();
  for (const tx of txs) {
    const list = byTicker.get(tx.ticker) || [];
    list.push(tx);
    byTicker.set(tx.ticker, list);
  }

  const entries: DividendEntry[] = [];

  for (const [ticker, list] of byTicker) {
    const transactions = list.map((tx) => ({
      date: tx.date,
      quantity: tx.quantity,
      amount: Math.round(tx.price * tx.quantity * 100) / 100,
    }));

    const totalDividend = transactions.reduce((s, t) => s + t.amount, 0);
    const totalShares = list.reduce((s, tx) => s + tx.quantity, 0);
    const dividendPerShare =
      totalShares > 0
        ? Math.round((totalDividend / totalShares) * 100) / 100
        : 0;

    entries.push({
      ticker,
      totalShares,
      dividendPerShare,
      totalDividend: Math.round(totalDividend * 100) / 100,
      transactions,
    });
  }

  const totalDividendIncome = Math.round(
    entries.reduce((s, e) => s + e.totalDividend, 0) * 100
  ) / 100;

  // TDS on dividend: 10% if total > Rs 5000
  const tdsDeducted =
    totalDividendIncome > 5000
      ? Math.round(totalDividendIncome * 0.1 * 100) / 100
      : 0;

  return {
    fy: `${fy - 1}-${String(fy).slice(2)}`,
    entries,
    totalDividendIncome,
    tdsDeducted,
    netDividend: Math.round((totalDividendIncome - tdsDeducted) * 100) / 100,
  };
}
