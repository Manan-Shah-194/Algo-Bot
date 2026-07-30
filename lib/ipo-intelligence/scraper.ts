import { cached } from "../cache";
import type { IPOEntry, IPOStatus } from "./types";

export interface LiveIPO {
  company_name: string;
  price_band_low: number | null;
  price_band_high: number | null;
  gmp: number | null;
  estimated_listing: number | null;
  listing_gain_pct: number | null;
  open_date: string | null;
  close_date: string | null;
  listing_date: string | null;
  status: IPOStatus;
  ipo_type: string | null; // Mainboard / SME
  is_live: true;
}

const CACHE_KEY = "live_ipo_gmp";
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

/**
 * Parse a date string like "Jul 28 – Jul 30, 2025" or "Jul 28, 2025" into ISO dates.
 */
function parseDateRange(raw: string): { open: string | null; close: string | null } {
  if (!raw || !raw.trim()) return { open: null, close: null };
  const cleaned = raw.replace(/\s+/g, " ").trim();

  // Try "Mon DD – Mon DD, YYYY" or "Mon DD – Mon DD YYYY"
  const rangeMatch = cleaned.match(
    /([A-Za-z]+)\s+(\d{1,2})\s*[–\-]\s*([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/
  );
  if (rangeMatch) {
    const [, m1, d1, m2, d2, y] = rangeMatch;
    const open = tryParseDate(`${m1} ${d1}, ${y}`);
    const close = tryParseDate(`${m2} ${d2}, ${y}`);
    return { open, close };
  }

  // Try single date "Mon DD, YYYY"
  const singleMatch = cleaned.match(/([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/);
  if (singleMatch) {
    const d = tryParseDate(cleaned);
    return { open: d, close: d };
  }

  return { open: null, close: null };
}

function tryParseDate(s: string): string | null {
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().split("T")[0];
  } catch {
    return null;
  }
}

function parseNumber(s: string): number | null {
  if (!s) return null;
  const cleaned = s.replace(/[₹,\s]/g, "").trim();
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function inferStatus(statusText: string, openDate: string | null, closeDate: string | null): IPOStatus {
  const lower = statusText.toLowerCase().trim();
  if (lower.includes("open") || lower.includes("live")) return "open";
  if (lower.includes("upcoming") || lower.includes("soon")) return "upcoming";
  if (lower.includes("closed") || lower.includes("close")) return "closed";
  if (lower.includes("listed") || lower.includes("list")) return "listed";

  // Infer from dates
  if (openDate && closeDate) {
    const now = new Date();
    const open = new Date(openDate);
    const close = new Date(closeDate);
    if (now < open) return "upcoming";
    if (now >= open && now <= close) return "open";
    return "closed";
  }
  return "upcoming";
}

/**
 * Scrape IPO GMP data from ipowatch.in
 */
async function scrapeIPOWatch(): Promise<LiveIPO[]> {
  const url = "https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/";
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return [];
  const html = await res.text();
  return parseIPOWatchHTML(html);
}

export function parseIPOWatchHTML(html: string): LiveIPO[] {
  const results: LiveIPO[] = [];

  // Find table rows - look for <tr> tags containing IPO data
  // The table has columns: IPO Name, IPO GMP, Trend, Price Band, Est. Listing, Date, Type, Status, Last Updated
  const tableMatch = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi);
  if (!tableMatch) return [];

  // Find the GMP table (usually the largest/first table with IPO data)
  for (const table of tableMatch) {
    if (!table.toLowerCase().includes("gmp") && !table.toLowerCase().includes("ipo")) continue;

    const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi);
    if (!rows || rows.length < 2) continue;

    // Skip header row
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
      if (!cells || cells.length < 6) continue;

      const extractText = (cell: string) =>
        cell.replace(/<[^>]+>/g, "").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim();

      const name = extractText(cells[0]);
      if (!name || name.toLowerCase().includes("ipo name")) continue;

      const gmpText = extractText(cells[1]);
      const priceBandText = extractText(cells[3] || "");
      const estListingText = extractText(cells[4] || "");
      const dateText = extractText(cells[5] || "");
      const typeText = cells[6] ? extractText(cells[6]) : null;
      const statusText = cells[7] ? extractText(cells[7]) : "";

      const gmp = parseNumber(gmpText);
      const priceHigh = parseNumber(priceBandText);
      const estListing = parseNumber(estListingText);

      // Extract percentage from est listing like "₹250 (10%)"
      let gainPct: number | null = null;
      const pctMatch = estListingText.match(/\(([+-]?\d+(?:\.\d+)?)%?\)/);
      if (pctMatch) gainPct = parseFloat(pctMatch[1]);

      const { open, close } = parseDateRange(dateText);
      const status = inferStatus(statusText, open, close);

      results.push({
        company_name: name.replace(/\s*IPO$/i, "").trim(),
        price_band_low: priceHigh, // ipowatch typically shows single price
        price_band_high: priceHigh,
        gmp,
        estimated_listing: estListing,
        listing_gain_pct: gainPct,
        open_date: open,
        close_date: close,
        listing_date: null,
        status,
        ipo_type: typeText,
        is_live: true,
      });
    }
  }
  return results;
}

/**
 * Scrape IPO GMP data from investorgain.com (primary source)
 */
async function scrapeInvestorGain(): Promise<LiveIPO[]> {
  const url = "https://www.investorgain.com/report/live-ipo-gmp/331/";
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return [];
  const html = await res.text();
  return parseInvestorGainHTML(html);
}

export function parseInvestorGainHTML(html: string): LiveIPO[] {
  const results: LiveIPO[] = [];

  const tableMatch = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi);
  if (!tableMatch) return [];

  for (const table of tableMatch) {
    // Look for a table that contains GMP-related headers
    if (!table.toLowerCase().includes("gmp") && !table.toLowerCase().includes("ipo")) continue;

    const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi);
    if (!rows || rows.length < 2) continue;

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
      if (!cells || cells.length < 4) continue;

      const extractText = (cell: string) =>
        cell.replace(/<[^>]+>/g, "").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim();

      const name = extractText(cells[0]);
      if (!name || name.toLowerCase().includes("ipo") && name.toLowerCase().includes("name")) continue;

      // investorgain layout: IPO, Price, GMP, Est Listing, ...
      const priceText = extractText(cells[1] || "");
      const gmpText = extractText(cells[2] || "");

      const price = parseNumber(priceText);
      const gmp = parseNumber(gmpText);

      results.push({
        company_name: name.replace(/\s*IPO$/i, "").trim(),
        price_band_low: price,
        price_band_high: price,
        gmp,
        estimated_listing: price && gmp ? price + gmp : null,
        listing_gain_pct: price && gmp ? Math.round((gmp / price) * 1000) / 10 : null,
        open_date: null,
        close_date: null,
        listing_date: null,
        status: "upcoming",
        ipo_type: null,
        is_live: true,
      });
    }
  }
  return results;
}

/**
 * Fetch live IPO data with caching. Tries investorgain first, falls back to ipowatch.
 */
export async function fetchLiveIPOData(): Promise<LiveIPO[]> {
  return cached<LiveIPO[]>(CACHE_KEY, CACHE_TTL, async () => {
    try {
      const data = await scrapeInvestorGain();
      if (data.length > 0) return data;
    } catch {
      // fall through to backup
    }
    try {
      const data = await scrapeIPOWatch();
      if (data.length > 0) return data;
    } catch {
      // fall through
    }
    return [];
  });
}

/**
 * Convert a LiveIPO to an IPOEntry-compatible shape (with negative id to distinguish from DB entries).
 */
export function liveIPOToEntry(live: LiveIPO, index: number): IPOEntry & { is_live: boolean } {
  return {
    id: -(index + 1), // negative IDs for live entries
    company_name: live.company_name,
    symbol: null,
    issue_size: null,
    price_band_low: live.price_band_low,
    price_band_high: live.price_band_high,
    open_date: live.open_date,
    close_date: live.close_date,
    listing_date: live.listing_date,
    status: live.status,
    gmp: live.gmp,
    subscription_retail: null,
    subscription_hni: null,
    subscription_qib: null,
    listing_price: null,
    current_price: null,
    notes: live.ipo_type ? `Type: ${live.ipo_type}` : "",
    ai_summary: live.listing_gain_pct !== null
      ? `Est. listing gain: ${live.listing_gain_pct}%`
      : "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_live: true,
  };
}
