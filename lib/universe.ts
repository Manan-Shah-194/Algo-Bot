import { all } from "./db";
import { cached } from "./cache";
import { NSE_FNO_STOCKS } from "./short-selling/fno";

const NSE_LIST_TTL = 24 * 60 * 60 * 1000; // 24 hours

async function fetchAllNSESymbols(): Promise<string[]> {
  return cached("nse_all_symbols_v2", NSE_LIST_TTL, async () => {
    const { fetchAllNSEEquityList } = await import("./next-day-picks/nse-data");
    const csvSymbols = await fetchAllNSEEquityList().catch(() => []);
    if (csvSymbols.length > 0) return csvSymbols;

    const url = "https://www.nseindia.in/api/market-data-pre-open?key=ALL";
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`NSE API failed: ${res.status}`);
    const json = await res.json();
    const data: { metadata: { symbol: string; series: string } }[] = json.data || [];
    const symbols: string[] = [];
    for (const entry of data) {
      const sym = entry.metadata?.symbol?.trim();
      const series = entry.metadata?.series;
      if (sym && series === "EQ" && sym.length <= 20 && /^[A-Z0-9&-]+$/i.test(sym)) {
        symbols.push(sym.toUpperCase());
      }
    }
    return symbols;
  });
}

const NIFTY_50: string[] = [
  "RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK",
  "HINDUNILVR", "ITC", "SBIN", "BHARTIARTL", "KOTAKBANK",
  "LT", "AXISBANK", "BAJFINANCE", "MARUTI", "HCLTECH",
  "SUNPHARMA", "TITAN", "WIPRO", "ASIANPAINT", "ULTRACEMCO",
  "TATAMOTORS", "NESTLEIND", "TATASTEEL", "POWERGRID", "NTPC",
  "ONGC", "ADANIPORTS", "COALINDIA", "JSWSTEEL", "TECHM",
  "BAJAJFINSV", "INDUSINDBK", "GRASIM", "CIPLA", "DRREDDY",
  "BRITANNIA", "DIVISLAB", "APOLLOHOSP", "EICHERMOT", "HEROMOTOCO",
  "TATACONSUM", "BPCL", "HINDALCO", "M&M", "SBILIFE",
  "HDFCLIFE", "BAJAJ-AUTO", "SHREECEM", "DABUR", "PIDILITIND",
];

const NIFTY_NEXT_50: string[] = [
  "ADANIENT", "AMBUJACEM", "BANDHANBNK", "BANKBARODA", "BERGEPAINT",
  "BIOCON", "BOSCHLTD", "CANBK", "COLPAL", "CONCOR",
  "DLF", "GAIL", "GODREJCP", "HAVELLS", "ICICIGI",
  "ICICIPRULI", "IGL", "INDHOTEL", "IOC", "IRCTC",
  "JINDALSTEL", "JUBLFOOD", "LICI", "LUPIN", "MARICO",
  "MCDOWELL-N", "MUTHOOTFIN", "NAUKRI", "OBEROIRLTY", "OFSS",
  "PEL", "PFC", "PIIND", "PNB", "POLYCAB",
  "RECLTD", "SAIL", "SIEMENS", "SRF", "TATAPOWER",
  "TORNTPHARM", "TRENT", "UPL", "VEDL", "ZOMATO",
  "ZYDUSLIFE", "HAL", "JIOFIN", "ABCAPITAL", "ACC",
];

const MIDCAP_SELECT: string[] = [
  "AARTIIND", "ABB", "ABFRL", "ALKEM", "ASTRAL",
  "AUROPHARMA", "BALKRISIND", "BEL", "BHEL", "CANFINHOME",
  "CHAMBLFERT", "COFORGE", "CROMPTON", "CUMMINSIND", "DEEPAKNTR",
  "DELHIVERY", "ESCORTS", "EXIDEIND", "FEDERALBNK", "GMRINFRA",
  "GNFC", "GUJGASLTD", "IDFCFIRSTB", "IRFC", "KALYANKJIL",
  "LAURUSLABS", "LICHSGFIN", "LTTS", "M&MFIN", "MANAPPURAM",
  "METROPOLIS", "MFSL", "MGL", "MINDTREE", "MPHASIS",
  "NAM-INDIA", "NATIONALUM", "NAVINFLUOR", "NMDC", "PAGEIND",
  "PERSISTENT", "PETRONET", "RBLBANK", "SOLARINDS", "SONACOMS",
  "SUNTV", "SYNGENE", "TATACHEM", "TATACOMM", "TATAELXSI",
];

const MIDCAP_100: string[] = [
  ...MIDCAP_SELECT,
  "APLAPOLLO", "ASHOKLEY", "BATAINDIA", "BHARATFORG", "BSE",
  "CASTROLIND", "CENTRALBK", "CGPOWER", "CHOLAFIN", "CLEAN",
  "COROMANDEL", "DALBHARAT", "DIXON", "ELGIEQUIP", "EMAMILTD",
  "ENDURANCE", "EQUITASBNK", "FORTIS", "GLENMARK", "GRINDWELL",
  "GSPL", "HONAUT", "HUDCO", "IDEA", "INDIANB",
  "INDIAMART", "IIFL", "JKCEMENT", "JSWENERGY", "KAJARIACER",
  "KPITTECH", "LALPATHLAB", "LINDEINDIA", "MAXHEALTH", "MOTILALOFS",
  "NHPC", "NLCINDIA", "OBEROI", "PGHH", "PHOENIX",
  "PRESTIGE", "PVRINOX", "RADICO", "RAJESHEXPO", "RAMCOCEM",
  "RELAXO", "SBICARD", "SCHAEFFLER", "SJVN", "SUPREMEIND",
];

const SMALLCAP_100: string[] = [
  "AAVAS", "AFFLE", "AMBER", "ANANDRATHI", "ANGELONE",
  "APARINDS", "APTUS", "ATUL", "BASF", "BALAMINES",
  "BAYERCROP", "BIKAJI", "BLUESTARCO", "BOMBDYEING", "BRIGADE",
  "CAMPUS", "CARBORUNIV", "CDSL", "CENTURYTEX", "CESC",
  "CHALET", "CMSINFO", "COCHINSHIP", "CRISIL", "CYIENT",
  "DCMSHRIRAM", "DEVYANI", "DOMS", "ECLERX", "ERIS",
  "FDC", "FINEORG", "FIVESTAR", "GALAXYSURF", "GARFIBRES",
  "GESHIP", "GHCL", "GILLETTE", "GLAXO", "GOCOLORS",
  "GPPL", "GRAPHITE", "GRSE", "GUJALKALI", "HAPPSTMNDS",
  "HATSUN", "HEG", "HINDCOPPER", "IIFLWAM", "INDIGOPNTS",
  "IRCON", "ISEC", "ITI", "JBCHEPHARM", "JWL",
  "JUSTDIAL", "KALPATPOWR", "KEI", "KSB", "LATENTVIEW",
  "LXCHEM", "MAHABANK", "MAHLIFE", "MAHSEAMLES", "MASTEK",
  "MAZDOCK", "MCX", "MEDANTA", "MIDHANI", "MMTC",
  "MOREPENLAB", "NATCOPHARM", "NIACL", "OLECTRA", "PNBHOUSING",
  "POLYMED", "PPLPHARMA", "PRSMJOHNSN", "RATNAMANI", "RITES",
  "ROUTE", "SAPPHIRE", "SHILPAMED", "SHYAMMETL", "SPARC",
  "STAR", "SUMICHEM", "SUVENPHAR", "SWSOLAR", "TATAINVEST",
  "TIINDIA", "THERMAX", "TIMKEN", "TRIDENT", "TRITURBINE",
  "TVSHLTD", "UCOBANK", "VAIBHAVGBL", "VGUARD", "WELCORP",
];

const BANK_NIFTY: string[] = [
  "HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK",
  "INDUSINDBK", "BANKBARODA", "PNB", "FEDERALBNK", "IDFCFIRSTB",
  "BANDHANBNK", "AUBANK",
];

const SENSEX_30: string[] = [
  "RELIANCE", "TCS", "HDFCBANK", "ICICIBANK", "BHARTIARTL",
  "INFY", "SBIN", "ITC", "HINDUNILVR", "LT",
  "BAJFINANCE", "KOTAKBANK", "MARUTI", "AXISBANK", "SUNPHARMA",
  "TITAN", "ADANIPORTS", "BAJAJFINSV", "NTPC", "TATAMOTORS",
  "HCLTECH", "POWERGRID", "ASIANPAINT", "M&M", "WIPRO",
  "ULTRACEMCO", "TATASTEEL", "TECHM", "JSWSTEEL", "INDUSINDBK",
];

const EXCLUDED_KINDS = new Set(["crypto"]);
export const INDEX_SYMBOLS = new Set([
  "NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCAP",
  "NIFTY50", "NIFTYIT", "NIFTYNEXT50", "NIFTYNXT50", "NIFTYMIDCAP",
  "MIDCPNIFTY", "INDIAVIX", "CNX500",
]);

export function isValidStock(symbol: string): boolean {
  const s = symbol.toUpperCase().trim().replace(/\.(NS|BO)$/i, "");
  if (!s || s.length > 24) return false;
  if (INDEX_SYMBOLS.has(s)) return false;
  if (/^(BTC|ETH|SOL|DOGE|XRP|ADA|DOT|AVAX|MATIC|SHIB|LINK|UNI)$/i.test(s)) return false;
  return true;
}

export type UniverseSource =
  | "watchlist" | "holdings" | "fno" | "nifty50" | "nifty_next50"
  | "midcap" | "midcap100" | "smallcap100" | "banknifty" | "nse_liquid"
  | "bse_sensex" | "bse100" | "all_bse"
  | "all_nse" | "all";

export async function getUniverse(source: UniverseSource = "all"): Promise<string[]> {
  const seen = new Set<string>();
  const tickers: string[] = [];

  function add(sym: string) {
    const s = sym.toUpperCase().trim();
    if (isValidStock(s) && !seen.has(s)) {
      seen.add(s);
      tickers.push(s);
    }
  }

  if (source === "watchlist" || source === "all") {
    try {
      const rows = await all<{ symbol: string; kind: string }>(
        "SELECT symbol, kind FROM fin_watchlist"
      );
      for (const r of rows) {
        if (!EXCLUDED_KINDS.has(r.kind)) add(r.symbol);
      }
    } catch { /* table might not exist yet */ }
  }

  if (source === "holdings" || source === "all") {
    try {
      const rows = await all<{ ticker: string }>(
        "SELECT DISTINCT ticker FROM holdings"
      );
      for (const r of rows) add(r.ticker);
    } catch { /* table might not exist yet */ }
  }

  if (source === "fno") {
    for (const s of NSE_FNO_STOCKS) add(s);
  }

  if (source === "nifty50" || source === "nse_liquid" || source === "all") {
    for (const s of NIFTY_50) add(s);
  }

  if (source === "nifty_next50" || source === "all") {
    for (const s of NIFTY_NEXT_50) add(s);
  }

  if (source === "midcap" || source === "all") {
    for (const s of MIDCAP_SELECT) add(s);
  }

  if (source === "banknifty") {
    for (const s of BANK_NIFTY) add(s);
  }

  if (source === "midcap100" || source === "all") {
    for (const s of MIDCAP_100) add(s);
  }

  if (source === "smallcap100" || source === "all") {
    for (const s of SMALLCAP_100) add(s);
  }

  const toBse = (s: string) => (s.includes(".") ? s : `${s}.BO`);

  if (source === "bse_sensex") {
    for (const s of SENSEX_30) add(toBse(s));
  }

  if (source === "bse100") {
    for (const s of Array.from(new Set([...SENSEX_30, ...NIFTY_50, ...NIFTY_NEXT_50])).slice(0, 100)) {
      add(toBse(s));
    }
  }

  if (source === "all_bse") {
    for (const s of [...SENSEX_30, ...NIFTY_50, ...NIFTY_NEXT_50, ...MIDCAP_100, ...SMALLCAP_100, ...BANK_NIFTY]) {
      add(toBse(s));
    }
  }

  if (source === "all_nse") {
    try {
      const nseSymbols = await fetchAllNSESymbols();
      for (const s of nseSymbols) add(s);
    } catch {
      // fallback: combine all hardcoded universes
      for (const s of [...NIFTY_50, ...NIFTY_NEXT_50, ...MIDCAP_100, ...SMALLCAP_100, ...BANK_NIFTY]) add(s);
    }
  }

  return tickers;
}
