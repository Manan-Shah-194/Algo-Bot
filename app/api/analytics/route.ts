import { NextResponse } from "next/server";
import { all } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getAllPositions, getTransactions, xirr } from "@/lib/transactions";
import { getProvider } from "@/lib/data-providers";
import type { Transaction } from "@/lib/types";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const authError = await requireApproved(); if (authError) return authError;
  await ensureTables();

  const [txPositions, allTxs, snapshots, holdingsRows] = await Promise.all([
    getAllPositions(),
    getTransactions(undefined, 5000),
    all<{ date: string; invested: number; current: number; pnl: number; nifty: number | null }>(
      "SELECT date, invested, current, pnl, nifty FROM portfolio_snapshots ORDER BY date ASC"
    ),
    all<{ id: number; ticker: string; exchange: string; quantity: number; avg_buy_price: number }>(
      "SELECT id, ticker, exchange, quantity, avg_buy_price FROM holdings WHERE quantity > 0"
    ),
  ]);

  // Merge: use transaction-based positions if available, otherwise fall back to holdings table
  const txTickers = new Set(txPositions.filter(p => p.quantity > 0).map(p => p.ticker));
  const holdingPositions = holdingsRows
    .filter(h => !txTickers.has(h.ticker))
    .map(h => ({
      ticker: h.ticker,
      exchange: h.exchange,
      quantity: h.quantity,
      avg_cost: h.avg_buy_price,
      invested: h.avg_buy_price * h.quantity,
      realized_pnl: 0,
      dividend_income: 0,
      total_fees: 0,
    }));

  const positions = [...txPositions, ...holdingPositions];
  const activeTickers = positions.filter(p => p.quantity > 0).map(p => p.ticker);
  const quotes: Record<string, { ltp: number; name: string; change_pct: number }> = {};
  const sectors: Record<string, string> = {};

  const provider = getProvider();
  await Promise.allSettled(
    activeTickers.map(async (t) => {
      try { quotes[t] = await provider.getQuote(t); } catch {}
    })
  );
  await Promise.allSettled(
    activeTickers.map(async (t) => {
      try {
        const f = await provider.getFundamentals(t);
        if (f.sector) sectors[t] = f.sector;
      } catch {}
    })
  );

  let totalInvested = 0;
  let totalCurrent = 0;
  let realizedPnl = 0;
  let dividendIncome = 0;
  const positionValues: { ticker: string; value: number }[] = [];

  for (const p of positions) {
    realizedPnl += p.realized_pnl;
    dividendIncome += p.dividend_income;
    if (p.quantity > 0) {
      totalInvested += p.invested;
      const ltp = quotes[p.ticker]?.ltp ?? p.avg_cost;
      const value = ltp * p.quantity;
      totalCurrent += value;
      positionValues.push({ ticker: p.ticker, value });
    }
  }

  const unrealizedPnl = totalCurrent - totalInvested;
  const totalReturn = unrealizedPnl + realizedPnl + dividendIncome;
  const totalReturnPct = totalInvested > 0 ? (totalReturn / totalInvested) * 100 : 0;

  function safe(v: number | null): number | null {
    return v != null && isFinite(v) ? v : null;
  }

  // XIRR
  let xirrVal: number | null = null;
  if (allTxs.length >= 1 && totalCurrent > 0) {
    const cashflows: { date: Date; amount: number }[] = [];
    for (const tx of allTxs) {
      if (tx.type === "BUY") cashflows.push({ date: new Date(tx.date), amount: -(tx.price * tx.quantity + tx.fees) });
      else if (tx.type === "SELL") cashflows.push({ date: new Date(tx.date), amount: tx.price * tx.quantity - tx.fees });
      else if (tx.type === "DIVIDEND") cashflows.push({ date: new Date(tx.date), amount: tx.price * tx.quantity });
    }
    if (totalCurrent > 0) {
      cashflows.push({ date: new Date(), amount: totalCurrent });
    }
    cashflows.sort((a, b) => a.date.getTime() - b.date.getTime());
    xirrVal = xirr(cashflows);
  }

  // Max drawdown from snapshots
  let maxDrawdown = 0;
  if (snapshots.length >= 2) {
    let peak = snapshots[0].current;
    for (const s of snapshots) {
      if (s.current > peak) peak = s.current;
      const dd = peak > 0 ? (peak - s.current) / peak : 0;
      if (dd > maxDrawdown) maxDrawdown = dd;
    }
  }

  // Volatility from snapshots
  let volatility: number | null = null;
  let sharpe: number | null = null;
  if (snapshots.length >= 10) {
    const returns: number[] = [];
    for (let i = 1; i < snapshots.length; i++) {
      const prev = snapshots[i - 1].current;
      if (prev > 0) returns.push(snapshots[i].current / prev - 1);
    }
    if (returns.length >= 5) {
      const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
      const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / returns.length;
      const dailyVol = Math.sqrt(variance);
      volatility = dailyVol * Math.sqrt(252);
      const riskFreeDaily = 0.065 / 252;
      const excessReturn = mean - riskFreeDaily;
      sharpe = dailyVol > 0 ? (excessReturn / dailyVol) * Math.sqrt(252) : null;
    }
  }

  // Portfolio beta from snapshots vs nifty
  let portfolioBeta: number | null = null;
  if (snapshots.length >= 10) {
    const portReturns: number[] = [];
    const niftyReturns: number[] = [];
    for (let i = 1; i < snapshots.length; i++) {
      const prevP = snapshots[i - 1].current;
      const prevN = snapshots[i - 1].nifty;
      const currN = snapshots[i].nifty;
      if (prevP > 0 && prevN != null && prevN > 0 && currN != null) {
        portReturns.push(snapshots[i].current / prevP - 1);
        niftyReturns.push(currN / prevN - 1);
      }
    }
    if (portReturns.length >= 5) {
      const meanP = portReturns.reduce((s, r) => s + r, 0) / portReturns.length;
      const meanN = niftyReturns.reduce((s, r) => s + r, 0) / niftyReturns.length;
      let cov = 0, varN = 0;
      for (let i = 0; i < portReturns.length; i++) {
        cov += (portReturns[i] - meanP) * (niftyReturns[i] - meanN);
        varN += (niftyReturns[i] - meanN) ** 2;
      }
      portfolioBeta = varN > 0 ? cov / varN : null;
    }
  }

  // NIFTY return
  let niftyReturn: number | null = null;
  if (snapshots.length >= 2) {
    const first = snapshots[0].nifty;
    const last = snapshots[snapshots.length - 1].nifty;
    if (first != null && first > 0 && last != null) {
      niftyReturn = ((last - first) / first) * 100;
    }
  }

  // Concentration
  const totalValue = positionValues.reduce((s, p) => s + p.value, 0);
  const sorted = [...positionValues].sort((a, b) => b.value - a.value);
  const largestPosition = sorted.length > 0 && totalValue > 0
    ? { ticker: sorted[0].ticker, pct: (sorted[0].value / totalValue) * 100 }
    : null;
  const top3Concentration = totalValue > 0
    ? (sorted.slice(0, 3).reduce((s, p) => s + p.value, 0) / totalValue) * 100
    : 0;

  // Sector allocation
  const sectorValues: Record<string, number> = {};
  for (const pv of positionValues) {
    const sector = sectors[pv.ticker] || "Unknown";
    sectorValues[sector] = (sectorValues[sector] || 0) + pv.value;
  }
  const sectorAllocation = Object.entries(sectorValues)
    .map(([sector, val]) => ({ sector, pct: totalValue > 0 ? (val / totalValue) * 100 : 0 }))
    .sort((a, b) => b.pct - a.pct);

  return NextResponse.json({
    positions,
    snapshots,
    quotes,
    totalInvested: safe(totalInvested) ?? 0,
    totalCurrent: safe(totalCurrent) ?? 0,
    unrealizedPnl: safe(unrealizedPnl) ?? 0,
    realizedPnl: safe(realizedPnl) ?? 0,
    dividendIncome: safe(dividendIncome) ?? 0,
    totalReturn: safe(totalReturn) ?? 0,
    totalReturnPct: safe(totalReturnPct) ?? 0,
    xirr: safe(xirrVal),
    maxDrawdown: safe(maxDrawdown) ?? 0,
    volatility: safe(volatility),
    sharpe: safe(sharpe),
    portfolioBeta: safe(portfolioBeta),
    largestPosition,
    top3Concentration: safe(top3Concentration) ?? 0,
    sectorAllocation,
    niftyReturn: safe(niftyReturn),
  });
}
