// Natural Language Stock Screener — main entry point.
// Pipeline: Natural Language → Intent Parser → Filter Builder →
// Existing Stock Database → Existing Recommendation Engine enriches output.

import { parseScreenerQuery } from "./parser";
import { getProvider } from "../data-providers";
import { getRecommendation } from "../recommend";
import { cached } from "../cache";
import type { ScreenerResult, ScreenerResponse, ParsedIntent, ScreenerFilter } from "./types";

export type { ScreenerResponse, ScreenerResult, ParsedIntent } from "./types";

const SCREENER_UNIVERSE_TTL = 60 * 60 * 1000; // 1 hour

const DEFAULT_UNIVERSE = [
  "RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK",
  "HINDUNILVR", "ITC", "SBIN", "BHARTIARTL", "KOTAKBANK",
  "LT", "AXISBANK", "BAJFINANCE", "MARUTI", "HCLTECH",
  "SUNPHARMA", "TITAN", "WIPRO", "ASIANPAINT", "ULTRACEMCO",
  "TATAMOTORS", "NESTLEIND", "TATASTEEL", "POWERGRID", "NTPC",
  "ONGC", "ADANIPORTS", "COALINDIA", "JSWSTEEL", "TECHM",
  "BAJAJFINSV", "INDUSINDBK", "GRASIM", "CIPLA", "DRREDDY",
  "BRITANNIA", "DIVISLAB", "APOLLOHOSP", "EICHERMOT", "HEROMOTOCO",
  "TATACONSUM", "BPCL", "HINDALCO", "M&M", "SBILIFE",
  "HDFCLIFE", "BAJAJ-AUTO", "ADANIENT", "DLF", "VEDL",
  "ZOMATO", "HAL", "JIOFIN", "TRENT", "POLYCAB",
  "SIEMENS", "ABB", "PIIND", "GODREJCP", "HAVELLS",
  "LUPIN", "BIOCON", "JUBLFOOD", "COLPAL", "MARICO",
  "MUTHOOTFIN", "SAIL", "TATAPOWER", "TORNTPHARM", "PFC",
  "RECLTD", "IOC", "GAIL", "IRCTC", "INDHOTEL",
];

interface StockData {
  ticker: string;
  name: string;
  sector: string;
  industry: string;
  market_cap: number | null;
  ltp: number;
  change_pct: number;
  pe_ratio: number | null;
  pb_ratio: number | null;
  roe: number | null;
  roce: number | null;
  eps: number | null;
  revenue_growth: number | null;
  profit_growth: number | null;
  debt_to_equity: number | null;
  dividend_yield: number | null;
  week52_high: number | null;
  week52_low: number | null;
}

async function fetchStockData(ticker: string): Promise<StockData | null> {
  return cached(`screener_${ticker}`, SCREENER_UNIVERSE_TTL, async () => {
    const provider = getProvider();
    try {
      const [quote, fundamentals] = await Promise.all([
        provider.getQuote(ticker),
        provider.getFundamentals(ticker).catch(() => null),
      ]);

      return {
        ticker,
        name: quote.name || ticker,
        sector: fundamentals?.sector || "Unknown",
        industry: fundamentals?.industry || "Unknown",
        market_cap: fundamentals?.market_cap ?? null,
        ltp: quote.ltp,
        change_pct: quote.change_pct,
        pe_ratio: fundamentals?.pe_trailing ?? null,
        pb_ratio: fundamentals?.price_to_book ?? null,
        roe: fundamentals?.roe != null ? fundamentals.roe * 100 : null,
        roce: null,
        eps: fundamentals?.eps_trailing ?? null,
        revenue_growth: fundamentals?.revenue_growth != null ? fundamentals.revenue_growth * 100 : null,
        profit_growth: null,
        debt_to_equity: fundamentals?.debt_to_equity != null ? fundamentals.debt_to_equity / 100 : null,
        dividend_yield: fundamentals?.dividend_yield != null ? fundamentals.dividend_yield * 100 : null,
        week52_high: quote.week52_high ?? null,
        week52_low: quote.week52_low ?? null,
      };
    } catch {
      return null;
    }
  });
}

function matchesFilter(stock: StockData, filter: ScreenerFilter): boolean {
  const val = (stock as any)[filter.field];
  if (val == null) return false;

  switch (filter.operator) {
    case "gt": return val > (filter.value as number);
    case "lt": return val < (filter.value as number);
    case "gte": return val >= (filter.value as number);
    case "lte": return val <= (filter.value as number);
    case "eq": return val === filter.value;
    case "between": {
      const [lo, hi] = filter.value as number[];
      return val >= lo! && val <= hi!;
    }
    case "in": return (filter.value as string[]).includes(String(val).toLowerCase());
    default: return false;
  }
}

function matchesSector(stock: StockData, sectors: string[]): boolean {
  if (sectors.length === 0) return true;
  const stockSector = stock.sector.toLowerCase();
  return sectors.some(s => stockSector.includes(s.toLowerCase()));
}

export async function runScreener(query: string, enrichWithRecs = false): Promise<ScreenerResponse> {
  const parsed = parseScreenerQuery(query);
  const universe = DEFAULT_UNIVERSE;

  // Fetch data for all stocks in parallel
  const dataPromises = universe.map(ticker => fetchStockData(ticker));
  const allData = (await Promise.all(dataPromises)).filter((d): d is StockData => d !== null);

  // Apply filters
  let filtered = allData.filter(stock => {
    if (!matchesSector(stock, parsed.sectors)) return false;
    return parsed.filters.every(f => {
      if (f.field === "market_cap") {
        const mcCrore = stock.market_cap != null ? stock.market_cap / 10000000 : null;
        if (mcCrore == null) return false;
        const adjusted = { ...f };
        return matchesFilter({ ...stock, market_cap: mcCrore } as any, adjusted);
      }
      return matchesFilter(stock, f);
    });
  });

  // Sort
  if (parsed.sort_by) {
    filtered.sort((a, b) => {
      const aVal = (a as any)[parsed.sort_by!] ?? 0;
      const bVal = (b as any)[parsed.sort_by!] ?? 0;
      return parsed.sort_order === "desc" ? bVal - aVal : aVal - bVal;
    });
  }

  // Limit
  filtered = filtered.slice(0, parsed.limit);

  // Enrich with existing recommendation engine
  const results: ScreenerResult[] = [];
  if (enrichWithRecs && filtered.length <= 15) {
    const recPromises = filtered.map(async stock => {
      try {
        const rec = await getRecommendation(stock.ticker);
        return {
          ...stock,
          recommendation: { call: rec.call, score: rec.combined_score, confidence: rec.confidence },
          matched_filters: parsed.filters.map(f => f.label),
        };
      } catch {
        return { ...stock, matched_filters: parsed.filters.map(f => f.label) };
      }
    });
    results.push(...await Promise.all(recPromises));
  } else {
    results.push(...filtered.map(stock => ({
      ...stock,
      matched_filters: parsed.filters.map(f => f.label),
    })));
  }

  return {
    query,
    parsed,
    results,
    total_scanned: allData.length,
    generated_at: new Date().toISOString(),
  };
}
