import { all } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import type { Transaction } from "@/lib/types";

export interface GainEntry {
  ticker: string;
  buyDate: string;
  sellDate: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  fees: number;
  costBasis: number;
  saleValue: number;
  gain: number;
  holdingDays: number;
  type: "LTCG" | "STCG";
}

export interface CapitalGainsReport {
  fy: string;
  ltcg: GainEntry[];
  stcg: GainEntry[];
  totalLTCG: number;
  totalSTCG: number;
  netGain: number;
}

function daysBetween(a: string, b: string): number {
  return Math.floor(
    (new Date(b).getTime() - new Date(a).getTime()) / 86400000
  );
}

function fyRange(fy: number): { start: string; end: string } {
  return {
    start: `${fy - 1}-04-01`,
    end: `${fy}-03-31`,
  };
}

export async function computeCapitalGains(fy: number): Promise<CapitalGainsReport> {
  await ensureTables();
  const { start, end } = fyRange(fy);

  const txs = await all<Transaction>(
    "SELECT * FROM transactions ORDER BY date ASC, id ASC"
  );

  const lotsByTicker = new Map<
    string,
    { qty: number; price: number; date: string; fees: number }[]
  >();

  const ltcg: GainEntry[] = [];
  const stcg: GainEntry[] = [];

  for (const tx of txs) {
    if (tx.type === "DIVIDEND") continue;

    if (tx.type === "BUY") {
      const lots = lotsByTicker.get(tx.ticker) || [];
      lots.push({
        qty: tx.quantity,
        price: tx.price,
        date: tx.date,
        fees: tx.fees,
      });
      lotsByTicker.set(tx.ticker, lots);
      continue;
    }

    if (tx.type === "SELL") {
      if (tx.date < start || tx.date > end) {
        // Sell outside FY — still consume lots for FIFO accuracy
        const lots = lotsByTicker.get(tx.ticker) || [];
        let remaining = tx.quantity;
        while (remaining > 0 && lots.length > 0) {
          const lot = lots[0];
          const sold = Math.min(remaining, lot.qty);
          lot.qty -= sold;
          remaining -= sold;
          if (lot.qty <= 0) lots.shift();
        }
        continue;
      }

      const lots = lotsByTicker.get(tx.ticker) || [];
      let remaining = tx.quantity;
      const perUnitSellFee = tx.fees / tx.quantity;

      while (remaining > 0 && lots.length > 0) {
        const lot = lots[0];
        const sold = Math.min(remaining, lot.qty);
        const perUnitBuyFee = lot.fees / (lot.qty + sold === lot.qty ? lot.qty : lot.qty + sold);
        const buyFeeShare = (lot.fees / (lot.qty + sold)) * sold;
        const sellFeeShare = perUnitSellFee * sold;

        const costBasis = lot.price * sold + buyFeeShare;
        const saleValue = tx.price * sold - sellFeeShare;
        const gain = saleValue - costBasis;
        const holdingDays = daysBetween(lot.date, tx.date);
        const gainType = holdingDays > 365 ? "LTCG" : "STCG";

        const entry: GainEntry = {
          ticker: tx.ticker,
          buyDate: lot.date,
          sellDate: tx.date,
          quantity: sold,
          buyPrice: lot.price,
          sellPrice: tx.price,
          fees: Math.round((buyFeeShare + sellFeeShare) * 100) / 100,
          costBasis: Math.round(costBasis * 100) / 100,
          saleValue: Math.round(saleValue * 100) / 100,
          gain: Math.round(gain * 100) / 100,
          holdingDays,
          type: gainType,
        };

        if (gainType === "LTCG") ltcg.push(entry);
        else stcg.push(entry);

        lot.qty -= sold;
        remaining -= sold;
        if (lot.qty <= 0) lots.shift();
      }
    }
  }

  const totalLTCG = Math.round(ltcg.reduce((s, e) => s + e.gain, 0) * 100) / 100;
  const totalSTCG = Math.round(stcg.reduce((s, e) => s + e.gain, 0) * 100) / 100;

  return {
    fy: `${fy - 1}-${String(fy).slice(2)}`,
    ltcg,
    stcg,
    totalLTCG,
    totalSTCG,
    netGain: Math.round((totalLTCG + totalSTCG) * 100) / 100,
  };
}
