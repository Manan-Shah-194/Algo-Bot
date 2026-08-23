import { cached } from "./cache";
import { geminiProvider } from "./chatbot/llm";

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
  const top20 = indexData.constituents.slice(0, 20);
  const gainers = [...indexData.constituents].sort((a, b) => b.change_pct - a.change_pct).slice(0, 5);
  const losers = [...indexData.constituents].sort((a, b) => a.change_pct - b.change_pct).slice(0, 5);

  const sectorPerf: Record<string, { totalWeight: number; avgChange: number; count: number }> = {};
  for (const c of indexData.constituents) {
    if (!sectorPerf[c.sector]) sectorPerf[c.sector] = { totalWeight: 0, avgChange: 0, count: 0 };
    sectorPerf[c.sector].totalWeight += c.weight;
    sectorPerf[c.sector].avgChange += c.change_pct;
    sectorPerf[c.sector].count++;
  }
  for (const s of Object.values(sectorPerf)) {
    s.avgChange = s.count > 0 ? s.avgChange / s.count : 0;
  }

  const prompt = `You are an expert Indian stock market analyst. Based on today's ${indexData.index} data, predict tomorrow's market direction and give actionable stock picks.

TODAY'S DATA:
- ${indexData.index}: ${indexData.indexValue.toFixed(2)} (${indexData.indexChangePct >= 0 ? "+" : ""}${indexData.indexChangePct.toFixed(2)}%)
- Top 5 stocks control ${indexData.top5Weight.toFixed(1)}% of index weight
- Top 10 stocks control ${indexData.top10Weight.toFixed(1)}% of index weight

TOP 20 BY WEIGHT:
${top20.map(c => `${c.symbol} (${c.weight.toFixed(1)}%): ₹${c.ltp.toFixed(2)} ${c.change_pct >= 0 ? "+" : ""}${c.change_pct.toFixed(2)}% | ${c.sector}`).join("\n")}

TODAY'S TOP GAINERS:
${gainers.map(c => `${c.symbol}: ${c.change_pct >= 0 ? "+" : ""}${c.change_pct.toFixed(2)}% (weight: ${c.weight.toFixed(1)}%)`).join("\n")}

TODAY'S TOP LOSERS:
${losers.map(c => `${c.symbol}: ${c.change_pct.toFixed(2)}% (weight: ${c.weight.toFixed(1)}%)`).join("\n")}

SECTOR BREAKDOWN:
${Object.entries(sectorPerf).sort((a, b) => b[1].totalWeight - a[1].totalWeight).map(([s, d]) => `${s}: ${d.totalWeight.toFixed(1)}% weight, avg change ${d.avgChange >= 0 ? "+" : ""}${d.avgChange.toFixed(2)}%`).join("\n")}

Respond in STRICT JSON format (no markdown, no backticks):
{
  "marketOutlook": "2-3 sentence overview of tomorrow's expected market behaviour",
  "niftyDirection": "BULLISH" | "BEARISH" | "SIDEWAYS",
  "expectedRange": "e.g. 24,200 - 24,450",
  "picks": [
    {
      "symbol": "TICKER",
      "name": "Company Name",
      "action": "BUY" | "WATCH" | "AVOID",
      "reasoning": "1-2 sentence reason based on today's data and weight dynamics",
      "expectedMove": "e.g. +1.5% to +2.5%",
      "confidence": 75
    }
  ],
  "keyDrivers": ["driver1", "driver2", "driver3"],
  "risks": ["risk1", "risk2"]
}

Give 5-7 picks. Focus on:
1. Heavy-weight stocks that moved significantly today (momentum continuation or mean reversion)
2. Sector rotation signals — which sectors are gaining weight/momentum
3. Stocks where today's move contradicts their weight importance (opportunity)
Be specific with price expectations and reasoning. This is for educational/informational purposes only.`;

  const response = await geminiProvider.generate(
    [{ role: "user", content: prompt }],
    { temperature: 0.4, max_tokens: 3000 }
  );

  try {
    const cleaned = response.content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    const parsed = JSON.parse(cleaned) as TomorrowPrediction;
    parsed.generatedAt = new Date().toISOString();
    return parsed;
  } catch {
    return {
      marketOutlook: "Unable to generate prediction. Please try again.",
      niftyDirection: "SIDEWAYS",
      expectedRange: "N/A",
      picks: [],
      keyDrivers: [],
      risks: [],
      generatedAt: new Date().toISOString(),
    };
  }
}
