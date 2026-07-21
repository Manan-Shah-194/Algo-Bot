import { cached } from "./cache";
import { resolveYahoo } from "./markets";

const SEARCH_TTL = 10 * 60 * 1000;
const FUNDAMENTALS_TTL = 30 * 60 * 1000;
const FINANCIALS_TTL = 60 * 60 * 1000;
const OHLC_TTL = 5 * 60 * 1000;
const CRUMB_TTL = 25 * 60 * 1000;

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// ── Cookie + crumb session (required by quoteSummary) ─────────────────────────

let session: { cookie: string; crumb: string; fetchedAt: number } | null = null;

async function getSession(force = false): Promise<{ cookie: string; crumb: string }> {
  if (!force && session && Date.now() - session.fetchedAt < CRUMB_TTL) return session;

  const cookieRes = await fetch("https://fc.yahoo.com", {
    headers: { "User-Agent": UA },
    redirect: "manual",
    cache: "no-store",
  });
  const setCookie = cookieRes.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";")[0];
  if (!cookie) throw new Error("Yahoo session: no cookie received");

  const crumbRes = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
    cache: "no-store",
  });
  const crumb = (await crumbRes.text()).trim();
  if (!crumbRes.ok || !crumb || crumb.includes("<")) {
    throw new Error(`Yahoo session: crumb fetch failed (${crumbRes.status})`);
  }

  session = { cookie, crumb, fetchedAt: Date.now() };
  return session;
}

async function quoteSummary(ticker: string, modules: string[]): Promise<any> {
  const call = async (force: boolean) => {
    const { cookie, crumb } = await getSession(force);
    const url =
      `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}` +
      `?modules=${modules.join(",")}&crumb=${encodeURIComponent(crumb)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Cookie: cookie },
      cache: "no-store",
    });
    return res;
  };

  let res = await call(false);
  if (res.status === 401 || res.status === 403) res = await call(true);
  if (!res.ok) throw new Error(`Yahoo quoteSummary ${res.status} for ${ticker}`);
  const json = await res.json();
  const result = json.quoteSummary?.result?.[0];
  if (!result) {
    throw new Error(json.quoteSummary?.error?.description || `No data for ${ticker}`);
  }
  return result;
}

// raw-value extractor: Yahoo wraps numbers as {raw, fmt}
const raw = (v: any): number | null => (typeof v?.raw === "number" ? v.raw : null);

// ── Symbol search ─────────────────────────────────────────────────────────────

export interface SearchResult {
  symbol: string;   // app-level symbol, e.g. RELIANCE or TATASTEEL.BO
  yahoo: string;    // full Yahoo ticker, e.g. RELIANCE.NS
  name: string;
  exchange: string; // NSE / BSE / index name
  type: string;     // EQUITY / INDEX
}

export async function searchSymbols(query: string): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  return cached(`yahoo:search:${q.toLowerCase()}`, SEARCH_TTL, async () => {
    const url =
      `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}` +
      `&quotesCount=15&newsCount=0&region=IN&lang=en-IN`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) throw new Error(`Yahoo search ${res.status}`);
    const json = await res.json();
    const quotes: any[] = json.quotes || [];

    const ranked = quotes
      .filter((it) => it.quoteType === "EQUITY" || it.quoteType === "INDEX")
      .map((it) => {
        const yahoo: string = it.symbol;
        const rank = yahoo.endsWith(".NS") ? 0 : yahoo.endsWith(".BO") ? 1 : it.quoteType === "INDEX" ? 2 : 3;
        return {
          symbol: yahoo.endsWith(".NS") ? yahoo.slice(0, -3) : yahoo,
          yahoo,
          name: it.longname || it.shortname || yahoo,
          exchange: it.exchDisp || it.exchange || "",
          type: it.quoteType,
          _rank: rank,
        };
      })
      .sort((a, b) => a._rank - b._rank);

    // collapse duplicate listings of the same company (NSE > BSE > foreign)
    const seen = new Set<string>();
    const results = [];
    for (const it of ranked) {
      const key = it.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const { _rank, ...rest } = it;
      results.push(rest);
    }
    return results;
  });
}

// ── Fundamentals ──────────────────────────────────────────────────────────────

export interface Fundamentals {
  symbol: string;
  name: string;
  currency: string;
  market_cap: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  eps_trailing: number | null;
  eps_forward: number | null;
  book_value: number | null;
  price_to_book: number | null;
  dividend_rate: number | null;
  dividend_yield: number | null; // fraction, e.g. 0.0592
  payout_ratio: number | null;
  beta: number | null;
  week52_high: number | null;
  week52_low: number | null;
  avg_volume: number | null;
  roe: number | null;            // fraction
  roa: number | null;
  profit_margin: number | null;
  operating_margin: number | null;
  revenue: number | null;
  revenue_growth: number | null;
  net_income: number | null;
  total_debt: number | null;
  debt_to_equity: number | null;
  total_cash: number | null;
  sector: string | null;
  industry: string | null;
  summary: string | null;
  website: string | null;
  employees: number | null;
}

export async function fetchFundamentals(symbol: string): Promise<Fundamentals> {
  const ticker = resolveYahoo(symbol);
  return cached(`yahoo:fund:${ticker}`, FUNDAMENTALS_TTL, async () => {
    const r = await quoteSummary(ticker, [
      "price",
      "summaryDetail",
      "defaultKeyStatistics",
      "financialData",
      "assetProfile",
    ]);
    const price = r.price || {};
    const sd = r.summaryDetail || {};
    const ks = r.defaultKeyStatistics || {};
    const fd = r.financialData || {};
    const ap = r.assetProfile || {};

    return {
      symbol: symbol.toUpperCase(),
      name: price.longName || price.shortName || symbol,
      currency: price.currency || "INR",
      market_cap: raw(price.marketCap) ?? raw(sd.marketCap),
      pe_trailing: raw(sd.trailingPE),
      pe_forward: raw(sd.forwardPE) ?? raw(ks.forwardPE),
      eps_trailing: raw(ks.trailingEps),
      eps_forward: raw(ks.forwardEps),
      book_value: raw(ks.bookValue),
      price_to_book: raw(ks.priceToBook),
      dividend_rate: raw(sd.dividendRate),
      dividend_yield: raw(sd.dividendYield),
      payout_ratio: raw(sd.payoutRatio),
      beta: raw(sd.beta),
      week52_high: raw(sd.fiftyTwoWeekHigh),
      week52_low: raw(sd.fiftyTwoWeekLow),
      avg_volume: raw(sd.averageVolume),
      roe: raw(fd.returnOnEquity),
      roa: raw(fd.returnOnAssets),
      profit_margin: raw(fd.profitMargins),
      operating_margin: raw(fd.operatingMargins),
      revenue: raw(fd.totalRevenue),
      revenue_growth: raw(fd.revenueGrowth),
      net_income: raw(ks.netIncomeToCommon),
      total_debt: raw(fd.totalDebt),
      debt_to_equity: raw(fd.debtToEquity),
      total_cash: raw(fd.totalCash),
      sector: ap.sector || null,
      industry: ap.industry || null,
      summary: ap.longBusinessSummary || null,
      website: ap.website || null,
      employees: ap.fullTimeEmployees ?? null,
    };
  });
}

// ── Financial statements ──────────────────────────────────────────────────────

export interface StatementRow {
  label: string;
  values: (number | null)[]; // aligned with periods
}

export interface Statement {
  periods: string[]; // e.g. ["2026", "2025", "2024", "2023"]
  rows: StatementRow[];
}

export interface Financials {
  symbol: string;
  income: Statement;
  balance: Statement;
  cashflow: Statement;
}

// Yahoo's legacy quoteSummary statement modules return mostly zeros now; the
// fundamentals-timeseries API is what carries real statement data (no auth needed).
const INCOME_FIELDS: [string, string][] = [
  ["annualTotalRevenue", "Total Revenue"],
  ["annualGrossProfit", "Gross Profit"],
  ["annualOperatingIncome", "Operating Income"],
  ["annualPretaxIncome", "Pre-tax Income"],
  ["annualTaxProvision", "Tax Expense"],
  ["annualNetIncome", "Net Income"],
  ["annualBasicEPS", "EPS (Basic)"],
];

const BALANCE_FIELDS: [string, string][] = [
  ["annualTotalAssets", "Total Assets"],
  ["annualCurrentAssets", "Current Assets"],
  ["annualCashAndCashEquivalents", "Cash & Equivalents"],
  ["annualTotalLiabilitiesNetMinorityInterest", "Total Liabilities"],
  ["annualCurrentLiabilities", "Current Liabilities"],
  ["annualTotalDebt", "Total Debt"],
  ["annualStockholdersEquity", "Shareholder Equity"],
];

const CASHFLOW_FIELDS: [string, string][] = [
  ["annualOperatingCashFlow", "Operating Cash Flow"],
  ["annualInvestingCashFlow", "Investing Cash Flow"],
  ["annualFinancingCashFlow", "Financing Cash Flow"],
  ["annualCapitalExpenditure", "Capital Expenditure"],
  ["annualFreeCashFlow", "Free Cash Flow"],
];

const ALL_TS_FIELDS = [...INCOME_FIELDS, ...BALANCE_FIELDS, ...CASHFLOW_FIELDS].map(
  ([key]) => key
);

function buildStatement(
  byType: Map<string, Map<string, number>>,
  periods: string[],
  fields: [string, string][]
): Statement {
  const rows = fields.map(([key, label]) => ({
    label,
    values: periods.map((p) => byType.get(key)?.get(p) ?? null),
  }));
  return { periods, rows: rows.filter((row) => row.values.some((v) => v != null)) };
}

export async function fetchFinancials(symbol: string): Promise<Financials> {
  const ticker = resolveYahoo(symbol);
  return cached(`yahoo:fin:${ticker}`, FINANCIALS_TTL, async () => {
    const p2 = Math.floor(Date.now() / 1000);
    const p1 = p2 - 5 * 365 * 24 * 3600;
    const url =
      `https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ticker)}` +
      `?type=${ALL_TS_FIELDS.join(",")}&period1=${p1}&period2=${p2}`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) throw new Error(`Yahoo timeseries ${res.status} for ${ticker}`);
    const json = await res.json();
    const results: any[] = json.timeseries?.result || [];

    // byType: field -> (fiscal year -> value); collect the union of years seen
    const byType = new Map<string, Map<string, number>>();
    const yearSet = new Set<string>();
    for (const r of results) {
      const type: string = r.meta?.type?.[0];
      const entries: any[] = r[type] || [];
      const perYear = new Map<string, number>();
      for (const e of entries) {
        if (!e?.asOfDate || typeof e.reportedValue?.raw !== "number") continue;
        const year = String(e.asOfDate).slice(0, 4);
        perYear.set(year, e.reportedValue.raw);
        yearSet.add(year);
      }
      if (perYear.size) byType.set(type, perYear);
    }
    const periods = [...yearSet].sort((a, b) => b.localeCompare(a)).slice(0, 4); // newest first

    return {
      symbol: symbol.toUpperCase(),
      income: buildStatement(byType, periods, INCOME_FIELDS),
      balance: buildStatement(byType, periods, BALANCE_FIELDS),
      cashflow: buildStatement(byType, periods, CASHFLOW_FIELDS),
    };
  });
}

// ── Earnings & dividend calendar ─────────────────────────────────────────────

const CALENDAR_TTL = 12 * 60 * 60 * 1000;

export interface CalendarEvents {
  symbol: string;
  earnings_date: string | null;     // "YYYY-MM-DD"
  ex_dividend_date: string | null;
  dividend_date: string | null;
}

export async function fetchCalendar(symbol: string): Promise<CalendarEvents> {
  const ticker = resolveYahoo(symbol);
  return cached(`yahoo:cal:${ticker}`, CALENDAR_TTL, async () => {
    const r = await quoteSummary(ticker, ["calendarEvents"]);
    const ce = r.calendarEvents || {};
    return {
      symbol: symbol.toUpperCase(),
      earnings_date: ce.earnings?.earningsDate?.[0]?.fmt || null,
      ex_dividend_date: ce.exDividendDate?.fmt || null,
      dividend_date: ce.dividendDate?.fmt || null,
    };
  });
}

// ── OHLC candles ──────────────────────────────────────────────────────────────

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const OHLC_RANGES: Record<string, string> = {
  "1d": "5m",
  "5d": "15m",
  "1mo": "1d",
  "6mo": "1d",
  "1y": "1d",
  "5y": "1wk",
  max: "1mo",
};

export async function fetchOHLC(symbol: string, range: string): Promise<Candle[]> {
  const interval = OHLC_RANGES[range];
  if (!interval) throw new Error(`Invalid range: ${range}`);
  const ticker = resolveYahoo(symbol);
  return cached(`yahoo:ohlc:${ticker}:${range}`, OHLC_TTL, async () => {
    const url =
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}` +
      `?interval=${interval}&range=${range}`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) throw new Error(`Yahoo chart ${res.status} for ${ticker}`);
    const json = await res.json();
    const result = json.chart?.result?.[0];
    if (!result) throw new Error(`No chart data for ${ticker}`);
    const ts: number[] = result.timestamp || [];
    const q = result.indicators?.quote?.[0] || {};
    const candles: Candle[] = [];
    for (let i = 0; i < ts.length; i++) {
      const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
      if (o == null || h == null || l == null || c == null) continue;
      candles.push({ time: ts[i], open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
    }
    return candles;
  });
}
