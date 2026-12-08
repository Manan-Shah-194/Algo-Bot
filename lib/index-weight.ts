import { cached, getCached } from "./cache";
import {
  generateAINextDayPicks,
  getLastTradingDate,
  getTargetDate,
  type AINextDayReport,
} from "./next-day-picks";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const CONSTITUENTS_TTL = 30 * 60 * 1000;

export interface IndexConstituent {
  symbol: string;
  name: string;
  sector: string;
  weight: number;
  ltp: number;
  change: number;
  change_pct: number;
  contribution_pts: number;
}

export interface IndexWeightData {
  index: string;
  indexValue: number;
  indexChange: number;
  indexChangePct: number;
  timestamp: string;
  constituents: IndexConstituent[];
  top5Weight: number;
  top10Weight: number;
}

export interface TomorrowPick {
  symbol: string;
  name: string;
  action: "BUY" | "WATCH" | "AVOID";
  reasoning: string;
  expectedMove: string;
  confidence: number;
  entryPrice?: number;
  stopLossPrice?: number;
  targetPrice?: number;
  newsLabel?: string;
}

export interface TomorrowPrediction {
  marketOutlook: string;
  niftyDirection: "BULLISH" | "BEARISH" | "SIDEWAYS";
  expectedRange: string;
  picks: TomorrowPick[];
  keyDrivers: string[];
  risks: string[];
  generatedAt: string;
}

const NIFTY50_SYMBOLS = [
  { symbol: "RELIANCE", name: "Reliance Industries", sector: "Oil & Gas" },
  { symbol: "TCS", name: "Tata Consultancy Services", sector: "IT" },
  { symbol: "HDFCBANK", name: "HDFC Bank", sector: "Banking" },
  { symbol: "ICICIBANK", name: "ICICI Bank", sector: "Banking" },
  { symbol: "BHARTIARTL", name: "Bharti Airtel", sector: "Telecom" },
  { symbol: "INFY", name: "Infosys", sector: "IT" },
  { symbol: "SBI", name: "State Bank of India", sector: "Banking" },
  { symbol: "ITC", name: "ITC Limited", sector: "FMCG" },
  { symbol: "LICI", name: "LIC of India", sector: "Insurance" },
  { symbol: "HINDUNILVR", name: "Hindustan Unilever", sector: "FMCG" },
  { symbol: "LT", name: "Larsen & Toubro", sector: "Infrastructure" },
  { symbol: "BAJFINANCE", name: "Bajaj Finance", sector: "NBFC" },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank", sector: "Banking" },
  { symbol: "MARUTI", name: "Maruti Suzuki", sector: "Auto" },
  { symbol: "AXISBANK", name: "Axis Bank", sector: "Banking" },
  { symbol: "SUNPHARMA", name: "Sun Pharma", sector: "Pharma" },
  { symbol: "TITAN", name: "Titan Company", sector: "Consumer" },
  { symbol: "ADANIENT", name: "Adani Enterprises", sector: "Conglomerate" },
  { symbol: "BAJAJFINSV", name: "Bajaj Finserv", sector: "NBFC" },
  { symbol: "NTPC", name: "NTPC Limited", sector: "Power" },
  { symbol: "TATAMOTORS", name: "Tata Motors", sector: "Auto" },
  { symbol: "HCLTECH", name: "HCL Technologies", sector: "IT" },
  { symbol: "POWERGRID", name: "Power Grid Corp", sector: "Power" },
  { symbol: "ASIANPAINT", name: "Asian Paints", sector: "Consumer" },
  { symbol: "M&M", name: "Mahindra & Mahindra", sector: "Auto" },
  { symbol: "WIPRO", name: "Wipro", sector: "IT" },
  { symbol: "ULTRACEMCO", name: "UltraTech Cement", sector: "Cement" },
  { symbol: "ONGC", name: "ONGC", sector: "Oil & Gas" },
  { symbol: "TATASTEEL", name: "Tata Steel", sector: "Metals" },
  { symbol: "TECHM", name: "Tech Mahindra", sector: "IT" },
  { symbol: "JSWSTEEL", name: "JSW Steel", sector: "Metals" },
  { symbol: "HINDALCO", name: "Hindalco", sector: "Metals" },
  { symbol: "COALINDIA", name: "Coal India", sector: "Mining" },
  { symbol: "NESTLEIND", name: "Nestle India", sector: "FMCG" },
  { symbol: "INDUSINDBK", name: "IndusInd Bank", sector: "Banking" },
  { symbol: "TATACONSUM", name: "Tata Consumer", sector: "FMCG" },
  { symbol: "BAJAJ-AUTO", name: "Bajaj Auto", sector: "Auto" },
  { symbol: "ADANIPORTS", name: "Adani Ports", sector: "Infrastructure" },
  { symbol: "GRASIM", name: "Grasim Industries", sector: "Cement" },
  { symbol: "SBIN", name: "SBI", sector: "Banking" },
  { symbol: "CIPLA", name: "Cipla", sector: "Pharma" },
  { symbol: "DRREDDY", name: "Dr Reddys Labs", sector: "Pharma" },
  { symbol: "EICHERMOT", name: "Eicher Motors", sector: "Auto" },
  { symbol: "APOLLOHOSP", name: "Apollo Hospitals", sector: "Healthcare" },
  { symbol: "HEROMOTOCO", name: "Hero MotoCorp", sector: "Auto" },
  { symbol: "BPCL", name: "BPCL", sector: "Oil & Gas" },
  { symbol: "DIVISLAB", name: "Divis Labs", sector: "Pharma" },
  { symbol: "BRITANNIA", name: "Britannia", sector: "FMCG" },
  { symbol: "SBILIFE", name: "SBI Life Insurance", sector: "Insurance" },
  { symbol: "SHRIRAMFIN", name: "Shriram Finance", sector: "NBFC" },
];

const SENSEX_SYMBOLS = [
  { symbol: "RELIANCE", name: "Reliance Industries", sector: "Oil & Gas" },
  { symbol: "TCS", name: "Tata Consultancy Services", sector: "IT" },
  { symbol: "HDFCBANK", name: "HDFC Bank", sector: "Banking" },
  { symbol: "ICICIBANK", name: "ICICI Bank", sector: "Banking" },
  { symbol: "BHARTIARTL", name: "Bharti Airtel", sector: "Telecom" },
  { symbol: "INFY", name: "Infosys", sector: "IT" },
  { symbol: "SBI", name: "State Bank of India", sector: "Banking" },
  { symbol: "ITC", name: "ITC Limited", sector: "FMCG" },
  { symbol: "HINDUNILVR", name: "Hindustan Unilever", sector: "FMCG" },
  { symbol: "LT", name: "Larsen & Toubro", sector: "Infrastructure" },
  { symbol: "BAJFINANCE", name: "Bajaj Finance", sector: "NBFC" },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank", sector: "Banking" },
  { symbol: "MARUTI", name: "Maruti Suzuki", sector: "Auto" },
  { symbol: "AXISBANK", name: "Axis Bank", sector: "Banking" },
  { symbol: "SUNPHARMA", name: "Sun Pharma", sector: "Pharma" },
  { symbol: "TITAN", name: "Titan Company", sector: "Consumer" },
  { symbol: "HCLTECH", name: "HCL Technologies", sector: "IT" },
  { symbol: "ASIANPAINT", name: "Asian Paints", sector: "Consumer" },
  { symbol: "M&M", name: "Mahindra & Mahindra", sector: "Auto" },
  { symbol: "WIPRO", name: "Wipro", sector: "IT" },
  { symbol: "ULTRACEMCO", name: "UltraTech Cement", sector: "Cement" },
  { symbol: "TATAMOTORS", name: "Tata Motors", sector: "Auto" },
  { symbol: "NESTLEIND", name: "Nestle India", sector: "FMCG" },
  { symbol: "NTPC", name: "NTPC Limited", sector: "Power" },
  { symbol: "INDUSINDBK", name: "IndusInd Bank", sector: "Banking" },
  { symbol: "POWERGRID", name: "Power Grid Corp", sector: "Power" },
  { symbol: "TATASTEEL", name: "Tata Steel", sector: "Metals" },
  { symbol: "TECHM", name: "Tech Mahindra", sector: "IT" },
  { symbol: "JSWSTEEL", name: "JSW Steel", sector: "Metals" },
  { symbol: "ADANIPORTS", name: "Adani Ports", sector: "Infrastructure" },
];

const INDEX_MAP: Record<string, typeof NIFTY50_SYMBOLS> = {
  NIFTY: NIFTY50_SYMBOLS,
  SENSEX: SENSEX_SYMBOLS,
};

const YAHOO_INDEX: Record<string, string> = {
  NIFTY: "^NSEI",
  SENSEX: "^BSESN",
};

async function fetchQuote(symbol: string): Promise<{ ltp: number; change: number; change_pct: number } | null> {
  try {
    const yahooSym = symbol.includes("^") ? symbol : `${symbol}.NS`;
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=1d&interval=1d`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json();
    const meta = json.chart?.result?.[0]?.meta;
    if (!meta) return null;
    const ltp = meta.regularMarketPrice ?? 0;
    const prev = meta.chartPreviousClose ?? meta.previousClose ?? ltp;
    const change = ltp - prev;
    const change_pct = prev ? (change / prev) * 100 : 0;
    return { ltp, change, change_pct };
  } catch {
    return null;
  }
}

export async function getIndexWeights(index: string): Promise<IndexWeightData> {
  const key = index.toUpperCase();
  const constituents = INDEX_MAP[key];
  if (!constituents) throw new Error(`Unknown index: ${index}. Supported: NIFTY, SENSEX`);

  const indexQuote = await fetchQuote(YAHOO_INDEX[key]);
  const indexValue = indexQuote?.ltp ?? 0;
  const indexChange = indexQuote?.change ?? 0;
  const indexChangePct = indexQuote?.change_pct ?? 0;

  const results: IndexConstituent[] = [];

  const batchSize = 10;
  for (let i = 0; i < constituents.length; i += batchSize) {
    const batch = constituents.slice(i, i + batchSize);
    const quotes = await Promise.allSettled(
      batch.map(async (c) => {
        const q = await fetchQuote(c.symbol);
        return { ...c, quote: q };
      })
    );

    for (const result of quotes) {
      if (result.status === "fulfilled" && result.value.quote) {
        const { symbol, name, sector, quote } = result.value;
        results.push({
          symbol,
          name,
          sector,
          weight: 0,
          ltp: quote.ltp,
          change: quote.change,
          change_pct: quote.change_pct,
          contribution_pts: 0,
        });
      }
    }
  }

  // Estimate weights from market cap proxy (ltp as rough proxy, then normalize)
  // In reality weights come from NSE, but we approximate using relative market cap
  const totalMcap = results.reduce((s, r) => s + r.ltp, 0);
  if (totalMcap > 0) {
    for (const r of results) {
      r.weight = (r.ltp / totalMcap) * 100;
    }
  }

  // Recalculate based on known approximate free-float weights for top stocks
  applyKnownWeights(results, key);

  // Calculate contribution in index points
  const totalWeight = results.reduce((s, r) => s + r.weight, 0);
  for (const r of results) {
    const normalizedWeight = totalWeight > 0 ? r.weight / totalWeight : 0;
    r.contribution_pts = normalizedWeight * indexChange * (r.change_pct / 100) * (indexValue > 0 ? indexValue / Math.abs(indexChange || 1) : 1);
    // Simplified: contribution ≈ weight% × index_change × (stock_change / avg_change)
    r.contribution_pts = (r.weight / 100) * indexChange * (r.change_pct !== 0 ? r.change_pct / (indexChangePct || 1) : 0);
  }

  // Sort by weight descending
  results.sort((a, b) => b.weight - a.weight);

  const top5Weight = results.slice(0, 5).reduce((s, r) => s + r.weight, 0);
  const top10Weight = results.slice(0, 10).reduce((s, r) => s + r.weight, 0);

  return {
    index: key,
    indexValue,
    indexChange,
    indexChangePct,
    timestamp: new Date().toISOString(),
    constituents: results,
    top5Weight,
    top10Weight,
  };
}

function applyKnownWeights(constituents: IndexConstituent[], index: string) {
  // Approximate free-float weights as of mid-2025 (NIFTY 50)
  const NIFTY_WEIGHTS: Record<string, number> = {
    HDFCBANK: 9.5, RELIANCE: 8.8, ICICIBANK: 7.8, INFY: 5.8, TCS: 4.5,
    BHARTIARTL: 4.2, LT: 3.8, SBI: 3.2, ITC: 3.1, BAJFINANCE: 2.9,
    AXISBANK: 2.6, KOTAKBANK: 2.5, HINDUNILVR: 2.4, SUNPHARMA: 2.1, MARUTI: 1.9,
    TITAN: 1.8, TATAMOTORS: 1.7, M_M: 1.7, HCLTECH: 1.6, NTPC: 1.6,
    LICI: 1.5, ADANIENT: 1.4, POWERGRID: 1.3, BAJAJFINSV: 1.2, WIPRO: 1.1,
    ULTRACEMCO: 1.1, ASIANPAINT: 1.0, TATASTEEL: 1.0, ONGC: 1.0, TECHM: 0.9,
    NESTLEIND: 0.9, JSWSTEEL: 0.9, HINDALCO: 0.8, COALINDIA: 0.8, INDUSINDBK: 0.7,
    TATACONSUM: 0.7, CIPLA: 0.7, DRREDDY: 0.7, APOLLOHOSP: 0.7, GRASIM: 0.7,
    EICHERMOT: 0.6, BPCL: 0.6, HEROMOTOCO: 0.6, DIVISLAB: 0.5, BRITANNIA: 0.5,
    SBILIFE: 0.5, SHRIRAMFIN: 0.4, ADANIPORTS: 0.5, "BAJAJ-AUTO": 0.6,
  };

  const weights = index === "NIFTY" ? NIFTY_WEIGHTS : NIFTY_WEIGHTS; // same base for SENSEX subset

  for (const c of constituents) {
    const key = c.symbol.replace("&", "_");
    if (weights[key] !== undefined) {
      c.weight = weights[key];
    } else if (weights[c.symbol] !== undefined) {
      c.weight = weights[c.symbol];
    }
  }
}

export async function getTomorrowPrediction(indexData: IndexWeightData): Promise<TomorrowPrediction> {
  const dataDate = getLastTradingDate();
  const targetDate = getTargetDate();

  // Reuse the latest cached all_nse report if the user just ran a deep scan, else generate/load the unified report
  const cachedAllNse = getCached<AINextDayReport>(`ai_next_day_picks:v6:all_nse:${dataDate}:${targetDate}`);
  const report = cachedAllNse ?? (await generateAINextDayPicks("liquid"));

  const nameMap = new Map(indexData.constituents.map(c => [c.symbol.toUpperCase(), c.name]));
  const confScore = (conv: string) => (conv === "high" ? 82 : conv === "medium" ? 65 : 48);

  const picks: TomorrowPick[] = [
    ...report.top_bullish.map((p): TomorrowPick => ({
      symbol: p.symbol,
      name: nameMap.get(p.symbol) || p.symbol,
      action: "BUY",
      reasoning: p.reasoning,
      expectedMove: `${p.expected_move_pct.low >= 0 ? "+" : ""}${p.expected_move_pct.low}% to ${p.expected_move_pct.high >= 0 ? "+" : ""}${p.expected_move_pct.high}%`,
      confidence: confScore(p.conviction),
      entryPrice: p.entry_price,
      stopLossPrice: p.stop_loss_price,
      targetPrice: p.target_price,
      newsLabel: p.news_sentiment && p.news_sentiment.count > 0 ? p.news_sentiment.label : undefined,
    })),
    ...report.top_bearish.map((p): TomorrowPick => ({
      symbol: p.symbol,
      name: nameMap.get(p.symbol) || p.symbol,
      action: "AVOID",
      reasoning: p.reasoning,
      expectedMove: `${p.expected_move_pct.low}% to ${p.expected_move_pct.high}%`,
      confidence: confScore(p.conviction),
      entryPrice: p.entry_price,
      stopLossPrice: p.stop_loss_price,
      targetPrice: p.target_price,
      newsLabel: p.news_sentiment && p.news_sentiment.count > 0 ? p.news_sentiment.label : undefined,
    })),
  ];

  const regime = report.market_regime?.regime ?? "";
  let niftyDirection: TomorrowPrediction["niftyDirection"] = "SIDEWAYS";
  if (regime.includes("BULL") || (report.market_breadth.advances > report.market_breadth.declines * 1.25 && indexData.indexChangePct > 0.2)) {
    niftyDirection = "BULLISH";
  } else if (regime.includes("BEAR") || (report.market_breadth.declines > report.market_breadth.advances * 1.25 && indexData.indexChangePct < -0.2)) {
    niftyDirection = "BEARISH";
  }

  const bandPct = report.market_regime?.volatility_state === "high" ? 0.011 : 0.0075;
  const lowRange = Math.round(indexData.indexValue * (1 - bandPct));
  const highRange = Math.round(indexData.indexValue * (1 + bandPct));
  const expectedRange = indexData.indexValue > 0
    ? `${lowRange.toLocaleString("en-IN")} – ${highRange.toLocaleString("en-IN")}`
    : "N/A";

  const topMovers = [...indexData.constituents]
    .sort((a, b) => Math.abs(b.contribution_pts) - Math.abs(a.contribution_pts))
    .slice(0, 3)
    .map(c => `${c.symbol} (${c.change_pct >= 0 ? "+" : ""}${c.change_pct.toFixed(2)}%, ${c.weight.toFixed(1)}% weight)`);

  const topBullSector = report.top_sectors?.find(s => s.direction === "bullish");
  const keyDrivers = [
    ...(report.market_regime ? [`NIFTY Regime: ${report.market_regime.regime.replaceAll("_", " ")} (${report.market_regime.confidence}% conf)`] : []),
    ...(topBullSector ? [`Top rising sector for tomorrow: ${topBullSector.sector} (${topBullSector.advancing}/${topBullSector.stock_count} advancing, avg ${topBullSector.avg_change_pct >= 0 ? "+" : ""}${topBullSector.avg_change_pct}%)`] : []),
    report.fii_dii_summary !== "Not available" && report.fii_dii_summary !== "FII/DII data not available."
      ? report.fii_dii_summary
      : `Market Breadth: ${report.market_breadth.advances} advances vs ${report.market_breadth.declines} declines`,
    topMovers.length ? `Top ${indexData.index} drivers: ${topMovers.join(", ")}` : `${indexData.index} closed ${indexData.indexChangePct >= 0 ? "+" : ""}${indexData.indexChangePct.toFixed(2)}%`,
  ];

  const risks = [
    ...(report.market_regime?.volatility_state === "high" ? ["Elevated index volatility — keep strict stop-losses"] : []),
    `Overnight global cues or gap openings (>1%) can invalidate intraday R:R`,
    ...(report.top_bearish.length > 0 ? [`${report.top_bearish.length} bearish breakdown candidates flagged across NSE`] : ["Mixed breadth — avoid chasing extended moves at market open"]),
  ];

  return {
    marketOutlook: report.market_outlook,
    niftyDirection,
    expectedRange,
    picks,
    keyDrivers,
    risks,
    generatedAt: report.scan_time || new Date().toISOString(),
  };
}
