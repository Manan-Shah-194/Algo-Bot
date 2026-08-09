import { cached } from "./cache";

const QUOTE_TTL = 2 * 60 * 1000;
const HISTORY_TTL = 5 * 60 * 1000;
const CRYPTO_TTL = 2 * 60 * 1000;

const INDEX_ALIASES: Record<string, string> = {
  NIFTY: "^NSEI",
  BANKNIFTY: "^NSEBANK",
  SENSEX: "^BSESN",
  FINNIFTY: "^CNXFIN",
  MIDCAP: "^NSEMDCP50",
  NIFTYIT: "^CNXIT",
};

const CRYPTO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  MATIC: "matic-network",
  DOT: "polkadot",
  AVAX: "avalanche-2",
  LINK: "chainlink",
  LTC: "litecoin",
  SHIB: "shiba-inu",
  TON: "the-open-network",
  ATOM: "cosmos",
};

const YF_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
};

export function resolveYahoo(symbol: string): string {
  const up = symbol.toUpperCase();
  if (INDEX_ALIASES[up]) return INDEX_ALIASES[up];
  if (up.includes(".") || up.startsWith("^")) return up;
  return `${up}.NS`;
}

export interface Quote {
  symbol: string;
  ticker: string;
  name: string;
  exchange: string;
  ltp: number;
  prev_close: number;
  open: number;
  day_high: number;
  day_low: number;
  volume: number;
  week52_high: number;
  week52_low: number;
  change: number;
  change_pct: number;
  updated: string;
}

export async function fetchQuote(symbol: string): Promise<Quote> {
  return cached(`quote:${symbol.toUpperCase()}`, QUOTE_TTL, async () => {
    const ticker = resolveYahoo(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=2d`;
    const res = await fetch(url, { headers: YF_HEADERS, cache: "no-store" });
    if (!res.ok) throw new Error(`Yahoo Finance ${res.status} for ${ticker}`);
    const json = await res.json();
    const meta = json.chart?.result?.[0]?.meta;
    if (!meta) throw new Error(`No data returned for ${ticker}`);
    const ltp = meta.regularMarketPrice ?? meta.chartPreviousClose ?? 0;
    const prev = meta.previousClose ?? meta.chartPreviousClose ?? ltp;
    return {
      symbol: symbol.toUpperCase(),
      ticker,
      name: meta.longName || meta.shortName || symbol,
      exchange: meta.exchangeName || "",
      ltp,
      prev_close: prev,
      open: meta.regularMarketOpen ?? ltp,
      day_high: meta.regularMarketDayHigh ?? ltp,
      day_low: meta.regularMarketDayLow ?? ltp,
      volume: meta.regularMarketVolume ?? 0,
      week52_high: meta.fiftyTwoWeekHigh ?? ltp,
      week52_low: meta.fiftyTwoWeekLow ?? ltp,
      change: ltp - prev,
      change_pct: prev ? ((ltp - prev) / prev) * 100 : 0,
      updated: new Date().toISOString(),
    };
  });
}

export async function fetchHistory(symbol: string): Promise<number[]> {
  return cached(`history:${symbol.toUpperCase()}`, HISTORY_TTL, async () => {
    const ticker = resolveYahoo(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1y`;
    const res = await fetch(url, { headers: YF_HEADERS, cache: "no-store" });
    if (!res.ok) throw new Error(`Yahoo Finance ${res.status}`);
    const json = await res.json();
    const closes: (number | null)[] = json.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
    return closes.filter((v): v is number => v != null);
  });
}

import type { OHLCVBar } from "./indicators";
export type { OHLCVBar };

export async function fetchHistoryOHLCV(symbol: string, range: string = "1y"): Promise<OHLCVBar[]> {
  return cached(`historyOHLCV:${symbol.toUpperCase()}:${range}`, HISTORY_TTL, async () => {
    const ticker = resolveYahoo(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=${range}`;
    const res = await fetch(url, { headers: YF_HEADERS, cache: "no-store" });
    if (!res.ok) throw new Error(`Yahoo Finance ${res.status}`);
    const json = await res.json();
    const result = json.chart?.result?.[0];
    if (!result) return [];
    const q = result.indicators?.quote?.[0] || {};
    const ts: number[] = result.timestamp || [];
    const bars: OHLCVBar[] = [];
    for (let i = 0; i < ts.length; i++) {
      const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
      if (o == null || h == null || l == null || c == null) continue;
      bars.push({ open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
    }
    return bars;
  });
}

export interface CryptoQuote {
  symbol: string;
  name: string;
  ltp: number;
  change_24h: number;
  change_pct_24h: number;
  market_cap: number;
  volume_24h: number;
  high_24h: number;
  low_24h: number;
}

export function cryptoId(symbol: string): string {
  return CRYPTO_IDS[symbol.toUpperCase()] || symbol.toLowerCase();
}

export async function fetchCrypto(symbol: string): Promise<CryptoQuote> {
  return cached(`crypto:${symbol.toUpperCase()}`, CRYPTO_TTL, async () => {
    const id = cryptoId(symbol);
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=inr&ids=${encodeURIComponent(id)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
    const data = await res.json();
    if (!data.length) throw new Error(`No crypto data for ${symbol}`);
    const c = data[0];
    return {
      symbol: (c.symbol as string).toUpperCase(),
      name: c.name,
      ltp: c.current_price ?? 0,
      change_24h: c.price_change_24h ?? 0,
      change_pct_24h: c.price_change_percentage_24h ?? 0,
      market_cap: c.market_cap ?? 0,
      volume_24h: c.total_volume ?? 0,
      high_24h: c.high_24h ?? 0,
      low_24h: c.low_24h ?? 0,
    };
  });
}

// ── Scenario engine (ported from Python intel/scenarios.py) ──────────────────

function _ema(data: number[], period: number): number[] {
  if (!data.length) return [];
  const k = 2 / (period + 1);
  const out: number[] = [];
  let e = data[0];
  for (const v of data) { e = v * k + e * (1 - k); out.push(e); }
  return out;
}

function _rsi14(closes: number[]): number {
  if (closes.length < 15) return 50;
  let gains = 0, losses = 0;
  for (let i = 1; i <= 14; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  let ag = gains / 14, al = losses / 14;
  for (let i = 15; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * 13 + (d > 0 ? d : 0)) / 14;
    al = (al * 13 + (d < 0 ? -d : 0)) / 14;
  }
  if (al === 0) return 100;
  return 100 - 100 / (1 + ag / al);
}

export interface Scenario {
  p_up: number;
  p_nu: number;
  p_dn: number;
  most_likely: "bullish" | "neutral" | "bearish";
  move: number;
  band_up: number;
  band_dn: number;
  score: number;
}

export function analyzeScenario(closes: number[], hasEvent = false): Scenario {
  const ltp = closes.at(-1) ?? 0;
  if (closes.length < 30 || ltp === 0) {
    return { p_up: 0.33, p_nu: 0.34, p_dn: 0.33, most_likely: "neutral", move: 0.03, band_up: Math.round(ltp * 1.03), band_dn: Math.round(ltp * 0.97), score: 0 };
  }

  const ema20 = _ema(closes, 20).at(-1)!;
  const ema50 = _ema(closes, 50).at(-1)!;
  const ema200 = _ema(closes, 200).at(-1)!;
  const rsi = _rsi14(closes);

  const tail130 = closes.slice(-130);
  const mn6 = Math.min(...tail130);
  const mx6 = Math.max(...tail130);
  const rangePos = mx6 > mn6 ? (ltp - mn6) / (mx6 - mn6) : 0.5;

  const ret1m = closes.length >= 22 ? ltp / closes[closes.length - 22] - 1 : 0;

  let score = 0;
  if (ltp > ema20) score++;
  if (ltp > ema50) score++;
  if (ltp > ema200) score++;
  if (rsi > 50) score++;
  if (rangePos > 0.5) score++;
  if (ret1m > 0) score++;

  const norm = (score / 6) * 2 - 1;
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-x * 2.5));
  const rawUp = sigmoid(norm);
  const rawDn = 1 - sigmoid(norm + 0.3);
  const rawNu = Math.max(0, 1 - rawUp - rawDn);
  const tot = rawUp + rawNu + rawDn;
  const p_up = rawUp / tot;
  const p_nu = rawNu / tot;
  const p_dn = rawDn / tot;

  const recent = closes.slice(-22);
  const rets = recent.slice(1).map((v, i) => Math.log(v / recent[i]));
  const variance = rets.reduce((s, r) => s + r * r, 0) / rets.length;
  let move = Math.sqrt(variance * 5) * 1.5;
  if (hasEvent) move *= 1.8;
  move = Math.max(0.01, Math.min(0.25, move));

  const most_likely: Scenario["most_likely"] =
    p_up > p_dn && p_up > p_nu ? "bullish" :
    p_dn > p_up && p_dn > p_nu ? "bearish" : "neutral";

  return {
    p_up: Math.round(p_up * 100) / 100,
    p_nu: Math.round(p_nu * 100) / 100,
    p_dn: Math.round(p_dn * 100) / 100,
    most_likely,
    move: Math.round(move * 1000) / 1000,
    band_up: Math.round(ltp * (1 + move)),
    band_dn: Math.round(ltp * (1 - move)),
    score,
  };
}

