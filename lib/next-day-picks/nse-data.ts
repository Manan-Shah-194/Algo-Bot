import { cached } from "../cache";

const NSE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  Connection: "keep-alive",
};

const DATA_TTL = 15 * 60 * 1000; // 15 min cache

// Known NSE holidays 2026 (add more as needed)
const NSE_HOLIDAYS_2026 = new Set([
  "2026-01-26", "2026-03-10", "2026-03-17", "2026-03-30", "2026-03-31",
  "2026-04-01", "2026-04-03", "2026-04-14", "2026-05-01", "2026-05-25",
  "2026-06-26", "2026-07-07", "2026-08-15", "2026-08-28", "2026-10-02",
  "2026-10-20", "2026-10-21", "2026-10-23", "2026-11-04", "2026-11-09",
  "2026-12-25",
]);

export function isTradingDay(date: Date): boolean {
  const day = date.getDay();
  if (day === 0 || day === 6) return false;
  const iso = date.toISOString().split("T")[0];
  return !NSE_HOLIDAYS_2026.has(iso!);
}

export function getLastTradingDate(fromDate?: Date): string {
  const d = fromDate ? new Date(fromDate) : new Date();
  // Convert to IST
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(d.getTime() + istOffset - d.getTimezoneOffset() * 60000);

  // If before 9:15 AM IST, use previous day as starting point
  const hours = ist.getHours();
  const mins = ist.getMinutes();
  if (hours < 9 || (hours === 9 && mins < 15)) {
    ist.setDate(ist.getDate() - 1);
  }

  // Walk backwards to find a trading day
  for (let i = 0; i < 10; i++) {
    if (isTradingDay(ist)) {
      return ist.toISOString().split("T")[0]!;
    }
    ist.setDate(ist.getDate() - 1);
  }
  return ist.toISOString().split("T")[0]!;
}

export function getTargetDate(): string {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + istOffset - now.getTimezoneOffset() * 60000);
  const hours = ist.getHours();
  const mins = ist.getMinutes();

  // After 4 PM IST (market close at 3:30, buffer till 4), target is next trading day
  const afterClose = hours > 16 || (hours === 16 && mins >= 0);
  const todayTrading = isTradingDay(ist);

  if (afterClose && todayTrading) {
    // Find next trading day
    const next = new Date(ist);
    for (let i = 1; i <= 10; i++) {
      next.setDate(ist.getDate() + i);
      if (isTradingDay(next)) return next.toISOString().split("T")[0]!;
    }
  }

  if (!todayTrading) {
    // Weekend/holiday — find next trading day
    const next = new Date(ist);
    for (let i = 1; i <= 10; i++) {
      next.setDate(ist.getDate() + i);
      if (isTradingDay(next)) return next.toISOString().split("T")[0]!;
    }
  }

  // During market hours — target is today (picks generated from yesterday's close)
  return ist.toISOString().split("T")[0]!;
}

export interface NSEBhavEntry {
  symbol: string;
  series: string;
  open: number;
  high: number;
  low: number;
  close: number;
  prevClose: number;
  change: number;
  changePct: number;
  volume: number;
  value: number; // turnover in lakhs
  totalTrades: number;
}

export interface NSEDeliveryEntry {
  symbol: string;
  deliveryQty: number;
  deliveryPct: number;
  tradedQty: number;
}

export interface NSEBulkDeal {
  symbol: string;
  clientName: string;
  tradeType: "BUY" | "SELL";
  quantity: number;
  price: number;
  date: string;
}

export interface NSEBlockDeal {
  symbol: string;
  clientName: string;
  tradeType: "BUY" | "SELL";
  quantity: number;
  price: number;
  date: string;
}

export interface NSEMarketActivity {
  fii_buy: number;
  fii_sell: number;
  fii_net: number;
  dii_buy: number;
  dii_sell: number;
  dii_net: number;
  as_of_date: string;
}

let _nseCookies: string = "";
let _nseCookieTime: number = 0;
const COOKIE_TTL = 2 * 60 * 1000;

async function getNSECookies(force = false): Promise<string> {
  const now = Date.now();
  if (!force && _nseCookies && now - _nseCookieTime < COOKIE_TTL) return _nseCookies;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const sessionRes = await fetch("https://www.nseindia.com", {
      headers: {
        ...NSE_HEADERS,
        "Cache-Control": "no-cache",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    // Extract all set-cookie headers
    const allCookies: string[] = [];
    sessionRes.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") {
        const cookiePart = value.split(";")[0];
        if (cookiePart) allCookies.push(cookiePart);
      }
    });

    // Also try getSetCookie if available
    if (typeof (sessionRes.headers as any).getSetCookie === "function") {
      for (const c of (sessionRes.headers as any).getSetCookie()) {
        const cookiePart = c.split(";")[0];
        if (cookiePart && !allCookies.includes(cookiePart)) allCookies.push(cookiePart);
      }
    }

    _nseCookies = allCookies.join("; ");
    _nseCookieTime = now;
    console.log(`NSE session cookies obtained: ${allCookies.length} cookies`);
    return _nseCookies;
  } catch (e: any) {
    console.warn("Failed to get NSE cookies:", e.message);
    return _nseCookies; // return stale if available
  }
}

export async function nseFetch(url: string, retries = 3): Promise<any> {
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      if (attempt > 0) {
        await new Promise(r => setTimeout(r, 800 * attempt));
      }
      const cookies = await getNSECookies(attempt > 0);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(url, {
        headers: {
          ...NSE_HEADERS,
          Cookie: cookies,
          Referer: "https://www.nseindia.com/",
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 401 || res.status === 403) {
        _nseCookies = "";
        _nseCookieTime = 0;
        lastErr = new Error(`NSE API ${res.status}: auth failed on attempt ${attempt + 1}`);
        continue;
      }
      if (!res.ok) throw new Error(`NSE API ${res.status}: ${url}`);
      const json = await res.json();
      if (json && typeof json === "object") return json;
      throw new Error("NSE returned invalid JSON");
    } catch (e: any) {
      lastErr = e;
      console.warn(`NSE fetch attempt ${attempt + 1}/${retries + 1} failed for ${url}:`, e.message);
    }
  }
  throw lastErr || new Error(`NSE fetch failed after ${retries + 1} attempts: ${url}`);
}

/** Fetch an NSE endpoint/archive that returns XML or another text payload. */
export async function nseFetchText(url: string, retries = 3): Promise<string> {
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      if (attempt > 0) await new Promise(r => setTimeout(r, 800 * attempt));
      const cookies = await getNSECookies(attempt > 0);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(url, {
        headers: { ...NSE_HEADERS, Cookie: cookies, Referer: "https://www.nseindia.com/" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status === 401 || res.status === 403) {
        _nseCookies = "";
        _nseCookieTime = 0;
        lastErr = new Error(`NSE archive ${res.status}: auth failed on attempt ${attempt + 1}`);
        continue;
      }
      // A missing XBRL archive is permanent for that filing; retrying it four
      // times only slows ticker analysis and floods the dev log.
      if (res.status === 400 || res.status === 404 || res.status === 410) {
        throw new Error(`NSE archive ${res.status}: ${url}`);
      }
      if (!res.ok) throw new Error(`NSE archive ${res.status}: ${url}`);
      const text = await res.text();
      if (text.trim()) return text;
      throw new Error("NSE returned an empty text payload");
    } catch (e: any) {
      lastErr = e;
      if (/^NSE archive (400|404|410):/.test(String(e?.message || ""))) throw e;
      console.warn(`NSE text fetch attempt ${attempt + 1}/${retries + 1} failed for ${url}:`, e.message);
    }
  }
  throw lastErr || new Error(`NSE text fetch failed after ${retries + 1} attempts: ${url}`);
}

function isEligibleSymbol(symbol: string, series: string): boolean {
  const s = symbol.trim().toUpperCase();
  const normalizedSeries = series.trim().toUpperCase();
  if (!s || s.length > 30 || !/^[A-Z0-9&-]+$/.test(s)) return false;
  if (normalizedSeries !== "EQ" && normalizedSeries !== "BE") return false;
  if (/-(RE|RS|PP|R|RIGHTS?)$/i.test(s)) return false;
  if (/^(NIFTY|BANKNIFTY|FINNIFTY|SENSEX|MIDCAP|CNX)/i.test(s)) return false;
  return true;
}

function mapToEntry(d: any): NSEBhavEntry | null {
  const symbol = d.symbol || d.metadata?.symbol;
  const series = String(d.series || d.metadata?.series || "EQ").toUpperCase();
  if (!symbol || !isEligibleSymbol(String(symbol), series)) return null;
  const close = d.lastPrice || d.close || d.ltp || d.iep || 0;
  if (!close || close <= 0) return null;
  const pctChange = d.pChange || d.perChange || 0;
  let prevClose = d.previousClose || d.prevClose || 0;
  if (!prevClose && pctChange && close) {
    prevClose = close / (1 + pctChange / 100);
  }
  const open = d.open || close;
  const high = d.dayHigh || d.high || close;
  const low = d.dayLow || d.low || close;
  return {
    symbol,
    series,
    open,
    high,
    low,
    close,
    prevClose,
    change: d.change || d.netPrice || (prevClose ? close - prevClose : 0),
    changePct: pctChange || (prevClose ? ((close - prevClose) / prevClose) * 100 : 0),
    volume: d.totalTradedVolume || d.quantityTraded || 0,
    value: d.totalTradedValue || 0,
    totalTrades: d.totalTrades || 0,
  };
}

/**
 * Fetch equity bhavcopy — OHLCV for all stocks today.
 * Uses multiple NSE endpoints with fallback chain.
 */
export async function fetchBhavcopy(): Promise<NSEBhavEntry[]> {
  return cached<NSEBhavEntry[]>("nse_bhavcopy_v2", DATA_TTL, async () => {
    const seen = new Set<string>();
    const entries: NSEBhavEntry[] = [];

    function addEntries(data: any[]) {
      for (const d of data) {
        const entry = mapToEntry(d);
        if (entry && !seen.has(entry.symbol)) {
          seen.add(entry.symbol);
          entries.push(entry);
        }
      }
    }

    // Strategy 1: All equity stocks (pre-open data covers the full equity market)
    try {
      const eqJson = await nseFetch("https://www.nseindia.com/api/market-data-pre-open?key=ALL");
      const eqData: any[] = eqJson.data || [];
      addEntries(eqData.map((d: any) => ({ ...d.metadata, ...(d.detail || {}) })));
    } catch (e: any) {
      console.warn("Pre-open ALL fetch failed:", e.message);
    }

    // Strategy 2: Gainers + losers (full OHLCV — best quality data for top movers)
    try {
      const [gJson, lJson] = await Promise.all([
        nseFetch("https://www.nseindia.com/api/live-analysis-variations?index=gainers").catch(() => ({ data: [] })),
        nseFetch("https://www.nseindia.com/api/live-analysis-variations?index=losers").catch(() => ({ data: [] })),
      ]);
      addEntries(gJson.NIFTY?.data || gJson.data || []);
      addEntries(lJson.NIFTY?.data || lJson.data || []);
    } catch (e: any) {
      console.warn("Gainers/losers fetch failed:", e.message);
    }

    // Strategy 3: Most active by volume (full OHLCV)
    try {
      const activeJson = await nseFetch("https://www.nseindia.com/api/live-analysis-most-active-securities?index=volume");
      addEntries(activeJson.data || []);
    } catch (e: any) {
      console.warn("Most active fetch failed:", e.message);
    }

    // Strategy 4: Most active by value
    try {
      const activeValJson = await nseFetch("https://www.nseindia.com/api/live-analysis-most-active-securities?index=value");
      addEntries(activeValJson.data || []);
    } catch (e: any) {
      console.warn("Most active value fetch failed:", e.message);
    }

    if (entries.length === 0) {
      throw new Error("All NSE data endpoints failed — no stock data could be fetched");
    }

    console.log(`Bhavcopy: fetched ${entries.length} stocks from NSE`);
    return entries;
  });
}

/**
 * Fetch delivery data from NSE
 */
export async function fetchDeliveryData(): Promise<NSEDeliveryEntry[]> {
  return cached<NSEDeliveryEntry[]>("nse_delivery_v2", DATA_TTL, async () => {
    try {
      // Pre-open data includes delivery info in metadata
      const json = await nseFetch("https://www.nseindia.com/api/market-data-pre-open?key=ALL");
      const data: any[] = json.data || [];

      return data
        .filter((d: any) => d.metadata?.symbol && d.metadata?.deliveryToTradedQuantity)
        .map((d: any) => ({
          symbol: d.metadata.symbol,
          deliveryQty: d.metadata.deliveryQuantity || 0,
          deliveryPct: d.metadata.deliveryToTradedQuantity || 0,
          tradedQty: d.metadata.totalTradedVolume || 0,
        }));
    } catch {
      return [];
    }
  });
}

/**
 * Fetch bulk deals from NSE
 */
export async function fetchBulkDeals(): Promise<NSEBulkDeal[]> {
  return cached<NSEBulkDeal[]>("nse_bulk_deals_v2", DATA_TTL, async () => {
    try {
      const json = await nseFetch("https://www.nseindia.com/api/snapshot-capital-market-largedeal");
      const data: any[] = json.BULK_DEALS_DATA || json.data || [];

      return data.map((d: any) => ({
        symbol: d.symbol || d.SYMBOL || "",
        clientName: d.clientName || d.CLIENT_NAME || "",
        tradeType: (d.buySell || d.BUY_SELL || "").toUpperCase().startsWith("B") ? "BUY" as const : "SELL" as const,
        quantity: parseInt(d.quantity || d.QUANTITY || d.qty || d.QTY || "0") || 0,
        price: parseFloat(d.tradePrice || d.TRADE_PRICE || d.watp || d.WATP ||  "0") || 0,
        date: d.dealDate || d.DEAL_DATE || d.date || "",
      })).filter(d => d.symbol);
    } catch {
      return [];
    }
  });
}

/**
 * Fetch block deals from NSE
 */
export async function fetchBlockDeals(): Promise<NSEBlockDeal[]> {
  return cached<NSEBlockDeal[]>("nse_block_deals_v2", DATA_TTL, async () => {
    try {
      const json = await nseFetch("https://www.nseindia.com/api/snapshot-capital-market-largedeal");
      const data: any[] = json.BLOCK_DEALS_DATA || [];

      return data.map((d: any) => ({
        symbol: d.symbol || d.SYMBOL || "",
        clientName: d.clientName || d.CLIENT_NAME || "",
        tradeType: (d.buySell || d.BUY_SELL || "").toUpperCase().startsWith("B") ? "BUY" as const : "SELL" as const,
        quantity: parseInt(d.quantity || d.QUANTITY || d.qty || d.QTY || "0") || 0,
        price: parseFloat(d.tradePrice || d.TRADE_PRICE || d.watp || d.WATP ||  "0") || 0,
        date: d.dealDate || d.DEAL_DATE || d.date || "",
      })).filter(d => d.symbol);
    } catch {
      return [];
    }
  });
}

/**
 * Fetch FII/DII activity
 */
export async function fetchFIIDIIActivity(): Promise<NSEMarketActivity | null> {
  return cached<NSEMarketActivity | null>("nse_fii_dii_v2", DATA_TTL, async () => {
    try {
      const json = await nseFetch("https://www.nseindia.com/api/fiidiiTradeReact");
      const rows: any[] = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.FIIDII_DATA)
            ? json.FIIDII_DATA
            : [];
      if (!rows.length) return null;

      let fii_buy = 0, fii_sell = 0, dii_buy = 0, dii_sell = 0;
      const dates: string[] = [];
      for (const entry of rows) {
        const cat = String(entry.category || entry.CATEGORY || "").toUpperCase();
        const buy = parseFloat(String(entry.buyValue || entry.BUY_VALUE || entry.buy_value || 0).replace(/,/g, "")) || 0;
        const sell = parseFloat(String(entry.sellValue || entry.SELL_VALUE || entry.sell_value || 0).replace(/,/g, "")) || 0;
        const date = entry.date || entry.DATE || entry.tradeDate || entry.tradingDate || entry.trade_date;
        if (date) dates.push(String(date));
        if (cat.includes("FII") || cat.includes("FPI")) {
          fii_buy += buy;
          fii_sell += sell;
        } else if (cat.includes("DII")) {
          dii_buy += buy;
          dii_sell += sell;
        }
      }

      return {
        fii_buy, fii_sell, fii_net: fii_buy - fii_sell,
        dii_buy, dii_sell, dii_net: dii_buy - dii_sell,
        as_of_date: dates[0] || getLastTradingDate(),
      };
    } catch {
      return null;
    }
  });
}

/**
 * Fetch most active by volume
 */
export async function fetchMostActive(): Promise<NSEBhavEntry[]> {
  return cached<NSEBhavEntry[]>("nse_most_active", DATA_TTL, async () => {
    try {
      const json = await nseFetch("https://www.nseindia.com/api/live-analysis-most-active-securities?index=volume");
      const data: any[] = json.data || [];
      return data
        .filter((d: any) => d.symbol)
        .slice(0, 30)
        .map((d: any) => ({
          symbol: d.symbol,
          series: "EQ",
          open: d.open || 0,
          high: d.dayHigh || 0,
          low: d.dayLow || 0,
          close: d.lastPrice || 0,
          prevClose: d.previousClose || 0,
          change: d.change || 0,
          changePct: d.pChange || 0,
          volume: d.totalTradedVolume || d.quantityTraded || 0,
          value: d.totalTradedValue || 0,
          totalTrades: 0,
        }));
    } catch {
      return [];
    }
  });
}

/**
 * Fetch gainers and losers
 */
export async function fetchGainersLosers(): Promise<{ gainers: NSEBhavEntry[]; losers: NSEBhavEntry[] }> {
  return cached<{ gainers: NSEBhavEntry[]; losers: NSEBhavEntry[] }>("nse_gainers_losers", DATA_TTL, async () => {
    try {
      const [gJson, lJson] = await Promise.all([
        nseFetch("https://www.nseindia.com/api/live-analysis-variations?index=gainers"),
        nseFetch("https://www.nseindia.com/api/live-analysis-variations?index=losers"),
      ]);

      const mapEntry = (d: any): NSEBhavEntry => ({
        symbol: d.symbol,
        series: "EQ",
        open: d.open || 0,
        high: d.dayHigh || 0,
        low: d.dayLow || 0,
        close: d.lastPrice || d.ltp || 0,
        prevClose: d.previousClose || 0,
        change: d.netPrice || d.change || 0,
        changePct: d.perChange || d.pChange || 0,
        volume: d.totalTradedVolume || 0,
        value: d.totalTradedValue || 0,
        totalTrades: 0,
      });

      return {
        gainers: ((gJson.NIFTY?.data || gJson.data || []) as any[]).filter((d: any) => d.symbol).map(mapEntry),
        losers: ((lJson.NIFTY?.data || lJson.data || []) as any[]).filter((d: any) => d.symbol).map(mapEntry),
      };
    } catch {
      return { gainers: [], losers: [] };
    }
  });
}
