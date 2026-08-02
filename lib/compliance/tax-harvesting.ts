import { all } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getAllPositions } from "@/lib/transactions";
import { getProvider } from "@/lib/data-providers";
import type { Transaction } from "@/lib/types";

export interface HarvestOpportunity {
  ticker: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  unrealizedLoss: number;
  lossPct: number;
  category: "minor" | "moderate" | "severe";
  estimatedTaxSavings: number;
  washSaleRisk: boolean;
  washSaleDetail?: string;
}

export interface TaxHarvestingResult {
  opportunities: HarvestOpportunity[];
  totalUnrealizedLoss: number;
  estimatedTaxSavings: number;
  summary: { minor: number; moderate: number; severe: number };
}

const STCG_TAX_RATE = 0.20;
const LTCG_TAX_RATE = 0.125;

export async function checkWashSale(
  ticker: string,
  sellDate: string,
  daysThreshold = 30
): Promise<{ isWashSale: boolean; detail?: string }> {
  await ensureTables();
  const d = new Date(sellDate);
  const before = new Date(d.getTime() - daysThreshold * 86400000)
    .toISOString()
    .slice(0, 10);
  const after = new Date(d.getTime() + daysThreshold * 86400000)
    .toISOString()
    .slice(0, 10);

  const buys = await all<Transaction>(
    `SELECT * FROM transactions
     WHERE ticker = ? AND type = 'BUY' AND date >= ? AND date <= ?`,
    [ticker, before, after]
  );

  if (buys.length > 0) {
    return {
      isWashSale: true,
      detail: `${buys.length} buy transaction(s) within ${daysThreshold} days of sell date`,
    };
  }
  return { isWashSale: false };
}

export async function identifyLosses(): Promise<TaxHarvestingResult> {
  await ensureTables();
  const positions = await getAllPositions();
  const active = positions.filter((p) => p.quantity > 0);
  const provider = getProvider();

  const opportunities: HarvestOpportunity[] = [];

  for (const pos of active) {
    let currentPrice: number;
    try {
      const quote = await provider.getQuote(pos.ticker);
      currentPrice = quote.ltp;
    } catch {
      continue;
    }

    const currentValue = currentPrice * pos.quantity;
    const invested = pos.avg_cost * pos.quantity;
    const unrealizedLoss = currentValue - invested;

    if (unrealizedLoss >= 0) continue;

    const lossPct = (unrealizedLoss / invested) * 100;
    let category: "minor" | "moderate" | "severe" = "minor";
    if (lossPct <= -20) category = "severe";
    else if (lossPct <= -10) category = "moderate";

    const estimatedSavings =
      Math.abs(unrealizedLoss) * STCG_TAX_RATE;

    const today = new Date().toISOString().slice(0, 10);
    const { isWashSale, detail } = await checkWashSale(pos.ticker, today);

    opportunities.push({
      ticker: pos.ticker,
      quantity: pos.quantity,
      avgCost: pos.avg_cost,
      currentPrice,
      unrealizedLoss: Math.round(unrealizedLoss * 100) / 100,
      lossPct: Math.round(lossPct * 100) / 100,
      category,
      estimatedTaxSavings: Math.round(estimatedSavings * 100) / 100,
      washSaleRisk: isWashSale,
      washSaleDetail: detail,
    });
  }

  opportunities.sort((a, b) => a.unrealizedLoss - b.unrealizedLoss);

  const summary = {
    minor: opportunities.filter((o) => o.category === "minor").length,
    moderate: opportunities.filter((o) => o.category === "moderate").length,
    severe: opportunities.filter((o) => o.category === "severe").length,
  };

  return {
    opportunities,
    totalUnrealizedLoss: Math.round(
      opportunities.reduce((s, o) => s + o.unrealizedLoss, 0) * 100
    ) / 100,
    estimatedTaxSavings: Math.round(
      opportunities.reduce((s, o) => s + o.estimatedTaxSavings, 0) * 100
    ) / 100,
    summary,
  };
}
