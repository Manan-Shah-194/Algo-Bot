import { cached } from "../cache";

const NSE_HOME_URL = "https://www.nseindia.in";
const NSE_ARCHIVE_ORIGIN = "https://nsearchives.nseindia.in";
const NSE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "same-origin",
};

/**
 * www.nseindia.com issues 301 redirects to www.nseindia.in, and standard fetch
 * strips Cookie/Referer on cross-domain redirects, causing Akamai timeouts.
 */
export function normalizeNSEUrl(rawUrl: string): string {
  return rawUrl
    .replace(/^https:\/\/www\.nseindia\.com(?=\/|$)/i, NSE_HOME_URL)
    .replace(/^https:\/\/nsearchives\.nseindia\.com(?=\/|$)/i, NSE_ARCHIVE_ORIGIN);
}

const DATA_TTL = 15 * 60 * 1000; // 15 min cache

// Known NSE holidays 2026 (add more as needed)
const NSE_HOLIDAYS_2026 = new Set([
  "2026-01-26", "2026-03-10", "2026-03-17", "2026-03-30", "2026-03-31",
  "2026-04-01", "2026-04-03", "2026-04-14", "2026-05-01", "2026-05-25",
  "2026-06-26", "2026-07-07", "2026-08-15", "2026-08-28", "2026-10-02",
  "2026-10-20", "2026-10-21", "2026-10-23", "2026-11-04", "2026-11-09",
  "2026-12-25",
]);

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toISTDate(date: Date = new Date()): Date {
  return new Date(date.getTime() + IST_OFFSET_MS);
}

export function isTradingDateISO(iso: string): boolean {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  if (day === 0 || day === 6) return false;
  return !NSE_HOLIDAYS_2026.has(iso);
}

export function isTradingDay(date: Date): boolean {
  return isTradingDateISO(toISTDate(date).toISOString().slice(0, 10));
}

function addDaysISO(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function getLastTradingDate(fromDate?: Date): string {
  const ist = toISTDate(fromDate ? new Date(fromDate) : new Date());
  const hours = ist.getUTCHours();
  const mins = ist.getUTCMinutes();
  let iso = ist.toISOString().slice(0, 10);

  // Before 9:15 AM IST, latest completed/active market session is the previous day
  if (hours < 9 || (hours === 9 && mins < 15)) {
    iso = addDaysISO(iso, -1);
  }

  for (let i = 0; i < 10; i++) {
    if (isTradingDateISO(iso)) return iso;
    iso = addDaysISO(iso, -1);
  }
  return iso;
}

export function getTargetDate(fromDate?: Date): string {
  const ist = toISTDate(fromDate ? new Date(fromDate) : new Date());
  const hours = ist.getUTCHours();
  const mins = ist.getUTCMinutes();
  let iso = ist.toISOString().slice(0, 10);

  // After NSE market close (15:35 IST buffer), target is the next trading day
  const afterClose = hours > 15 || (hours === 15 && mins >= 35);
  const todayTrading = isTradingDateISO(iso);

  if ((afterClose && todayTrading) || !todayTrading) {
    for (let i = 1; i <= 10; i++) {
      const next = addDaysISO(iso, i);
      if (isTradingDateISO(next)) return next;
    }
  }

  // During trading hours (or pre-market on a trading day) — target is today's session
  return iso;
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

export type NSECircuitGroup = "market_data" | "institutional" | "corporate";

let _nseCookies: string = "";
let _nseCookieTime: number = 0;
let _cookiePromise: Promise<string> | null = null;
const _blockedUntilByGroup: Record<NSECircuitGroup, number> = {
  market_data: 0,
  institutional: 0,
  corporate: 0,
};
const COOKIE_TTL = 2 * 60 * 1000;
const NSE_BLOCK_COOLDOWN_MS = 90 * 1000;

export function getNSECircuitGroup(url: string): NSECircuitGroup {
  if (/fiidiiTradeReact|snapshot-capital-market-largedeal/i.test(url)) return "institutional";
  if (/corporate-share-holdings|\/corporate\/xbrl\//i.test(url)) return "corporate";
  return "market_data";
}

export function isNSECircuitOpen(group: NSECircuitGroup = "market_data"): boolean {
  return Date.now() < _blockedUntilByGroup[group];
}

export function resetNSECircuitForTests(): void {
  _blockedUntilByGroup.market_data = 0;
  _blockedUntilByGroup.institutional = 0;
  _blockedUntilByGroup.corporate = 0;
}

async function getNSECookies(force = false): Promise<string> {
  const now = Date.now();
  if (!force && _nseCookies && now - _nseCookieTime < COOKIE_TTL) return _nseCookies;
  if (_cookiePromise) return _cookiePromise;

  _cookiePromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const sessionRes = await fetch(NSE_HOME_URL, {
        headers: {
          ...NSE_HEADERS,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Cache-Control": "no-cache",
        },
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timer);

      const allCookies: string[] = [];
      sessionRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") {
          const cookiePart = value.split(";")[0];
          if (cookiePart) allCookies.push(cookiePart);
        }
      });

      if (typeof (sessionRes.headers as any).getSetCookie === "function") {
        for (const c of (sessionRes.headers as any).getSetCookie()) {
          const cookiePart = c.split(";")[0];
          if (cookiePart && !allCookies.includes(cookiePart)) allCookies.push(cookiePart);
        }
      }

      _nseCookies = allCookies.join("; ");
      _nseCookieTime = Date.now();
      return _nseCookies;
    } catch (e: any) {
      console.warn("Failed to get NSE cookies:", e.message);
      return _nseCookies;
    } finally {
      _cookiePromise = null;
    }
  })();

  return _cookiePromise;
}

export async function nseFetch(url: string, retries = 1): Promise<any> {
  const targetUrl = normalizeNSEUrl(url);
  const group = getNSECircuitGroup(targetUrl);
  if (Date.now() < _blockedUntilByGroup[group]) {
    throw new Error(`NSE ${group} temporarily bypassed after recent timeout/block`);
  }

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      if (attempt > 0) {
        await new Promise(r => setTimeout(r, 600 * attempt));
      }
      const cookies = await getNSECookies(attempt > 0);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(targetUrl, {
        headers: {
          ...NSE_HEADERS,
          Cookie: cookies,
          Referer: `${NSE_HOME_URL}/`,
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
      if (!res.ok) throw new Error(`NSE API ${res.status}: ${targetUrl}`);
      const json = await res.json();
      if (json && typeof json === "object") {
        _blockedUntilByGroup[group] = 0;
        return json;
      }
      throw new Error("NSE returned invalid JSON");
    } catch (e: any) {
      lastErr = e;
      if (e?.name === "AbortError" || /abort|timed out|403|401/i.test(String(e?.message || ""))) {
        if (attempt === retries) {
          _blockedUntilByGroup[group] = Date.now() + NSE_BLOCK_COOLDOWN_MS;
        }
      }
    }
  }
  throw lastErr || new Error(`NSE fetch failed: ${targetUrl}`);
}

/** Fetch an NSE endpoint/archive that returns XML or another text payload. */
export async function nseFetchText(url: string, retries = 3): Promise<string> {
  const targetUrl = normalizeNSEUrl(url);
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      if (attempt > 0) await new Promise(r => setTimeout(r, 800 * attempt));
      const cookies = await getNSECookies(attempt > 0);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(targetUrl, {
        headers: { ...NSE_HEADERS, Cookie: cookies, Referer: `${NSE_HOME_URL}/` },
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
        throw new Error(`NSE archive ${res.status}: ${targetUrl}`);
      }
      if (!res.ok) throw new Error(`NSE archive ${res.status}: ${targetUrl}`);
      const text = await res.text();
      if (text.trim()) return text;
      throw new Error("NSE returned an empty text payload");
    } catch (e: any) {
      lastErr = e;
      if (/^NSE archive (400|404|410):/.test(String(e?.message || ""))) throw e;
      console.warn(`NSE text fetch attempt ${attempt + 1}/${retries + 1} failed for ${targetUrl}:`, e.message);
    }
  }
  throw lastErr || new Error(`NSE text fetch failed after ${retries + 1} attempts: ${targetUrl}`);
}

const NON_EQUITY_NAME_RE =
  /\b(ETF|MUTUAL\s*FUND|EXCHANGE\s*TRADED|INDEX\s*FUND|BEES|REIT|INVIT|LIQUID\s*FUND|GOLD\s*FUND|SILVER\s*ETF|SOVEREIGN|GOVT\s*SEC|G-?SEC|DEBENTURE|NCD)\b|\bMF\s*[-–]/i;

const NON_EQUITY_SYMBOL_RE =
  /(BEES|IETF|ETF|GSEC|LIQUIDCASE|LIQUIDADD|LIQUID|GOLDBEES|SILVERBEES)$/i;

const KNOWN_ETF_OR_INDEX_RE =
  /^(NIFTY|BANKNIFTY|FINNIFTY|SENSEX|MIDCAP|CNX|EQUAL50|ESG|BIRLATOTAL|MAFANG|MON100|BHARAT22|CPSEETF|MASPTOP50|MODEFENCE|HEALTHY|SETF)/i;

export function isPureEquitySymbol(symbol: string, companyName?: string | null): boolean {
  const s = symbol.trim().toUpperCase().replace(/\.(NS|BO)$/i, "");
  if (!s || s.length > 30 || !/^[A-Z0-9&-]+$/.test(s)) return false;
  if (/-(RE|RS|PP|R|RIGHTS?)$/i.test(s)) return false;
  if (NON_EQUITY_SYMBOL_RE.test(s) || KNOWN_ETF_OR_INDEX_RE.test(s)) return false;
  if (companyName && NON_EQUITY_NAME_RE.test(companyName)) return false;
  return true;
}

function isEligibleSymbol(symbol: string, series: string, companyName?: string | null): boolean {
  const normalizedSeries = series.trim().toUpperCase();
  if (normalizedSeries !== "EQ" && normalizedSeries !== "BE") return false;
  return isPureEquitySymbol(symbol, companyName);
}

export function parseNseNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v == null) return 0;
  const raw = String(v).replace(/,/g, "").trim().toUpperCase();
  if (!raw || raw === "-" || raw === "NA") return 0;
  const crMatch = raw.match(/^(-?\d+(?:\.\d+)?)\s*(?:CR|CRORES?)$/);
  if (crMatch) return parseFloat(crMatch[1]!) * 10_000_000;
  const lakhMatch = raw.match(/^(-?\d+(?:\.\d+)?)\s*(?:L|LAC|LACS|LAKHS?)$/);
  if (lakhMatch) return parseFloat(lakhMatch[1]!) * 100_000;
  const kMatch = raw.match(/^(-?\d+(?:\.\d+)?)\s*K$/);
  if (kMatch) return parseFloat(kMatch[1]!) * 1_000;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

function mapToEntry(d: any): NSEBhavEntry | null {
  const symbol = d.symbol || d.metadata?.symbol;
  const series = String(d.series || d.metadata?.series || "EQ").toUpperCase();
  const companyName = d.companyName || d.meta?.companyName || d.metadata?.companyName || null;
  if (!symbol || !isEligibleSymbol(String(symbol), series, companyName)) return null;
  const close = parseNseNumber(d.lastPrice ?? d.close ?? d.ltp ?? d.iep);
  if (!close || close <= 0) return null;
  const pctChange = parseNseNumber(d.pChange ?? d.perChange);
  let prevClose = parseNseNumber(d.previousClose ?? d.prevClose ?? d.prev_price);
  if (!prevClose && pctChange && close) {
    prevClose = close / (1 + pctChange / 100);
  }
  const open = parseNseNumber(d.open ?? d.open_price) || close;
  const high = parseNseNumber(d.dayHigh ?? d.high ?? d.high_price) || close;
  const low = parseNseNumber(d.dayLow ?? d.low ?? d.low_price) || close;
  const change = parseNseNumber(d.change ?? d.netPrice ?? d.net_price) || (prevClose ? close - prevClose : 0);
  return {
    symbol,
    series,
    open,
    high,
    low,
    close,
    prevClose,
    change,
    changePct: pctChange || (prevClose ? ((close - prevClose) / prevClose) * 100 : 0),
    volume: parseNseNumber(d.totalTradedVolume ?? d.quantityTraded ?? d.trade_quantity ?? d.volume),
    value: parseNseNumber(d.totalTradedValue ?? d.turnover),
    totalTrades: parseNseNumber(d.totalTrades),
  };
}

/** Parse NSE sec_bhavdata_full_DDMMYYYY.csv into bhavcopy + delivery entries. */
export function parseSecBhavdataCsv(csvText: string): {
  bhav: NSEBhavEntry[];
  delivery: NSEDeliveryEntry[];
} {
  const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return { bhav: [], delivery: [] };

  const headers = lines[0]!.split(",").map(h => h.trim().toUpperCase());
  const idx = (name: string) => headers.indexOf(name);
  const iSym = idx("SYMBOL");
  const iSer = idx("SERIES");
  const iPrev = idx("PREV_CLOSE");
  const iOpen = idx("OPEN_PRICE");
  const iHigh = idx("HIGH_PRICE");
  const iLow = idx("LOW_PRICE");
  const iClose = idx("CLOSE_PRICE");
  const iVol = idx("TTL_TRD_QNTY");
  const iTurn = idx("TURNOVER_LACS");
  const iTrades = idx("NO_OF_TRADES");
  const iDelivQty = idx("DELIV_QTY");
  const iDelivPer = idx("DELIV_PER");

  if (iSym < 0 || iClose < 0) return { bhav: [], delivery: [] };

  const bhav: NSEBhavEntry[] = [];
  const delivery: NSEDeliveryEntry[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split(",").map(c => c.trim());
    const symbol = (cols[iSym] || "").toUpperCase();
    const series = (iSer >= 0 ? cols[iSer] : "EQ")!.toUpperCase();
    if (!isEligibleSymbol(symbol, series)) continue;

    const close = parseFloat(cols[iClose] || "0");
    const prevClose = parseFloat((iPrev >= 0 ? cols[iPrev] : "0") || "0");
    if (!Number.isFinite(close) || close <= 0) continue;

    const open = parseFloat((iOpen >= 0 ? cols[iOpen] : "") || "") || close;
    const high = parseFloat((iHigh >= 0 ? cols[iHigh] : "") || "") || close;
    const low = parseFloat((iLow >= 0 ? cols[iLow] : "") || "") || close;
    const volume = parseInt((iVol >= 0 ? cols[iVol] : "0") || "0", 10) || 0;
    const value = parseFloat((iTurn >= 0 ? cols[iTurn] : "0") || "0") || 0;
    const totalTrades = parseInt((iTrades >= 0 ? cols[iTrades] : "0") || "0", 10) || 0;
    const change = prevClose > 0 ? close - prevClose : 0;
    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

    bhav.push({
      symbol,
      series,
      open,
      high,
      low,
      close,
      prevClose: prevClose || close,
      change,
      changePct,
      volume,
      value,
      totalTrades,
    });

    const delivPct = parseFloat((iDelivPer >= 0 ? cols[iDelivPer] : "") || "");
    const delivQty = parseInt((iDelivQty >= 0 ? cols[iDelivQty] : "0") || "0", 10) || 0;
    if (Number.isFinite(delivPct) && delivPct > 0) {
      delivery.push({
        symbol,
        deliveryQty: delivQty,
        deliveryPct: delivPct,
        tradedQty: volume,
      });
    }
  }

  return { bhav, delivery };
}

async function fetchArchiveBhavdata(dateIso: string): Promise<{
  bhav: NSEBhavEntry[];
  delivery: NSEDeliveryEntry[];
} | null> {
  return cached(`nse_archive_bhav:${dateIso}`, DATA_TTL, async () => {
    const [yyyy, mm, dd] = dateIso.split("-");
    if (!yyyy || !mm || !dd) return null;
    const url = `${NSE_ARCHIVE_ORIGIN}/products/content/sec_bhavdata_full_${dd}${mm}${yyyy}.csv`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(url, {
        headers: {
          "User-Agent": NSE_HEADERS["User-Agent"],
          Accept: "text/csv,text/plain,*/*",
          Referer: `${NSE_HOME_URL}/`,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const text = await res.text();
      const parsed = parseSecBhavdataCsv(text);
      return parsed.bhav.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  });
}

/** Fetch full NSE equity symbol list from NSE's official static EQUITY_L.csv archive. */
export async function fetchAllNSEEquityList(): Promise<string[]> {
  return cached<string[]>("nse_equity_l_csv", 24 * 60 * 60 * 1000, async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${NSE_ARCHIVE_ORIGIN}/content/equities/EQUITY_L.csv`, {
        headers: {
          "User-Agent": NSE_HEADERS["User-Agent"],
          Accept: "text/csv,text/plain,*/*",
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return [];
      const text = await res.text();
      const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
      if (lines.length < 2) return [];
      const headers = lines[0]!.split(",").map(h => h.trim().toUpperCase());
      const symIdx = headers.indexOf("SYMBOL");
      const serIdx = headers.indexOf("SERIES");
      if (symIdx < 0) return [];
      const symbols: string[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i]!.split(",").map(c => c.trim());
        const sym = (cols[symIdx] || "").toUpperCase();
        const ser = (serIdx >= 0 ? cols[serIdx] : "EQ")!.toUpperCase();
        if (isEligibleSymbol(sym, ser)) symbols.push(sym);
      }
      return Array.from(new Set(symbols));
    } catch {
      return [];
    }
  });
}

/**
 * Fetch equity bhavcopy — OHLCV for all stocks today.
 * Tries NSE's official daily bhavdata CSV archive first, then NSE live endpoints.
 */
export async function fetchBhavcopy(): Promise<NSEBhavEntry[]> {
  const dateIso = getLastTradingDate();
  return cached<NSEBhavEntry[]>(`nse_bhavcopy_v4:${dateIso}`, DATA_TTL, async () => {
    // Strategy 0: Official NSE EOD full bhavdata CSV archive (includes all EQ stocks + delivery %)
    const archive = await fetchArchiveBhavdata(dateIso);
    if (archive && archive.bhav.length > 0) {
      console.log(`Bhavcopy: fetched ${archive.bhav.length} stocks from NSE archive CSV (${dateIso})`);
      return archive.bhav;
    }

    const bySymbol = new Map<string, NSEBhavEntry>();

    function addEntries(data: any[], overwrite = false) {
      for (const d of data) {
        const entry = mapToEntry(d);
        if (entry && (overwrite || !bySymbol.has(entry.symbol))) {
          bySymbol.set(entry.symbol, entry);
        }
      }
    }

    // Strategy 1: Pre-open covers the broad equity market (IEP / indicative prices)
    try {
      const eqJson = await nseFetch(`${NSE_HOME_URL}/api/market-data-pre-open?key=ALL`);
      const eqData: any[] = eqJson.data || [];
      addEntries(eqData.map((d: any) => ({ ...d.metadata, ...(d.detail || {}) })), false);
    } catch (e: any) {
      console.warn("Pre-open ALL fetch failed:", e.message);
    }

    // Strategies 2-4 provide full-day OHLCV and traded volume — overwrite pre-open entries.
    try {
      const [gJson, lJson] = await Promise.all([
        nseFetch(`${NSE_HOME_URL}/api/live-analysis-variations?index=gainers`).catch(() => ({ data: [] })),
        nseFetch(`${NSE_HOME_URL}/api/live-analysis-variations?index=losers`).catch(() => ({ data: [] })),
      ]);
      addEntries(gJson.NIFTY?.data || gJson.data || [], true);
      addEntries(lJson.NIFTY?.data || lJson.data || [], true);
    } catch (e: any) {
      console.warn("Gainers/losers fetch failed:", e.message);
    }

    try {
      const activeJson = await nseFetch(`${NSE_HOME_URL}/api/live-analysis-most-active-securities?index=volume`);
      addEntries(activeJson.data || [], true);
    } catch (e: any) {
      console.warn("Most active fetch failed:", e.message);
    }

    try {
      const activeValJson = await nseFetch(`${NSE_HOME_URL}/api/live-analysis-most-active-securities?index=value`);
      addEntries(activeValJson.data || [], true);
    } catch (e: any) {
      console.warn("Most active value fetch failed:", e.message);
    }

    const entries = [...bySymbol.values()];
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
  const dateIso = getLastTradingDate();
  return cached<NSEDeliveryEntry[]>(`nse_delivery_v3:${dateIso}`, DATA_TTL, async () => {
    const archive = await fetchArchiveBhavdata(dateIso);
    if (archive && archive.delivery.length > 0) {
      return archive.delivery;
    }

    try {
      // Pre-open data includes delivery info in metadata
      const json = await nseFetch(`${NSE_HOME_URL}/api/market-data-pre-open?key=ALL`);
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

async function persistInstitutionalSnapshot(key: string, payload: unknown): Promise<void> {
  if (!process.env.TURSO_DATABASE_URL) return;
  try {
    const { run } = await import("../db");
    await run(
      `CREATE TABLE IF NOT EXISTS institutional_cache (
        cache_key TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`
    );
    await run(
      `INSERT INTO institutional_cache (cache_key, payload, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, updated_at = datetime('now')`,
      [key, JSON.stringify(payload)]
    );
  } catch {
    // non-fatal DB fallback cache write
  }
}

async function readInstitutionalSnapshot<T>(key: string): Promise<T | null> {
  if (!process.env.TURSO_DATABASE_URL) return null;
  try {
    const { one } = await import("../db");
    const row = await one<{ payload: string }>(
      "SELECT payload FROM institutional_cache WHERE cache_key = ?",
      [key]
    );
    return row?.payload ? (JSON.parse(row.payload) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Fetch bulk deals from NSE
 */
export async function fetchBulkDeals(): Promise<NSEBulkDeal[]> {
  return cached<NSEBulkDeal[]>("nse_bulk_deals_v2", DATA_TTL, async () => {
    try {
      const json = await nseFetch(`${NSE_HOME_URL}/api/snapshot-capital-market-largedeal`);
      const data: any[] = json.BULK_DEALS_DATA || json.data || [];

      const deals = data.map((d: any) => ({
        symbol: d.symbol || d.SYMBOL || "",
        clientName: d.clientName || d.CLIENT_NAME || "",
        tradeType: (d.buySell || d.BUY_SELL || "").toUpperCase().startsWith("B") ? "BUY" as const : "SELL" as const,
        quantity: parseInt(d.quantity || d.QUANTITY || d.qty || d.QTY || "0") || 0,
        price: parseFloat(d.tradePrice || d.TRADE_PRICE || d.watp || d.WATP ||  "0") || 0,
        date: d.dealDate || d.DEAL_DATE || d.date || "",
      })).filter(d => d.symbol);
      if (deals.length > 0) void persistInstitutionalSnapshot("nse_bulk_deals_latest", deals);
      return deals;
    } catch {
      return (await readInstitutionalSnapshot<NSEBulkDeal[]>("nse_bulk_deals_latest")) ?? [];
    }
  });
}

/**
 * Fetch block deals from NSE
 */
export async function fetchBlockDeals(): Promise<NSEBlockDeal[]> {
  return cached<NSEBlockDeal[]>("nse_block_deals_v2", DATA_TTL, async () => {
    try {
      const json = await nseFetch(`${NSE_HOME_URL}/api/snapshot-capital-market-largedeal`);
      const data: any[] = json.BLOCK_DEALS_DATA || [];

      const deals = data.map((d: any) => ({
        symbol: d.symbol || d.SYMBOL || "",
        clientName: d.clientName || d.CLIENT_NAME || "",
        tradeType: (d.buySell || d.BUY_SELL || "").toUpperCase().startsWith("B") ? "BUY" as const : "SELL" as const,
        quantity: parseInt(d.quantity || d.QUANTITY || d.qty || d.QTY || "0") || 0,
        price: parseFloat(d.tradePrice || d.TRADE_PRICE || d.watp || d.WATP ||  "0") || 0,
        date: d.dealDate || d.DEAL_DATE || d.date || "",
      })).filter(d => d.symbol);
      if (deals.length > 0) void persistInstitutionalSnapshot("nse_block_deals_latest", deals);
      return deals;
    } catch {
      return (await readInstitutionalSnapshot<NSEBlockDeal[]>("nse_block_deals_latest")) ?? [];
    }
  });
}

/**
 * Fetch FII/DII activity
 */
export async function fetchFIIDIIActivity(): Promise<NSEMarketActivity | null> {
  return cached<NSEMarketActivity | null>("nse_fii_dii_v2", DATA_TTL, async () => {
    try {
      const json = await nseFetch(`${NSE_HOME_URL}/api/fiidiiTradeReact`);
      const rows: any[] = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.FIIDII_DATA)
            ? json.FIIDII_DATA
            : [];
      if (!rows.length) {
        return await readInstitutionalSnapshot<NSEMarketActivity>("nse_fii_dii_latest");
      }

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

      const activity: NSEMarketActivity = {
        fii_buy, fii_sell, fii_net: fii_buy - fii_sell,
        dii_buy, dii_sell, dii_net: dii_buy - dii_sell,
        as_of_date: dates[0] || getLastTradingDate(),
      };
      if (fii_buy + fii_sell + dii_buy + dii_sell > 0) {
        void persistInstitutionalSnapshot("nse_fii_dii_latest", activity);
      }
      return activity;
    } catch {
      return await readInstitutionalSnapshot<NSEMarketActivity>("nse_fii_dii_latest");
    }
  });
}

/**
 * Fetch most active by volume
 */
export async function fetchMostActive(): Promise<NSEBhavEntry[]> {
  return cached<NSEBhavEntry[]>("nse_most_active", DATA_TTL, async () => {
    try {
      const json = await nseFetch(`${NSE_HOME_URL}/api/live-analysis-most-active-securities?index=volume`);
      const data: any[] = json.data || [];
      return data
        .filter((d: any) => d.symbol)
        .slice(0, 30)
        .map((d: any): NSEBhavEntry => ({
          symbol: d.symbol,
          series: "EQ",
          open: parseNseNumber(d.open),
          high: parseNseNumber(d.dayHigh),
          low: parseNseNumber(d.dayLow),
          close: parseNseNumber(d.lastPrice),
          prevClose: parseNseNumber(d.previousClose),
          change: parseNseNumber(d.change),
          changePct: parseNseNumber(d.pChange),
          volume: parseNseNumber(d.totalTradedVolume ?? d.quantityTraded),
          value: parseNseNumber(d.totalTradedValue),
          totalTrades: parseNseNumber(d.totalTrades),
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
  return cached<{ gainers: NSEBhavEntry[]; losers: NSEBhavEntry[] }>("nse_gainers_losers_v2", 90_000, async () => {
    try {
      const [gJson, lJson] = await Promise.all([
        nseFetch(`${NSE_HOME_URL}/api/live-analysis-variations?index=gainers`).catch(() => null),
        nseFetch(`${NSE_HOME_URL}/api/live-analysis-variations?index=loosers`).catch(() =>
          nseFetch(`${NSE_HOME_URL}/api/live-analysis-variations?index=losers`).catch(() => null)
        ),
      ]);

      const extractBuckets = (json: any): NSEBhavEntry[] => {
        if (!json) return [];
        const raw = [
          ...(json.allSec?.data || []),
          ...(json.FOSec?.data || []),
          ...(json.SecGtr20?.data || []),
          ...(json.SecLwr20?.data || []),
          ...(json.NIFTY?.data || []),
          ...(json.data || []),
        ];
        const map = new Map<string, NSEBhavEntry>();
        for (const item of raw) {
          const mapped = mapToEntry(item);
          if (mapped && !map.has(mapped.symbol)) map.set(mapped.symbol, mapped);
        }
        return [...map.values()];
      };

      return {
        gainers: extractBuckets(gJson),
        losers: extractBuckets(lJson),
      };
    } catch {
      return { gainers: [], losers: [] };
    }
  });
}

export interface LiveMoverEntry extends NSEBhavEntry {
  week1VolRatio?: number;
  sources: string[];
}

/**
 * Fetches live intraday NSE movers (volume gainers + most active by vol/value + gainers/losers)
 * with a short 90-second cache for real-time ongoing momentum scanning.
 */
export async function fetchLiveMarketMovers(forceRefresh = false): Promise<{
  entries: LiveMoverEntry[];
  source: "nse_live" | "unavailable";
  timestamp: string;
}> {
  const fetchFn = async (): Promise<{
    entries: LiveMoverEntry[];
    source: "nse_live" | "unavailable";
    timestamp: string;
  }> => {
    const [volGainersJson, mostActiveVol, mostActiveValJson, gl, equityList] = await Promise.all([
      nseFetch(`${NSE_HOME_URL}/api/live-analysis-volume-gainers`).catch(() => null),
      fetchMostActive().catch(() => [] as NSEBhavEntry[]),
      nseFetch(`${NSE_HOME_URL}/api/live-analysis-most-active-securities?index=value`).catch(() => null),
      fetchGainersLosers().catch(() => ({ gainers: [] as NSEBhavEntry[], losers: [] as NSEBhavEntry[] })),
      fetchAllNSEEquityList().catch(() => [] as string[]),
    ]);
    const equitySet = equityList.length > 500 ? new Set(equityList.map(s => s.toUpperCase())) : null;

    const merged = new Map<string, LiveMoverEntry>();
    const upsert = (entry: NSEBhavEntry, src: string, week1VolRatio?: number) => {
      const key = entry.symbol.toUpperCase();
      if (!isPureEquitySymbol(key)) return;
      if (equitySet && !equitySet.has(key)) return;
      const existing = merged.get(key);
      if (!existing) {
        merged.set(key, {
          ...entry,
          symbol: key,
          week1VolRatio,
          sources: [src],
        });
      } else {
        if (!existing.sources.includes(src)) existing.sources.push(src);
        if (entry.high > existing.open && existing.high === existing.close) existing.high = entry.high;
        if (entry.low < existing.low && entry.low > 0) existing.low = entry.low;
        if (entry.volume > existing.volume) existing.volume = entry.volume;
        if (entry.value > existing.value) existing.value = entry.value;
        if (week1VolRatio && (!existing.week1VolRatio || week1VolRatio > existing.week1VolRatio)) {
          existing.week1VolRatio = week1VolRatio;
        }
      }
    };

    for (const item of volGainersJson?.data || []) {
      const mapped = mapToEntry(item);
      const ratio = parseNseNumber(item.week1volChange);
      if (mapped) upsert(mapped, "volume_gainer", ratio > 0 ? ratio : undefined);
    }
    for (const e of mostActiveVol) upsert(e, "most_active_vol");
    for (const item of mostActiveValJson?.data || []) {
      const mapped = mapToEntry(item);
      if (mapped) upsert(mapped, "most_active_val");
    }
    for (const e of gl.gainers) upsert(e, "gainer");
    for (const e of gl.losers) upsert(e, "loser");

    const entries = [...merged.values()];
    return {
      entries,
      source: entries.length > 0 ? "nse_live" : "unavailable",
      timestamp: new Date().toISOString(),
    };
  };

  if (forceRefresh) return fetchFn();
  return cached("nse_live_movers_v2", 90_000, fetchFn);
}
