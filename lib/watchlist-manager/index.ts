import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import { getRecommendation } from "../recommend";
import { getProvider } from "../data-providers";
import { generateSmartAlerts } from "../smart-alerts";
import { cached } from "../cache";
import type {
  WatchlistStockAnalysis, WatchlistHealthScore, WatchlistSummary,
  WatchlistManagerResponse, WatchlistFolder, WatchlistMetadata,
  WatchlistCategory, WatchlistPriority,
} from "./types";

function safeJson<T>(val: any, fallback: T): T {
  if (!val) return fallback;
  try { return typeof val === "string" ? JSON.parse(val) : val; } catch { return fallback; }
}

function normalizeCall(call: string): "BUY" | "SELL" | "HOLD" {
  const upper = call.toUpperCase();
  if (upper === "BUY") return "BUY";
  if (upper === "SELL") return "SELL";
  return "HOLD";
}

export async function getWatchlistAnalysis(userId?: string): Promise<WatchlistManagerResponse> {
  const cacheKey = userId ? `watchlist_manager_${userId}` : "watchlist_manager_full";
  return cached(cacheKey, 120_000, async () => {
    await ensureTables();
    const symbols = userId
      ? await all<{ symbol: string }>("SELECT symbol FROM fin_watchlist WHERE kind = 'stock' AND user_id = ?", [userId])
      : await all<{ symbol: string }>("SELECT symbol FROM fin_watchlist WHERE kind = 'stock'");
    if (!symbols.length) return { stocks: [], summary: emptySummary(), folders: await getFolders() };

    const provider = getProvider();
    const stocks: WatchlistStockAnalysis[] = [];

    for (const { symbol } of symbols) {
      try {
        const [rec, quote, meta] = await Promise.all([
          getRecommendation(symbol).catch(() => null),
          provider.getQuote(symbol).catch(() => null),
          getMetadata(symbol),
        ]);

        const score = rec?.combined_score ?? 50;
        const action = normalizeCall(rec?.call ?? "Hold");
        const category = classifyCategory(score, rec);
        const priority = classifyPriority(score, action);

        stocks.push({
          symbol,
          name: quote?.name ?? symbol,
          price: quote?.ltp ?? 0,
          change_pct: quote?.change_pct ?? 0,
          recommendation: action,
          recommendation_score: score,
          category,
          priority,
          opportunities: buildOpportunities(score, action, quote),
          risks: buildRisks(score, action, quote),
          reasons_to_buy: action === "BUY" ? [`Score ${score}/100`, "Recommendation: Buy"] : [],
          reasons_to_sell: action === "SELL" ? [`Score ${score}/100`, "Recommendation: Sell"] : [],
          reasons_to_monitor: buildMonitorReasons(score, action),
          confidence_change: 0,
          sector: (rec as any)?.sector ?? "Unknown",
          tags: meta?.tags ?? [],
          folder_id: meta?.folder_id ?? null,
          notes: meta?.notes ?? "",
        });
      } catch { /* skip failed tickers */ }
    }

    stocks.sort((a, b) => b.recommendation_score - a.recommendation_score);

    const summary = buildSummary(stocks);
    const folders = await getFolders();

    return { stocks, summary, folders };
  });
}

export async function getFolders(): Promise<WatchlistFolder[]> {
  await ensureTables();
  return all<WatchlistFolder>("SELECT * FROM watchlist_folders ORDER BY name");
}

export async function createFolder(name: string, description = "", color: string | null = null): Promise<WatchlistFolder> {
  await ensureTables();
  const rs = await run("INSERT INTO watchlist_folders (name, description, color) VALUES (?, ?, ?)", [name, description, color]);
  return { id: Number(rs.lastInsertRowid), name, description, color, created_at: new Date().toISOString() };
}

export async function deleteFolder(id: number): Promise<void> {
  await ensureTables();
  await run("UPDATE watchlist_metadata SET folder_id = NULL WHERE folder_id = ?", [id]);
  await run("DELETE FROM watchlist_folders WHERE id = ?", [id]);
}

export async function getMetadata(symbol: string): Promise<WatchlistMetadata | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM watchlist_metadata WHERE symbol = ?", [symbol]);
  if (!row) return null;
  return { ...row, tags: safeJson(row.tags, []), alert_enabled: !!row.alert_enabled };
}

export async function updateMetadata(symbol: string, data: Partial<WatchlistMetadata>): Promise<void> {
  await ensureTables();
  const existing = await getMetadata(symbol);
  if (existing) {
    const tags = data.tags ? JSON.stringify(data.tags) : JSON.stringify(existing.tags);
    await run(
      `UPDATE watchlist_metadata SET folder_id = ?, tags = ?, notes = ?, priority = ?, added_reason = ?, target_price = ?, alert_enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE symbol = ?`,
      [data.folder_id ?? existing.folder_id, tags, data.notes ?? existing.notes, data.priority ?? existing.priority, data.added_reason ?? existing.added_reason, data.target_price ?? existing.target_price, data.alert_enabled ? 1 : 0, symbol]
    );
  } else {
    await run(
      `INSERT INTO watchlist_metadata (symbol, folder_id, tags, notes, priority, added_reason, target_price, alert_enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [symbol, data.folder_id ?? null, JSON.stringify(data.tags ?? []), data.notes ?? "", data.priority ?? 0, data.added_reason ?? "", data.target_price ?? null, data.alert_enabled ? 1 : 0]
    );
  }
}

function classifyCategory(score: number, rec: any): WatchlistCategory {
  if (score >= 75) return "momentum";
  if (score >= 65) return "growth";
  if (score <= 35) return "speculative";
  return "other";
}

function classifyPriority(score: number, action: string): WatchlistPriority {
  if (action === "BUY" && score >= 70) return "high";
  if (action === "BUY") return "medium";
  if (action === "SELL") return "low";
  return "none";
}

function buildOpportunities(score: number, action: string, quote: any): string[] {
  const ops: string[] = [];
  if (action === "BUY" && score >= 70) ops.push("Strong buy signal");
  if (quote?.change_pct && quote.change_pct < -3) ops.push("Dip buying opportunity");
  if (score >= 60 && score < 65) ops.push("Approaching buy zone");
  return ops;
}

function buildRisks(score: number, action: string, quote: any): string[] {
  const risks: string[] = [];
  if (action === "SELL") risks.push("Sell recommendation active");
  if (score <= 30) risks.push("Very weak score");
  if (quote?.change_pct && quote.change_pct < -5) risks.push("Sharp decline today");
  return risks;
}

function buildMonitorReasons(score: number, action: string): string[] {
  const reasons: string[] = [];
  if (score >= 55 && score < 65) reasons.push("Near buy threshold");
  if (action === "HOLD") reasons.push("Waiting for clear signal");
  return reasons;
}

function buildSummary(stocks: WatchlistStockAnalysis[]): WatchlistSummary {
  const total = stocks.length;
  const buy_rated = stocks.filter(s => s.recommendation === "BUY").length;
  const sell_rated = stocks.filter(s => s.recommendation === "SELL").length;
  const hold_rated = total - buy_rated - sell_rated;
  const avg_score = total ? Math.round(stocks.reduce((a, s) => a + s.recommendation_score, 0) / total) : 0;

  const sectorMap: Record<string, number> = {};
  const catMap: Record<string, number> = {};
  for (const s of stocks) {
    sectorMap[s.sector] = (sectorMap[s.sector] ?? 0) + 1;
    catMap[s.category] = (catMap[s.category] ?? 0) + 1;
  }

  const sector_breakdown = Object.entries(sectorMap)
    .map(([sector, count]) => ({ sector, count, pct: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count);

  const category_breakdown = Object.entries(catMap)
    .map(([category, count]) => ({ category: category as WatchlistCategory, count }))
    .sort((a, b) => b.count - a.count);

  const health = buildHealthScore(stocks, sector_breakdown);

  return {
    total, buy_rated, sell_rated, hold_rated, avg_score,
    top_opportunities: stocks.filter(s => s.opportunities.length > 0).slice(0, 5).map(s => s.symbol),
    top_risks: stocks.filter(s => s.risks.length > 0).slice(0, 5).map(s => s.symbol),
    health, sector_breakdown, category_breakdown,
  };
}

function buildHealthScore(stocks: WatchlistStockAnalysis[], sectors: { sector: string; pct: number }[]): WatchlistHealthScore {
  const total = stocks.length || 1;
  const diversification = Math.min(100, sectors.length * 15);
  const quality_avg = Math.round(stocks.reduce((a, s) => a + s.recommendation_score, 0) / total);
  const opportunity_count = stocks.filter(s => s.opportunities.length > 0).length;
  const risk_count = stocks.filter(s => s.risks.length > 0).length;

  const score = Math.round((diversification * 0.3) + (quality_avg * 0.4) + (Math.min(100, opportunity_count * 20) * 0.3));
  const rating = score >= 75 ? "excellent" : score >= 60 ? "good" : score >= 40 ? "fair" : "poor";

  const insights: string[] = [];
  if (diversification < 40) insights.push("Low sector diversification");
  if (quality_avg < 45) insights.push("Average quality below threshold");
  if (opportunity_count > total * 0.3) insights.push("Multiple opportunities detected");

  const sector_exposure: Record<string, number> = {};
  for (const s of stocks) sector_exposure[s.sector] = (sector_exposure[s.sector] ?? 0) + 1;

  return { score, rating, diversification, quality_avg, opportunity_count, risk_count, sector_exposure, insights };
}

function emptySummary(): WatchlistSummary {
  return {
    total: 0, buy_rated: 0, sell_rated: 0, hold_rated: 0, avg_score: 0,
    top_opportunities: [], top_risks: [],
    health: { score: 0, rating: "poor", diversification: 0, quality_avg: 0, opportunity_count: 0, risk_count: 0, sector_exposure: {}, insights: [] },
    sector_breakdown: [], category_breakdown: [],
  };
}

export type { WatchlistStockAnalysis, WatchlistSummary, WatchlistManagerResponse, WatchlistFolder, WatchlistMetadata };
