import { cached } from "../cache";
import type { IPOEntry, IPOStatus, IPODetailData, IPOFinancials, IPOPeerComparison } from "./types";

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
  ipo_type: string | null;
  detail_url: string | null;
  issue_size: number | null;
  is_live: true;
}

const CACHE_KEY = "live_ipo_gmp";
const CACHE_TTL = 30 * 60 * 1000;
const DETAIL_CACHE_TTL = 60 * 60 * 1000; // 1 hour for detail pages

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

// ── Date Parsing ──────────────────────────────────────────────────────────

function parseDateRange(raw: string): { open: string | null; close: string | null } {
  if (!raw || !raw.trim()) return { open: null, close: null };
  const cleaned = raw.replace(/\s+/g, " ").trim();

  const rangeMatch = cleaned.match(
    /([A-Za-z]+)\s+(\d{1,2})\s*[–\-]\s*([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/
  );
  if (rangeMatch) {
    const [, m1, d1, m2, d2, y] = rangeMatch;
    return { open: tryParseDate(`${m1} ${d1}, ${y}`), close: tryParseDate(`${m2} ${d2}, ${y}`) };
  }

  const ddMonRange = cleaned.match(/(\d{1,2})\s*[–\-]\s*(\d{1,2})\s+([A-Za-z]+),?\s*(\d{4})/);
  if (ddMonRange) {
    const [, d1, d2, mon, y] = ddMonRange;
    return { open: tryParseDate(`${mon} ${d1}, ${y}`), close: tryParseDate(`${mon} ${d2}, ${y}`) };
  }

  const singleMatch = cleaned.match(/([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/);
  if (singleMatch) {
    const d = tryParseDate(cleaned);
    return { open: d, close: d };
  }

  return { open: null, close: null };
}

function parseSingleDate(raw: string): string | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  // "August 17, 2026" or "17 Aug 2026" or "Aug 17, 2026"
  const m1 = cleaned.match(/([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/);
  if (m1) return tryParseDate(cleaned);
  const m2 = cleaned.match(/(\d{1,2})\s+([A-Za-z]+),?\s*(\d{4})/);
  if (m2) return tryParseDate(`${m2[2]} ${m2[1]}, ${m2[3]}`);
  return tryParseDate(cleaned);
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

function extractText(cell: string): string {
  return cell.replace(/<[^>]+>/g, "").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim();
}

function extractHref(cell: string): string | null {
  const m = cell.match(/href=["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function inferStatus(statusText: string, openDate: string | null, closeDate: string | null): IPOStatus {
  const lower = statusText.toLowerCase().trim();
  if (lower.includes("open") || lower.includes("live")) return "open";
  if (lower.includes("upcoming") || lower.includes("soon")) return "upcoming";
  if (lower.includes("closed") || lower.includes("close")) return "closed";
  if (lower.includes("listed") || lower.includes("list")) return "listed";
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

// ── IPOWatch Main Table Scraper ──────────────────────────────────────────

async function scrapeIPOWatch(): Promise<LiveIPO[]> {
  const url = "https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/";
  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      console.warn(`ipowatch.in returned ${res.status}: ${res.statusText}`);
      return [];
    }
    const html = await res.text();
    const ipos = parseIPOWatchHTML(html);
    console.log(`ipowatch.in scraped: ${ipos.length} IPOs`);
    return ipos;
  } catch (e: any) {
    console.error("ipowatch.in scrape failed:", e.message);
    return [];
  }
}

export function parseIPOWatchHTML(html: string): LiveIPO[] {
  const results: LiveIPO[] = [];
  const tableMatch = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi);
  if (!tableMatch) return [];

  for (const table of tableMatch) {
    if (!table.toLowerCase().includes("gmp") && !table.toLowerCase().includes("ipo")) continue;

    const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi);
    if (!rows || rows.length < 2) continue;

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
      if (!cells || cells.length < 6) continue;

      const name = extractText(cells[0]);
      if (!name || name.toLowerCase().includes("ipo name")) continue;

      const detailUrl = extractHref(cells[0]);
      const gmpText = extractText(cells[1]);
      const priceBandText = extractText(cells[3] || "");
      const estListingText = extractText(cells[4] || "");
      const dateText = extractText(cells[5] || "");
      const typeText = cells[6] ? extractText(cells[6]) : null;
      const statusText = cells[7] ? extractText(cells[7]) : "";

      const gmp = parseNumber(gmpText);
      const priceHigh = parseNumber(priceBandText);

      let gainPct: number | null = null;
      const pctMatch = estListingText.match(/\(([+-]?\d+(?:\.\d+)?)%?\)/);
      if (pctMatch) gainPct = parseFloat(pctMatch[1]);

      const { open, close } = parseDateRange(dateText);
      const status = inferStatus(statusText, open, close);

      results.push({
        company_name: name.replace(/\s*IPO$/i, "").trim(),
        price_band_low: priceHigh,
        price_band_high: priceHigh,
        gmp,
        estimated_listing: priceHigh && gmp ? priceHigh + gmp : null,
        listing_gain_pct: gainPct,
        open_date: open,
        close_date: close,
        listing_date: null,
        status,
        ipo_type: typeText,
        detail_url: detailUrl,
        issue_size: null,
        is_live: true,
      });
    }
  }
  return results;
}

// ── IPOWatch Detail Page Scraper ─────────────────────────────────────────

export function parseIPODetailHTML(html: string): IPODetailData {
  const detail: IPODetailData = {
    company_name: "",
    detail_url: null,
    open_date: null, close_date: null, allotment_date: null, listing_date: null,
    lot_size: null, min_amount: null, issue_size: null,
    fresh_issue: null, offer_for_sale: null, listing_at: null,
    registrar: null, lead_managers: null,
    promoter_holding_pre: null, promoter_holding_post: null,
    qib_allocation: null, nii_allocation: null, retail_allocation: null,
    use_of_proceeds: [], company_description: null,
    financials: null, peers: [],
  };

  // Extract key-value pairs from the page (typically in tables or definition lists)
  const kvPairs = new Map<string, string>();

  // Strategy 1: Match table rows with 2 cells (label: value)
  const kvRows = html.match(/<tr[^>]*>\s*<t[dh][^>]*>[\s\S]*?<\/t[dh]>\s*<t[dh][^>]*>[\s\S]*?<\/t[dh]>\s*<\/tr>/gi) || [];
  for (const row of kvRows) {
    const cells = row.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
    if (cells && cells.length >= 2) {
      const key = extractText(cells[0]).toLowerCase();
      const val = extractText(cells[1]);
      if (key && val && val !== "-" && val !== "—") kvPairs.set(key, val);
    }
  }

  // Strategy 2: Look for label-value pairs in divs/spans (data-label or similar attributes)
  const labelValuePairs = html.match(/<(?:div|span)[^>]*(?:class|data-label)[^>]*>([^<]+)<\/(?:div|span)>\s*:?\s*<(?:div|span)[^>]*>([^<]+)<\/(?:div|span)>/gi) || [];
  for (const pair of labelValuePairs) {
    const match = pair.match(/>([^<]+)<\/(?:div|span)>\s*:?\s*<(?:div|span)[^>]*>([^<]+)</);
    if (match && match[1] && match[2]) {
      const key = match[1].toLowerCase().trim();
      const val = match[2].trim();
      if (val && val !== "-" && val !== "—") kvPairs.set(key, val);
    }
  }

  // Strategy 3: Look for strong/bold labels followed by values
  const strongLabels = html.match(/<(?:strong|b)[^>]*>([^<]+)<\/(?:strong|b)>\s*:?\s*([^<]*)/gi) || [];
  for (const strong of strongLabels) {
    const match = strong.match(/>([^<]+)<\/(?:strong|b)>\s*:?\s*([^<]*)/);
    if (match && match[1] && match[2]) {
      const key = match[1].toLowerCase().trim();
      const val = match[2].trim();
      if (val && val !== "-" && val !== "—" && val.length < 100) kvPairs.set(key, val);
    }
  }

  // Parse dates
  for (const [key, val] of kvPairs) {
    if (key.includes("open") && key.includes("date")) detail.open_date = parseSingleDate(val);
    else if (key.includes("close") && key.includes("date")) detail.close_date = parseSingleDate(val);
    else if (key.includes("allotment") && key.includes("date")) detail.allotment_date = parseSingleDate(val);
    else if (key.includes("listing") && key.includes("date")) detail.listing_date = parseSingleDate(val);
    else if (key.includes("lot") && key.includes("size")) detail.lot_size = parseNumber(val);
    else if (key.includes("minimum") && key.includes("amount")) detail.min_amount = parseNumber(val);
    else if (key.includes("issue") && key.includes("size")) detail.issue_size = parseNumber(val.replace(/crore[s]?/i, "").replace(/cr/i, ""));
    else if (key.includes("fresh") && key.includes("issue")) detail.fresh_issue = val;
    else if (key.includes("offer") && key.includes("sale")) detail.offer_for_sale = val;
    else if (key.includes("listing") && (key.includes("at") || key.includes("on"))) detail.listing_at = val;
    else if (key.includes("registrar")) detail.registrar = val;
    else if (key.includes("lead") || key.includes("merchant") || key.includes("banker")) detail.lead_managers = val;
  }

  // Parse allocation percentages
  for (const [key, val] of kvPairs) {
    const pctVal = parseNumber(val.replace(/%/g, ""));
    if (key.includes("qib")) detail.qib_allocation = pctVal;
    else if (key.includes("nii") || key.includes("hni")) detail.nii_allocation = pctVal;
    else if (key.includes("retail") && key.includes("alloc")) detail.retail_allocation = pctVal;
  }

  // Parse promoter holding
  for (const [key, val] of kvPairs) {
    if (key.includes("promoter") && key.includes("pre")) {
      detail.promoter_holding_pre = parseNumber(val.replace(/%/g, ""));
    } else if (key.includes("promoter") && key.includes("post")) {
      detail.promoter_holding_post = parseNumber(val.replace(/%/g, ""));
    }
  }

  // Parse financial data table
  // Look for tables with Revenue/Expenses/PAT/Assets headers
  const tables = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi) || [];
  for (const table of tables) {
    const tLower = table.toLowerCase();
    if ((tLower.includes("revenue") || tLower.includes("pat") || tLower.includes("profit")) && tLower.includes("fy")) {
      const financials = parseFinancialTable(table);
      if (financials && financials.revenue.length > 0) {
        detail.financials = financials;
        break;
      }
    }
  }

  // Parse valuation metrics from KV pairs
  if (detail.financials) {
    for (const [key, val] of kvPairs) {
      const num = parseNumber(val.replace(/%/g, ""));
      if (num === null) continue;
      if (key.includes("eps")) detail.financials.eps = num;
      else if (key === "nav" || key.includes("nav") && !key.includes("name")) detail.financials.nav = num;
      else if (key.includes("roe") || key.includes("ronw") || key.includes("return on net worth")) detail.financials.roe = num;
      else if (key.includes("roce") || key.includes("return on capital")) detail.financials.roce = num;
      else if (key.includes("pat") && key.includes("margin")) detail.financials.pat_margin = num;
      else if (key.includes("ebitda") && key.includes("margin")) detail.financials.ebitda_margin = num;
      else if (key.includes("debt") && key.includes("equity")) detail.financials.debt_to_equity = num;
    }
  } else {
    // Try to extract standalone metrics even without a full table
    const fin: IPOFinancials = {
      revenue: [], profit: [], assets: [], expenses: [],
      eps: null, nav: null, roe: null, roce: null,
      pat_margin: null, ebitda_margin: null, debt_to_equity: null,
    };
    let hasAny = false;
    for (const [key, val] of kvPairs) {
      const num = parseNumber(val.replace(/%/g, ""));
      if (num === null) continue;
      if (key.includes("eps")) { fin.eps = num; hasAny = true; }
      else if (key === "nav" || (key.includes("nav") && !key.includes("name"))) { fin.nav = num; hasAny = true; }
      else if (key.includes("roe") || key.includes("ronw")) { fin.roe = num; hasAny = true; }
      else if (key.includes("roce")) { fin.roce = num; hasAny = true; }
      else if (key.includes("pat") && key.includes("margin")) { fin.pat_margin = num; hasAny = true; }
      else if (key.includes("ebitda") && key.includes("margin")) { fin.ebitda_margin = num; hasAny = true; }
      else if (key.includes("debt") && key.includes("equity")) { fin.debt_to_equity = num; hasAny = true; }
    }
    if (hasAny) detail.financials = fin;
  }

  // Parse peer comparison table
  for (const table of tables) {
    const tLower = table.toLowerCase();
    if (tLower.includes("peer") || (tLower.includes("company") && tLower.includes("eps") && tLower.includes("p/e"))) {
      detail.peers = parsePeerTable(table);
      if (detail.peers.length > 0) break;
    }
  }

  // Parse company description - look for first substantial paragraph
  const pTags = html.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [];
  for (const p of pTags) {
    const text = extractText(p);
    if (text.length > 80 && !text.toLowerCase().includes("cookie") && !text.toLowerCase().includes("disclaimer")) {
      detail.company_description = text.slice(0, 500);
      break;
    }
  }

  return detail;
}

function parseFinancialTable(tableHtml: string): IPOFinancials | null {
  const fin: IPOFinancials = {
    revenue: [], profit: [], assets: [], expenses: [],
    eps: null, nav: null, roe: null, roce: null,
    pat_margin: null, ebitda_margin: null, debt_to_equity: null,
  };

  const rows = tableHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi);
  if (!rows || rows.length < 2) return null;

  // First row should be headers with period names (FY23, FY24, etc.)
  const headerCells = rows[0].match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi) || [];
  const periods: string[] = [];
  for (let j = 1; j < headerCells.length; j++) {
    periods.push(extractText(headerCells[j]));
  }

  if (periods.length === 0) return null;

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i].match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
    if (!cells || cells.length < 2) continue;

    const label = extractText(cells[0]).toLowerCase();
    const values: { period: string; value: number }[] = [];

    for (let j = 1; j < cells.length && j - 1 < periods.length; j++) {
      const num = parseNumber(extractText(cells[j]));
      if (num !== null) {
        values.push({ period: periods[j - 1], value: num });
      }
    }

    if (values.length === 0) continue;

    if (label.includes("revenue") || label.includes("income") && !label.includes("net")) {
      fin.revenue = values;
    } else if (label.includes("pat") || label.includes("profit after") || label.includes("net profit")) {
      fin.profit = values;
    } else if (label.includes("asset") || label.includes("total asset")) {
      fin.assets = values;
    } else if (label.includes("expense")) {
      fin.expenses = values;
    }
  }

  return fin.revenue.length > 0 || fin.profit.length > 0 ? fin : null;
}

function parsePeerTable(tableHtml: string): IPOPeerComparison[] {
  const peers: IPOPeerComparison[] = [];
  const rows = tableHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi);
  if (!rows || rows.length < 2) return [];

  // Determine column mapping from header
  const headerCells = rows[0].match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi) || [];
  const colMap: Record<string, number> = {};
  for (let j = 0; j < headerCells.length; j++) {
    const h = extractText(headerCells[j]).toLowerCase();
    if (h.includes("company") || h.includes("name")) colMap.name = j;
    else if (h.includes("eps")) colMap.eps = j;
    else if (h.includes("p/e") || h.includes("pe")) colMap.pe = j;
    else if (h.includes("ronw") || h.includes("roe")) colMap.ronw = j;
    else if (h.includes("nav")) colMap.nav = j;
  }

  if (colMap.name === undefined) colMap.name = 0;

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i].match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
    if (!cells || cells.length < 2) continue;

    const name = extractText(cells[colMap.name] || "");
    if (!name || name.toLowerCase().includes("company")) continue;

    peers.push({
      name,
      eps: colMap.eps !== undefined ? parseNumber(extractText(cells[colMap.eps] || "")) : null,
      pe: colMap.pe !== undefined ? parseNumber(extractText(cells[colMap.pe] || "")) : null,
      ronw: colMap.ronw !== undefined ? parseNumber(extractText(cells[colMap.ronw] || "").replace(/%/g, "")) : null,
      nav: colMap.nav !== undefined ? parseNumber(extractText(cells[colMap.nav] || "")) : null,
    });
  }

  return peers;
}

// ── IPOWatch Detail Fetcher ──────────────────────────────────────────────

export async function fetchIPODetail(detailUrl: string): Promise<IPODetailData | null> {
  return cached<IPODetailData | null>(`ipo_detail:${detailUrl}`, DETAIL_CACHE_TTL, async () => {
    // Try the provided URL first
    const urls: string[] = [];
    if (detailUrl.startsWith("http")) {
      urls.push(detailUrl);
    } else if (detailUrl.startsWith("/")) {
      urls.push(`https://ipocentral.in${detailUrl}`, `https://ipowatch.in${detailUrl}`);
    } else {
      urls.push(`https://ipocentral.in/${detailUrl}`, `https://ipowatch.in/${detailUrl}`);
    }

    for (const fullUrl of urls) {
      try {
        const res = await fetch(fullUrl, { headers: HEADERS });
        if (!res.ok) continue;
        const html = await res.text();
        const data = parseIPODetailHTML(html);
        data.detail_url = fullUrl;
        // Check if we got meaningful data
        if (data.lot_size || data.issue_size || data.open_date || data.financials) {
          return data;
        }
      } catch {
        continue;
      }
    }
    return null;
  });
}

// ── InvestorGain Scraper ─────────────────────────────────────────────────

async function scrapeInvestorGain(): Promise<LiveIPO[]> {
  const url = "https://www.investorgain.com/report/live-ipo-gmp/331/";
  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      console.warn(`investorgain.com returned ${res.status}: ${res.statusText}`);
      return [];
    }
    const html = await res.text();
    const ipos = parseInvestorGainHTML(html);
    console.log(`investorgain.com scraped: ${ipos.length} IPOs`);
    return ipos;
  } catch (e: any) {
    console.error("investorgain.com scrape failed:", e.message);
    return [];
  }
}

export function parseInvestorGainHTML(html: string): LiveIPO[] {
  const results: LiveIPO[] = [];
  const tableMatch = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi);
  if (!tableMatch) return [];

  for (const table of tableMatch) {
    if (!table.toLowerCase().includes("gmp") && !table.toLowerCase().includes("ipo")) continue;

    const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi);
    if (!rows || rows.length < 2) continue;

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
      if (!cells || cells.length < 4) continue;

      const name = extractText(cells[0]);
      if (!name || name.toLowerCase().includes("ipo") && name.toLowerCase().includes("name")) continue;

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
        detail_url: null,
        issue_size: null,
        is_live: true,
      });
    }
  }
  return results;
}

// ── IPOCentral Scraper (Primary Source) ──────────────────────────────────

function parseIPOCentralDate(raw: string): string | null {
  if (!raw || raw.includes("Coming soon") || raw === "–") return null;
  // "19 August 2026" or "August 19, 2026" etc
  return parseSingleDate(raw.replace(/&#\d+;/g, " ").replace(/\s+/g, " ").trim());
}

function parseIPOCentralDateRange(raw: string): { open: string | null; close: string | null } {
  if (!raw) return { open: null, close: null };
  // "19 – 21 Aug" or "24 – 27 Aug" (no year in main table, assume current year)
  const cleaned = raw.replace(/&#8211;/g, "–").replace(/\s+/g, " ").trim();
  const m = cleaned.match(/(\d{1,2})\s*[–\-]\s*(\d{1,2})\s+([A-Za-z]+)/);
  if (m) {
    const year = new Date().getFullYear();
    return {
      open: tryParseDate(`${m[3]} ${m[1]}, ${year}`),
      close: tryParseDate(`${m[3]} ${m[2]}, ${year}`),
    };
  }
  return parseDateRange(cleaned);
}

function parseIPOCentralPriceBand(raw: string): { low: number | null; high: number | null } {
  if (!raw || raw === "–" || raw === "—") return { low: null, high: null };
  const cleaned = raw.replace(/&#8211;/g, "–").replace(/INR/gi, "").replace(/\s+/g, " ").trim();
  const range = cleaned.match(/(\d[\d,.]*)\s*[–\-]\s*(\d[\d,.]*)/);
  if (range) return { low: parseNumber(range[1]), high: parseNumber(range[2]) };
  const single = parseNumber(cleaned);
  return { low: single, high: single };
}

async function scrapeIPOCentral(): Promise<LiveIPO[]> {
  const url = "https://ipocentral.in/";
  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      console.warn(`ipocentral.in returned ${res.status}`);
      return [];
    }
    const html = await res.text();
    const results: LiveIPO[] = [];
    const tables = html.match(/<table>[\s\S]*?<\/table>/gi) || [];

    for (const table of tables) {
      const firstRow = extractText(table.match(/<tr>([\s\S]*?)<\/tr>/)?.[0] || "").toLowerCase();
      // Skip tables that aren't IPO listings
      if (!firstRow.includes("ipo") || !firstRow.includes("date")) continue;
      const isSME = firstRow.includes("sme");

      const rows = table.match(/<tr>([\s\S]*?)<\/tr>/gi) || [];
      for (let i = 1; i < rows.length; i++) {
        const cells = rows[i].match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
        if (!cells || cells.length < 3) continue;

        const nameHtml = cells[0];
        const name = extractText(nameHtml).replace(/\s*IPO$/i, "").trim();
        if (!name) continue;
        const detailUrl = extractHref(nameHtml);
        const dateText = extractText(cells[1]);
        const priceText = extractText(cells[2]);
        const sizeText = cells[3] ? extractText(cells[3]) : "";

        const { open, close } = parseIPOCentralDateRange(dateText);
        const { low, high } = parseIPOCentralPriceBand(priceText);
        const issueSize = parseNumber(sizeText.replace(/crore[s]?/i, "").replace(/cr\.?/i, ""));
        const status = inferStatus("", open, close);

        results.push({
          company_name: name,
          price_band_low: low,
          price_band_high: high,
          gmp: null, // GMP comes from detail pages
          estimated_listing: null,
          listing_gain_pct: null,
          open_date: open,
          close_date: close,
          listing_date: null,
          status,
          ipo_type: isSME ? "SME" : "Mainboard",
          detail_url: detailUrl,
          issue_size: issueSize,
          is_live: true,
        });
      }
    }

    console.log(`ipocentral.in scraped: ${results.length} IPOs`);
    return results;
  } catch (e: any) {
    console.error("ipocentral.in scrape failed:", e.message);
    return [];
  }
}

// ── Merge Logic ──────────────────────────────────────────────────────────

function normalizeName(name: string): string {
  return name.toLowerCase()
    .replace(/\s*(limited|ltd\.?|ipo|industries|india|international|pvt\.?|private|public)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fuzzyMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const aWords = a.split(" ").filter(w => w.length > 2);
  const bWords = b.split(" ").filter(w => w.length > 2);
  if (aWords.length === 0 || bWords.length === 0) return false;
  const matched = aWords.filter(w => bWords.some(bw => bw.includes(w) || w.includes(bw)));
  return matched.length >= Math.min(aWords.length, bWords.length) * 0.6;
}

/**
 * Fetch from multiple sources with fallback chain:
 * 1. ipocentral.in (primary — server-rendered, dates/prices/detail URLs)
 * 2. ipowatch.in (fallback — may be blocked by Cloudflare)
 * 3. investorgain.com (fallback — client-rendered, may return empty)
 */
export async function fetchLiveIPOData(): Promise<LiveIPO[]> {
  return cached<LiveIPO[]>(CACHE_KEY, CACHE_TTL, async () => {
    const [centralData, watchData, gainData] = await Promise.all([
      scrapeIPOCentral().catch(() => [] as LiveIPO[]),
      scrapeIPOWatch().catch(() => [] as LiveIPO[]),
      scrapeInvestorGain().catch(() => [] as LiveIPO[]),
    ]);

    console.log(`IPO sources: central=${centralData.length}, watch=${watchData.length}, gain=${gainData.length}`);

    // Start with the best available source
    let primary = centralData.length > 0 ? centralData : watchData.length > 0 ? watchData : gainData;
    if (primary.length === 0) return [];

    // Merge GMP data from secondary sources
    const secondaryByName = new Map<string, LiveIPO>();
    for (const s of [...watchData, ...gainData]) {
      const norm = normalizeName(s.company_name);
      if (!secondaryByName.has(norm) || s.gmp !== null) {
        secondaryByName.set(norm, s);
      }
    }

    const merged: LiveIPO[] = [];
    const usedNames = new Set<string>();

    for (const p of primary) {
      const pNorm = normalizeName(p.company_name);
      usedNames.add(pNorm);

      let match: LiveIPO | null = null;
      for (const [sNorm, s] of secondaryByName) {
        if (fuzzyMatch(pNorm, sNorm)) {
          match = s;
          break;
        }
      }

      if (match) {
        merged.push({
          ...p,
          gmp: match.gmp ?? p.gmp,
          estimated_listing: match.estimated_listing ?? p.estimated_listing,
          listing_gain_pct: match.listing_gain_pct ?? p.listing_gain_pct,
          price_band_low: p.price_band_low ?? match.price_band_low,
          price_band_high: p.price_band_high ?? match.price_band_high,
        });
      } else {
        merged.push(p);
      }
    }

    for (const [sNorm, s] of secondaryByName) {
      let found = false;
      for (const n of usedNames) {
        if (fuzzyMatch(n, sNorm)) { found = true; break; }
      }
      if (!found) merged.push(s);
    }

    return merged;
  });
}

// ── Entry Conversion ─────────────────────────────────────────────────────

export function liveIPOToEntry(live: LiveIPO, index: number): IPOEntry & { is_live: boolean; ipo_type: string | null; detail_url: string | null } {
  return {
    id: -(index + 1),
    company_name: live.company_name,
    symbol: null,
    issue_size: live.issue_size,
    price_band_low: live.price_band_low,
    price_band_high: live.price_band_high,
    open_date: live.open_date,
    close_date: live.close_date,
    listing_date: live.listing_date,
    allotment_date: null,
    status: live.status,
    gmp: live.gmp,
    subscription_retail: null,
    subscription_hni: null,
    subscription_qib: null,
    listing_price: null,
    current_price: null,
    notes: "",
    ai_summary: live.listing_gain_pct !== null
      ? `Est. listing gain: ${live.listing_gain_pct}%`
      : "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_live: true,
    ipo_type: live.ipo_type,
    detail_url: live.detail_url,
  };
}
