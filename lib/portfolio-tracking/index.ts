import { getAllPositions, type PortfolioPosition } from "../transactions";
import { computeScoring } from "../scoring";
import { getProvider } from "../data-providers";
import { all } from "../db";
import { cached } from "../cache";
import { getMetadata } from "../watchlist-manager";
import type { WatchlistMetadata } from "../watchlist-manager/types";

export interface TrackedStock {
  ticker: string;
  exchange: string;
  ltp: number;
  change_pct: number;
  health_score: number;
  call: "Buy" | "Hold" | "Sell";
  confidence: number;
  sector: string | null;
  priority: "high" | "medium" | "low";
  folder: string;
  tags: string[];
  in_portfolio: boolean;
  // Portfolio-only fields
  quantity?: number;
  avg_cost?: number;
  invested?: number;
  current_value?: number;
  pnl_pct?: number;
  pnl_abs?: number;
}

export async function computeHealthScore(ticker: string): Promise<number> {
  try {
    const result = await computeScoring(ticker);
    const medium = result.horizons.medium;

    // Weighted average: recommendation 0.4, technical trend 0.3, fundamental 0.2, sentiment 0.1
    const recScore = medium.combined_score;
    const trendScore = result.technical_details.trend_score;
    const fundScore = result.factors.fundamental.score;
    const sentScore = result.factors.sentiment.score;

    return Math.round(
      recScore * 0.4 +
      trendScore * 0.3 +
      fundScore * 0.2 +
      sentScore * 0.1
    );
  } catch {
    return 50;
  }
}

function priorityFromMeta(meta: WatchlistMetadata | null): "high" | "medium" | "low" {
  if (!meta) return "medium";
  if (meta.priority >= 2) return "high";
  if (meta.priority <= 0) return "low";
  return "medium";
}

export async function getTrackedStocks(userId = ""): Promise<{ holdings: TrackedStock[]; watchlist: TrackedStock[] }> {
  const provider = getProvider();

  // Get portfolio positions
  const positions = await getAllPositions(userId);
  const positionMap = new Map<string, PortfolioPosition>();
  for (const p of positions) {
    if (p.quantity > 0) positionMap.set(p.ticker, p);
  }

  // Get watchlist items (stocks only)
  let watchlistSymbols: string[] = [];
  try {
    const rows = await all<{ symbol: string; kind: string }>(
      "SELECT symbol, kind FROM fin_watchlist WHERE kind = 'stock' AND user_id = ?",
      [userId]
    );
    watchlistSymbols = rows.map(r => r.symbol);
  } catch { /* table may not exist */ }

  // Combine all unique tickers
  const allTickers = new Set<string>();
  for (const t of positionMap.keys()) allTickers.add(t);
  for (const t of watchlistSymbols) allTickers.add(t);

  // Fetch quotes and scoring in parallel per ticker
  const holdings: TrackedStock[] = [];
  const watchlist: TrackedStock[] = [];

  await Promise.allSettled(
    [...allTickers].map(async (ticker) => {
      try {
        const [quote, scoring, meta] = await Promise.all([
          provider.getQuote(ticker).catch(() => null),
          cached(`pt_scoring_${ticker}`, 300_000, () => computeScoring(ticker)).catch(() => null),
          getMetadata(ticker).catch(() => null),
        ]);

        const medium = scoring?.horizons?.medium;
        const healthScore = scoring
          ? Math.round(
              (medium?.combined_score ?? 50) * 0.4 +
              (scoring.technical_details?.trend_score ?? 50) * 0.3 +
              (scoring.factors?.fundamental?.score ?? 50) * 0.2 +
              (scoring.factors?.sentiment?.score ?? 50) * 0.1
            )
          : 50;

        const position = positionMap.get(ticker);
        const ltp = quote?.ltp ?? 0;

        const stock: TrackedStock = {
          ticker,
          exchange: position?.exchange ?? "NSE",
          ltp,
          change_pct: quote?.change_pct ?? 0,
          health_score: healthScore,
          call: medium?.call ?? "Hold",
          confidence: medium?.confidence ?? 0,
          sector: (scoring as any)?.sector ?? null,
          priority: priorityFromMeta(meta),
          folder: "",
          tags: meta?.tags ?? [],
          in_portfolio: !!position,
        };

        if (position) {
          stock.quantity = position.quantity;
          stock.avg_cost = position.avg_cost;
          stock.invested = position.invested;
          stock.current_value = ltp * position.quantity;
          stock.pnl_abs = stock.current_value - position.invested;
          stock.pnl_pct = position.invested > 0
            ? ((stock.current_value - position.invested) / position.invested) * 100
            : 0;
          holdings.push(stock);
        }

        if (watchlistSymbols.includes(ticker) && !position) {
          watchlist.push(stock);
        }
      } catch { /* skip failed ticker */ }
    })
  );

  // Sort holdings by P&L % desc, watchlist by health score desc
  holdings.sort((a, b) => (b.pnl_pct ?? 0) - (a.pnl_pct ?? 0));
  watchlist.sort((a, b) => b.health_score - a.health_score);

  return { holdings, watchlist };
}
