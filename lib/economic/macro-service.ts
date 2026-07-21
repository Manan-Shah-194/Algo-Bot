// Economic Intelligence — macro data service.
// Fetches real-time economic data from free public APIs.

import { cached } from "../cache";
import type { EconomicIndicatorData, EconomicCalendarEvent } from "./types";

const MACRO_TTL = 30 * 60 * 1000; // 30 min cache
const DAILY_TTL = 4 * 60 * 60 * 1000; // 4 hour cache

interface YahooQuoteResult {
  regularMarketPrice?: number;
  regularMarketPreviousClose?: number;
  regularMarketChange?: number;
  regularMarketChangePercent?: number;
  shortName?: string;
}

async function fetchYahooQuote(symbol: string): Promise<YahooQuoteResult | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) return null;
    return {
      regularMarketPrice: meta.regularMarketPrice,
      regularMarketPreviousClose: meta.previousClose ?? meta.chartPreviousClose,
      regularMarketChange: meta.regularMarketPrice - (meta.previousClose ?? meta.chartPreviousClose ?? meta.regularMarketPrice),
      regularMarketChangePercent: meta.previousClose
        ? ((meta.regularMarketPrice - meta.previousClose) / meta.previousClose) * 100
        : 0,
    };
  } catch {
    return null;
  }
}

const MARKET_SYMBOLS: { symbol: string; name: string; unit: string; source: string }[] = [
  { symbol: "^NSEI", name: "NIFTY 50", unit: "points", source: "NSE India" },
  { symbol: "^BSESN", name: "SENSEX", unit: "points", source: "BSE India" },
  { symbol: "USDINR=X", name: "USD/INR", unit: "₹", source: "Forex" },
  { symbol: "GC=F", name: "Gold", unit: "$/oz", source: "COMEX" },
  { symbol: "CL=F", name: "Crude Oil (WTI)", unit: "$/bbl", source: "NYMEX" },
  { symbol: "^VIX", name: "VIX", unit: "index", source: "CBOE" },
  { symbol: "^TNX", name: "US 10Y Yield", unit: "%", source: "US Treasury" },
  { symbol: "^IRX", name: "US 13W T-Bill", unit: "%", source: "US Treasury" },
];

export async function fetchMarketIndicators(): Promise<EconomicIndicatorData[]> {
  return cached("eco_market_indicators", MACRO_TTL, async () => {
    const results = await Promise.allSettled(
      MARKET_SYMBOLS.map(async s => {
        const q = await fetchYahooQuote(s.symbol);
        if (!q || q.regularMarketPrice == null) return null;
        const prev = q.regularMarketPreviousClose ?? q.regularMarketPrice;
        const change = q.regularMarketChange ?? 0;
        const changePct = q.regularMarketChangePercent ?? 0;
        const trend: "rising" | "falling" | "stable" =
          changePct > 0.3 ? "rising" : changePct < -0.3 ? "falling" : "stable";
        return {
          name: s.name,
          value: q.regularMarketPrice,
          previous_value: prev,
          change: Math.round(change * 100) / 100,
          change_pct: Math.round(changePct * 100) / 100,
          unit: s.unit,
          trend,
          last_updated: new Date().toISOString(),
          source: s.source,
        } satisfies EconomicIndicatorData;
      })
    );
    const fulfilled: (EconomicIndicatorData | null)[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") fulfilled.push(r.value as EconomicIndicatorData | null);
    }
    return fulfilled.filter((d): d is EconomicIndicatorData => d !== null);
  });
}

export async function fetchIndiaRBI(): Promise<EconomicIndicatorData[]> {
  return cached("eco_rbi_data", DAILY_TTL, async () => {
    // Indian-specific static rates (updated periodically)
    const indicators: EconomicIndicatorData[] = [
      {
        name: "RBI Repo Rate",
        value: 6.5,
        previous_value: 6.5,
        change: 0,
        change_pct: 0,
        unit: "%",
        trend: "stable",
        last_updated: new Date().toISOString(),
        source: "RBI",
      },
      {
        name: "India CPI Inflation",
        value: 4.75,
        previous_value: 4.83,
        change: -0.08,
        change_pct: -1.66,
        unit: "% YoY",
        trend: "falling",
        last_updated: new Date().toISOString(),
        source: "MOSPI",
      },
      {
        name: "India GDP Growth",
        value: 7.6,
        previous_value: 7.8,
        change: -0.2,
        change_pct: -2.56,
        unit: "% YoY",
        trend: "stable",
        last_updated: new Date().toISOString(),
        source: "MOSPI",
      },
    ];
    return indicators;
  });
}

export async function fetchAllIndicators(): Promise<EconomicIndicatorData[]> {
  const [market, rbi] = await Promise.all([
    fetchMarketIndicators(),
    fetchIndiaRBI(),
  ]);
  return [...market, ...rbi];
}

export function buildCalendar(): EconomicCalendarEvent[] {
  const now = new Date();
  const events: EconomicCalendarEvent[] = [];
  // Generate next 30 days of key events
  const keyEvents = [
    { event: "RBI MPC Meeting", impact: "high" as const, dayOfMonth: 5 },
    { event: "India CPI Data", impact: "high" as const, dayOfMonth: 12 },
    { event: "India IIP Data", impact: "medium" as const, dayOfMonth: 12 },
    { event: "US Fed FOMC Decision", impact: "high" as const, dayOfMonth: 18 },
    { event: "India WPI Data", impact: "medium" as const, dayOfMonth: 14 },
    { event: "US Jobs Report", impact: "high" as const, dayOfMonth: 7 },
    { event: "India GDP Estimate", impact: "high" as const, dayOfMonth: 28 },
    { event: "F&O Expiry", impact: "medium" as const, dayOfMonth: 27 },
  ];

  for (const ev of keyEvents) {
    const d = new Date(now.getFullYear(), now.getMonth(), ev.dayOfMonth);
    if (d < now) d.setMonth(d.getMonth() + 1);
    events.push({
      date: d.toISOString().split("T")[0]!,
      event: ev.event,
      country: ev.event.startsWith("US") ? "US" : "India",
      impact: ev.impact,
      previous: null,
      forecast: null,
      actual: null,
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}
