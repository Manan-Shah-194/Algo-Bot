import { all, one, run } from "./db";
import { ensureTables } from "./schema";
import type { Transaction, TransactionType } from "./types";

export interface PortfolioPosition {
  ticker: string;
  exchange: string;
  quantity: number;
  avg_cost: number;
  invested: number;
  realized_pnl: number;
  dividend_income: number;
  total_fees: number;
}

export async function getTransactions(ticker?: string, limit = 200): Promise<Transaction[]> {
  await ensureTables();
  if (ticker) {
    return all<Transaction>(
      "SELECT * FROM transactions WHERE ticker = ? ORDER BY date DESC, id DESC LIMIT ?",
      [ticker.toUpperCase(), limit]
    );
  }
  return all<Transaction>(
    "SELECT * FROM transactions ORDER BY date DESC, id DESC LIMIT ?",
    [limit]
  );
}

export async function addTransaction(tx: {
  ticker: string;
  exchange?: string;
  type: TransactionType;
  quantity: number;
  price: number;
  fees?: number;
  date: string;
  notes?: string;
}): Promise<{ ok: boolean; error?: string; id?: number }> {
  await ensureTables();
  const ticker = tx.ticker.toUpperCase().trim();
  const exchange = (tx.exchange || "NSE").toUpperCase().trim();

  if (tx.type === "SELL") {
    const pos = await getPosition(ticker);
    if (pos.quantity < tx.quantity) {
      return { ok: false, error: `Cannot sell ${tx.quantity} shares — only ${pos.quantity} held` };
    }
  }

  const rs = await run(
    `INSERT INTO transactions (ticker, exchange, type, quantity, price, fees, date, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [ticker, exchange, tx.type, tx.quantity, tx.price, tx.fees ?? 0, tx.date, tx.notes ?? null]
  );

  // Sync the holdings table to match transaction-derived position
  await syncHolding(ticker, exchange);

  return { ok: true, id: Number(rs.lastInsertRowid ?? 0) };
}

export async function deleteTransaction(id: number): Promise<{ ok: boolean; error?: string }> {
  await ensureTables();
  const tx = await one<Transaction>("SELECT * FROM transactions WHERE id = ?", [id]);
  if (!tx) return { ok: false, error: "Transaction not found" };

  await run("DELETE FROM transactions WHERE id = ?", [id]);
  await syncHolding(tx.ticker, tx.exchange);
  return { ok: true };
}

export async function getPosition(ticker: string): Promise<PortfolioPosition> {
  await ensureTables();
  const txs = await all<Transaction>(
    "SELECT * FROM transactions WHERE ticker = ? ORDER BY date ASC, id ASC",
    [ticker.toUpperCase()]
  );
  return computePosition(ticker.toUpperCase(), txs);
}

export async function getAllPositions(): Promise<PortfolioPosition[]> {
  await ensureTables();
  const txs = await all<Transaction>(
    "SELECT * FROM transactions ORDER BY date ASC, id ASC"
  );

  const byTicker = new Map<string, Transaction[]>();
  for (const tx of txs) {
    const list = byTicker.get(tx.ticker) || [];
    list.push(tx);
    byTicker.set(tx.ticker, list);
  }

  const positions: PortfolioPosition[] = [];
  for (const [ticker, list] of byTicker) {
    const pos = computePosition(ticker, list);
    positions.push(pos);
  }

  // Merge holdings that have no matching transactions (legacy or directly-added)
  const coveredTickers = new Set(byTicker.keys());
  const legacyHoldings = await all<{
    ticker: string; exchange: string; quantity: number; avg_buy_price: number;
  }>("SELECT ticker, exchange, quantity, avg_buy_price FROM holdings WHERE quantity > 0");

  for (const h of legacyHoldings) {
    if (coveredTickers.has(h.ticker)) continue;
    positions.push({
      ticker: h.ticker,
      exchange: h.exchange,
      quantity: h.quantity,
      avg_cost: h.avg_buy_price,
      invested: Math.round(h.quantity * h.avg_buy_price * 100) / 100,
      realized_pnl: 0,
      dividend_income: 0,
      total_fees: 0,
    });
  }

  return positions;
}

function computePosition(ticker: string, txs: Transaction[]): PortfolioPosition {
  const lots: { qty: number; price: number }[] = [];
  let realizedPnl = 0;
  let dividendIncome = 0;
  let totalFees = 0;
  let exchange = "NSE";

  for (const tx of txs) {
    totalFees += tx.fees;
    exchange = tx.exchange;

    if (tx.type === "BUY") {
      lots.push({ qty: tx.quantity, price: tx.price });
    } else if (tx.type === "SELL") {
      let remaining = tx.quantity;
      // FIFO sell
      while (remaining > 0 && lots.length > 0) {
        const lot = lots[0];
        const sold = Math.min(remaining, lot.qty);
        realizedPnl += (tx.price - lot.price) * sold;
        lot.qty -= sold;
        remaining -= sold;
        if (lot.qty <= 0) lots.shift();
      }
    } else if (tx.type === "DIVIDEND") {
      dividendIncome += tx.price * tx.quantity;
    }
  }

  const quantity = lots.reduce((s, l) => s + l.qty, 0);
  const invested = lots.reduce((s, l) => s + l.qty * l.price, 0);
  const avgCost = quantity > 0 ? invested / quantity : 0;

  return {
    ticker,
    exchange,
    quantity,
    avg_cost: Math.round(avgCost * 100) / 100,
    invested: Math.round(invested * 100) / 100,
    realized_pnl: Math.round(realizedPnl * 100) / 100,
    dividend_income: Math.round(dividendIncome * 100) / 100,
    total_fees: Math.round(totalFees * 100) / 100,
  };
}

async function syncHolding(ticker: string, exchange: string): Promise<void> {
  const pos = await getPosition(ticker);
  const existing = await one<{ id: number }>(
    "SELECT id FROM holdings WHERE ticker = ?",
    [ticker]
  );

  if (pos.quantity > 0) {
    if (existing) {
      await run(
        "UPDATE holdings SET quantity = ?, avg_buy_price = ? WHERE ticker = ?",
        [pos.quantity, pos.avg_cost, ticker]
      );
    } else {
      await run(
        "INSERT INTO holdings (ticker, exchange, quantity, avg_buy_price) VALUES (?, ?, ?, ?)",
        [ticker, exchange, pos.quantity, pos.avg_cost]
      );
    }
  } else {
    if (existing) {
      await run("DELETE FROM holdings WHERE ticker = ?", [ticker]);
    }
  }
}

export async function migrateHoldingsToTransactions(): Promise<number> {
  await ensureTables();
  const holdings = await all<{
    id: number; ticker: string; exchange: string;
    quantity: number; avg_buy_price: number; date_added: string;
  }>("SELECT * FROM holdings");

  let migrated = 0;
  for (const h of holdings) {
    const existingTx = await one<{ id: number }>(
      "SELECT id FROM transactions WHERE ticker = ? LIMIT 1",
      [h.ticker]
    );
    if (existingTx) continue;

    await run(
      `INSERT INTO transactions (ticker, exchange, type, quantity, price, fees, date, notes)
       VALUES (?, ?, 'BUY', ?, ?, 0, ?, 'Migrated from legacy holdings')`,
      [h.ticker, h.exchange, h.quantity, h.avg_buy_price, h.date_added || new Date().toISOString().slice(0, 10)]
    );
    migrated++;
  }
  return migrated;
}

// ── XIRR calculation ────────────────────────────────────────────────────────

export function xirr(cashflows: { date: Date; amount: number }[]): number | null {
  if (cashflows.length < 2) return null;

  const days = cashflows.map(cf => cf.date.getTime());
  const d0 = days[0];
  const years = days.map(d => (d - d0) / (365.25 * 86400000));

  function npv(rate: number): number {
    return cashflows.reduce((s, cf, i) => s + cf.amount / (1 + rate) ** years[i], 0);
  }

  function dnpv(rate: number): number {
    return cashflows.reduce((s, cf, i) => {
      const y = years[i];
      return s - y * cf.amount / (1 + rate) ** (y + 1);
    }, 0);
  }

  let rate = 0.1;
  for (let i = 0; i < 100; i++) {
    const f = npv(rate);
    const df = dnpv(rate);
    if (Math.abs(df) < 1e-10) break;
    const newRate = rate - f / df;
    if (Math.abs(newRate - rate) < 1e-8) return Math.round(newRate * 10000) / 10000;
    rate = newRate;
    if (rate < -0.99 || rate > 100) return null;
  }
  return isFinite(rate) ? Math.round(rate * 10000) / 10000 : null;
}
