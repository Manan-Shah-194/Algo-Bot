import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import type { IPOEntry, IPOAnalysis, IPODashboard, IPOStatus } from "./types";
import { fetchLiveIPOData, liveIPOToEntry } from "./scraper";
import type { LiveIPO } from "./scraper";

function parseEntry(row: any): IPOEntry {
  return { ...row };
}

export async function addIPO(data: Partial<IPOEntry>): Promise<IPOEntry> {
  await ensureTables();
  const rs = await run(
    `INSERT INTO ipo_watchlist (company_name, symbol, issue_size, price_band_low, price_band_high, open_date, close_date, listing_date, status, gmp, subscription_retail, subscription_hni, subscription_qib, listing_price, current_price, notes, ai_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.company_name ?? "Unknown", data.symbol ?? null, data.issue_size ?? null,
      data.price_band_low ?? null, data.price_band_high ?? null,
      data.open_date ?? null, data.close_date ?? null, data.listing_date ?? null,
      data.status ?? "upcoming", data.gmp ?? null,
      data.subscription_retail ?? null, data.subscription_hni ?? null, data.subscription_qib ?? null,
      data.listing_price ?? null, data.current_price ?? null,
      data.notes ?? "", data.ai_summary ?? "",
    ]
  );
  return getIPO(Number(rs.lastInsertRowid)) as Promise<IPOEntry>;
}

export async function updateIPO(id: number, data: Partial<IPOEntry>): Promise<IPOEntry | null> {
  await ensureTables();
  const existing = await getIPO(id);
  if (!existing) return null;

  await run(
    `UPDATE ipo_watchlist SET company_name = ?, symbol = ?, issue_size = ?, price_band_low = ?, price_band_high = ?, open_date = ?, close_date = ?, listing_date = ?, status = ?, gmp = ?, subscription_retail = ?, subscription_hni = ?, subscription_qib = ?, listing_price = ?, current_price = ?, notes = ?, ai_summary = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [
      data.company_name ?? existing.company_name, data.symbol ?? existing.symbol,
      data.issue_size ?? existing.issue_size, data.price_band_low ?? existing.price_band_low,
      data.price_band_high ?? existing.price_band_high, data.open_date ?? existing.open_date,
      data.close_date ?? existing.close_date, data.listing_date ?? existing.listing_date,
      data.status ?? existing.status, data.gmp ?? existing.gmp,
      data.subscription_retail ?? existing.subscription_retail,
      data.subscription_hni ?? existing.subscription_hni,
      data.subscription_qib ?? existing.subscription_qib,
      data.listing_price ?? existing.listing_price, data.current_price ?? existing.current_price,
      data.notes ?? existing.notes, data.ai_summary ?? existing.ai_summary, id,
    ]
  );
  return getIPO(id);
}

export async function deleteIPO(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM ipo_watchlist WHERE id = ?", [id]);
}

export async function getIPO(id: number): Promise<IPOEntry | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM ipo_watchlist WHERE id = ?", [id]);
  return row ? parseEntry(row) : null;
}

export async function listIPOs(status?: IPOStatus): Promise<IPOEntry[]> {
  await ensureTables();
  if (status) {
    return (await all<any>("SELECT * FROM ipo_watchlist WHERE status = ? ORDER BY open_date DESC", [status])).map(parseEntry);
  }
  return (await all<any>("SELECT * FROM ipo_watchlist ORDER BY created_at DESC")).map(parseEntry);
}

/**
 * Fetch live IPOs from web scrapers, converted to IPOEntry shape.
 * Each live entry has a negative id and is_live: true.
 */
export async function fetchLiveIPOs(): Promise<(IPOEntry & { is_live: boolean })[]> {
  try {
    const liveData = await fetchLiveIPOData();
    console.log(`Fetched ${liveData.length} live IPOs`);
    return liveData.map((l, i) => liveIPOToEntry(l, i));
  } catch (e: any) {
    console.error("fetchLiveIPOs failed:", e.message);
    return [];
  }
}

/**
 * Merge live IPOs with DB IPOs, deduplicating by company name (DB wins).
 */
function mergeIPOs(dbIPOs: IPOEntry[], liveIPOs: (IPOEntry & { is_live: boolean })[]): (IPOEntry & { is_live?: boolean })[] {
  const dbNames = new Set(dbIPOs.map(i => i.company_name.toLowerCase().trim()));
  const uniqueLive = liveIPOs.filter(l => !dbNames.has(l.company_name.toLowerCase().trim()));
  return [...dbIPOs, ...uniqueLive];
}

export async function getIPODashboard(includeLive = true): Promise<IPODashboard & { live_count?: number; closed: (IPOEntry & { is_live?: boolean })[] }> {
  await ensureTables();
  const dbIPOs = await listIPOs();
  const liveIPOs = includeLive ? await fetchLiveIPOs() : [];
  const allIPOs = mergeIPOs(dbIPOs, liveIPOs) as (IPOEntry & { is_live?: boolean })[];

  const upcoming = allIPOs.filter(i => i.status === "upcoming");
  const open = allIPOs.filter(i => i.status === "open");
  const closed = allIPOs.filter(i => i.status === "closed");
  const recentlyListed = allIPOs.filter(i => i.status === "listed").slice(0, 10);
  const liveCount = liveIPOs.length;

  const listedWithGain = recentlyListed.filter(i => i.listing_price && i.price_band_high);
  const gains = listedWithGain.map(i => ((i.listing_price! - i.price_band_high!) / i.price_band_high!) * 100);

  let best: { name: string; gain_pct: number } | null = null;
  let worst: { name: string; gain_pct: number } | null = null;
  if (listedWithGain.length > 0) {
    const sorted = listedWithGain.map((i, idx) => ({ name: i.company_name, gain_pct: gains[idx] })).sort((a, b) => b.gain_pct - a.gain_pct);
    best = sorted[0];
    worst = sorted[sorted.length - 1];
  }

  return {
    upcoming,
    open,
    closed,
    recently_listed: recentlyListed,
    live_count: liveCount,
    performance_stats: {
      total_listed_ytd: recentlyListed.length,
      avg_listing_gain: gains.length ? Math.round((gains.reduce((a, b) => a + b, 0) / gains.length) * 10) / 10 : 0,
      positive_listings_pct: gains.length ? Math.round((gains.filter(g => g > 0).length / gains.length) * 100) : 0,
      best_listing: best,
      worst_listing: worst,
    },
  };
}

export async function analyzeIPO(id: number): Promise<IPOAnalysis | null> {
  const entry = await getIPO(id);
  if (!entry) return null;

  const listingGain = entry.listing_price && entry.price_band_high
    ? ((entry.listing_price - entry.price_band_high) / entry.price_band_high) * 100 : null;

  const currentGain = entry.current_price && entry.price_band_high
    ? ((entry.current_price - entry.price_band_high) / entry.price_band_high) * 100 : null;

  const totalSub = entry.subscription_retail || entry.subscription_hni || entry.subscription_qib
    ? ((entry.subscription_retail ?? 0) + (entry.subscription_hni ?? 0) + (entry.subscription_qib ?? 0)) / 3 : null;

  const allotmentProb = totalSub ? Math.min(100, Math.round(100 / totalSub)) : null;

  const strengths: string[] = [];
  const risks: string[] = [];

  if (entry.gmp && entry.gmp > 0) strengths.push(`Positive GMP (₹${entry.gmp})`);
  if (totalSub && totalSub > 3) strengths.push(`Strong subscription (${totalSub.toFixed(1)}x)`);
  if (entry.issue_size && entry.issue_size < 500) strengths.push("Small issue size — high demand potential");

  if (entry.gmp && entry.gmp < 0) risks.push(`Negative GMP (₹${entry.gmp})`);
  if (totalSub && totalSub < 1) risks.push("Weak subscription");
  if (entry.issue_size && entry.issue_size > 5000) risks.push("Large issue — dilution risk");

  const verdict = strengths.length > risks.length ? "subscribe" : risks.length > strengths.length ? "avoid" : "neutral";
  const reasoning = `${entry.company_name}: ${strengths.length} positive and ${risks.length} negative factors. ${strengths.length > 0 ? strengths[0] + ". " : ""}${risks.length > 0 ? risks[0] + "." : ""}`;

  return {
    entry,
    listing_gain_pct: listingGain ? Math.round(listingGain * 10) / 10 : null,
    current_gain_pct: currentGain ? Math.round(currentGain * 10) / 10 : null,
    total_subscription: totalSub ? Math.round(totalSub * 10) / 10 : null,
    allotment_probability: allotmentProb,
    risk_factors: risks,
    strengths,
    valuation_assessment: entry.price_band_high ? `Issue price band: ₹${entry.price_band_low}–₹${entry.price_band_high}` : "Price band not available",
    peer_comparison: [],
    ai_verdict: verdict,
    ai_reasoning: reasoning,
  };
}

export type { IPOEntry, IPOAnalysis, IPODashboard };
