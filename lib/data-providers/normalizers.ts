// Pure conversion functions: provider-specific shapes → unified normalized models.
// Each normalizer accepts the already-parsed provider output (not raw JSON).
// A new provider only needs to add its normalizer functions here.

import type {
  Quote,
  OHLCVBar,
  Candle,
  Fundamentals,
  Financials,
  CalendarEvents,
  SearchResult,
  CryptoQuote,
  Scenario,
} from "./types";
import type {
  CompanyOverview,
  EarningsResult,
} from "./alpha-provider";
import type {
  NormalizedQuote,
  NormalizedOHLCVBar,
  NormalizedCandle,
  NormalizedFundamentals,
  NormalizedFinancials,
  NormalizedCompanyOverview,
  NormalizedEarnings,
  NormalizedSearchResult,
  NormalizedCalendar,
  NormalizedCryptoQuote,
  NormalizedScenario,
  DataSource,
} from "./models";

const now = () => new Date().toISOString();

// ── Quote ────────────────────────────────────────────────────────────────────

export function normalizeQuote(q: Quote, source: DataSource = "yahoo"): NormalizedQuote {
  return {
    symbol: q.symbol,
    provider_ticker: q.ticker,
    name: q.name,
    exchange: q.exchange,
    ltp: q.ltp,
    prev_close: q.prev_close,
    open: q.open,
    day_high: q.day_high,
    day_low: q.day_low,
    volume: q.volume,
    week52_high: q.week52_high,
    week52_low: q.week52_low,
    change: q.change,
    change_pct: q.change_pct,
    updated: q.updated,
    meta: { source, fetched_at: now() },
  };
}

// ── OHLCV ────────────────────────────────────────────────────────────────────

export function normalizeOHLCVBar(bar: OHLCVBar): NormalizedOHLCVBar {
  return { open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume };
}

export function normalizeOHLCVBars(bars: OHLCVBar[]): NormalizedOHLCVBar[] {
  return bars.map(normalizeOHLCVBar);
}

export function normalizeCandle(c: Candle): NormalizedCandle {
  return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume };
}

export function normalizeCandles(candles: Candle[]): NormalizedCandle[] {
  return candles.map(normalizeCandle);
}

// ── Fundamentals ─────────────────────────────────────────────────────────────

export function normalizeYahooFundamentals(f: Fundamentals): NormalizedFundamentals {
  const pe = f.pe_trailing ?? f.pe_forward;
  const pegFromGrowth = pe != null && pe > 0 && f.revenue_growth != null && f.revenue_growth > 0
    ? pe / (f.revenue_growth * 100)
    : null;

  return {
    symbol: f.symbol,
    name: f.name,
    currency: f.currency,
    market_cap: f.market_cap,
    pe_trailing: f.pe_trailing,
    pe_forward: f.pe_forward,
    peg_ratio: pegFromGrowth,
    eps_trailing: f.eps_trailing,
    eps_forward: f.eps_forward,
    book_value: f.book_value,
    price_to_book: f.price_to_book,
    dividend_rate: f.dividend_rate,
    dividend_yield: f.dividend_yield,
    payout_ratio: f.payout_ratio,
    beta: f.beta,
    week52_high: f.week52_high,
    week52_low: f.week52_low,
    avg_volume: f.avg_volume,
    roe: f.roe,
    roa: f.roa,
    profit_margin: f.profit_margin,
    operating_margin: f.operating_margin,
    ebitda: null,
    gross_profit: null,
    revenue_per_share: null,
    revenue: f.revenue,
    revenue_growth: f.revenue_growth,
    net_income: f.net_income,
    total_debt: f.total_debt,
    debt_to_equity: f.debt_to_equity,
    total_cash: f.total_cash,
    sector: f.sector,
    industry: f.industry,
    summary: f.summary,
    website: f.website,
    employees: f.employees,
    country: null,
    day50_ma: null,
    day200_ma: null,
    shares_outstanding: null,
    analyst_target_price: null,
    analyst_rating_strong_buy: null,
    analyst_rating_buy: null,
    analyst_rating_hold: null,
    analyst_rating_sell: null,
    analyst_rating_strong_sell: null,
    meta: { source: "yahoo", fetched_at: now() },
  };
}

export function normalizeAlphaFundamentals(ov: CompanyOverview): NormalizedFundamentals {
  return {
    symbol: ov.symbol,
    name: ov.name,
    currency: ov.currency,
    market_cap: ov.market_cap,
    pe_trailing: ov.pe_ratio,
    pe_forward: null,
    peg_ratio: ov.peg_ratio,
    eps_trailing: ov.eps,
    eps_forward: null,
    book_value: ov.book_value,
    price_to_book: ov.book_value && ov.market_cap && ov.shares_outstanding
      ? (ov.market_cap / ov.shares_outstanding) / ov.book_value
      : null,
    dividend_rate: ov.dividend_per_share,
    dividend_yield: ov.dividend_yield,
    payout_ratio: null,
    beta: ov.beta,
    week52_high: ov.week52_high,
    week52_low: ov.week52_low,
    avg_volume: null,
    roe: ov.roe,
    roa: ov.roa,
    profit_margin: ov.profit_margin,
    operating_margin: ov.operating_margin,
    ebitda: ov.ebitda,
    gross_profit: ov.gross_profit,
    revenue_per_share: ov.revenue_per_share,
    revenue: ov.revenue,
    revenue_growth: null,
    net_income: null,
    total_debt: null,
    debt_to_equity: null,
    total_cash: null,
    sector: ov.sector || null,
    industry: ov.industry || null,
    summary: ov.description || null,
    website: null,
    employees: null,
    country: ov.country || null,
    day50_ma: ov.day50_ma,
    day200_ma: ov.day200_ma,
    shares_outstanding: ov.shares_outstanding,
    analyst_target_price: ov.analyst_target_price,
    analyst_rating_strong_buy: ov.analyst_rating_strong_buy,
    analyst_rating_buy: ov.analyst_rating_buy,
    analyst_rating_hold: ov.analyst_rating_hold,
    analyst_rating_sell: ov.analyst_rating_sell,
    analyst_rating_strong_sell: ov.analyst_rating_strong_sell,
    meta: { source: "alphavantage", fetched_at: now() },
  };
}

// Prefer the first non-null value
const pick = <T>(a: T | null | undefined, b: T | null | undefined): T | null =>
  a != null ? a : b != null ? b : null;

export function mergeFundamentals(
  yahoo: Fundamentals | null,
  alpha: CompanyOverview | null
): NormalizedFundamentals {
  if (!yahoo && !alpha) {
    throw new Error("At least one data source required for fundamentals merge");
  }
  if (!alpha) return normalizeYahooFundamentals(yahoo!);
  if (!yahoo) return normalizeAlphaFundamentals(alpha);

  const y = normalizeYahooFundamentals(yahoo);
  const a = normalizeAlphaFundamentals(alpha);

  return {
    // Yahoo is preferred for core fields (more complete for Indian markets)
    symbol: y.symbol,
    name: y.name || a.name,
    currency: y.currency || a.currency,
    market_cap: pick(y.market_cap, a.market_cap),
    pe_trailing: pick(y.pe_trailing, a.pe_trailing),
    pe_forward: pick(y.pe_forward, a.pe_forward),
    peg_ratio: pick(a.peg_ratio, y.peg_ratio), // Alpha Vantage has the real PEG
    eps_trailing: pick(y.eps_trailing, a.eps_trailing),
    eps_forward: pick(y.eps_forward, a.eps_forward),
    book_value: pick(y.book_value, a.book_value),
    price_to_book: pick(y.price_to_book, a.price_to_book),
    dividend_rate: pick(y.dividend_rate, a.dividend_rate),
    dividend_yield: pick(y.dividend_yield, a.dividend_yield),
    payout_ratio: pick(y.payout_ratio, a.payout_ratio),
    beta: pick(y.beta, a.beta),
    week52_high: pick(y.week52_high, a.week52_high),
    week52_low: pick(y.week52_low, a.week52_low),
    avg_volume: pick(y.avg_volume, a.avg_volume),
    roe: pick(y.roe, a.roe),
    roa: pick(y.roa, a.roa),
    profit_margin: pick(y.profit_margin, a.profit_margin),
    operating_margin: pick(y.operating_margin, a.operating_margin),
    ebitda: pick(a.ebitda, y.ebitda), // Alpha Vantage has EBITDA
    gross_profit: pick(a.gross_profit, y.gross_profit),
    revenue_per_share: pick(a.revenue_per_share, y.revenue_per_share),
    revenue: pick(y.revenue, a.revenue),
    revenue_growth: pick(y.revenue_growth, a.revenue_growth),
    net_income: pick(y.net_income, a.net_income),
    total_debt: pick(y.total_debt, a.total_debt),
    debt_to_equity: pick(y.debt_to_equity, a.debt_to_equity),
    total_cash: pick(y.total_cash, a.total_cash),
    sector: pick(y.sector, a.sector),
    industry: pick(y.industry, a.industry),
    summary: pick(y.summary, a.summary),
    website: pick(y.website, a.website),
    employees: pick(y.employees, a.employees),
    country: pick(a.country, y.country),
    day50_ma: pick(a.day50_ma, y.day50_ma),
    day200_ma: pick(a.day200_ma, y.day200_ma),
    shares_outstanding: pick(a.shares_outstanding, y.shares_outstanding),
    analyst_target_price: pick(a.analyst_target_price, y.analyst_target_price),
    analyst_rating_strong_buy: pick(a.analyst_rating_strong_buy, y.analyst_rating_strong_buy),
    analyst_rating_buy: pick(a.analyst_rating_buy, y.analyst_rating_buy),
    analyst_rating_hold: pick(a.analyst_rating_hold, y.analyst_rating_hold),
    analyst_rating_sell: pick(a.analyst_rating_sell, y.analyst_rating_sell),
    analyst_rating_strong_sell: pick(a.analyst_rating_strong_sell, y.analyst_rating_strong_sell),
    meta: { source: "merged", fetched_at: now() },
  };
}

// ── Financials ───────────────────────────────────────────────────────────────

export function normalizeFinancials(f: Financials, source: DataSource = "yahoo"): NormalizedFinancials {
  return {
    symbol: f.symbol,
    income: { periods: f.income.periods, rows: f.income.rows },
    balance: { periods: f.balance.periods, rows: f.balance.rows },
    cashflow: { periods: f.cashflow.periods, rows: f.cashflow.rows },
    meta: { source, fetched_at: now() },
  };
}

// ── Company Overview ─────────────────────────────────────────────────────────

export function normalizeYahooCompanyOverview(
  fund: Fundamentals,
  cal: CalendarEvents | null
): NormalizedCompanyOverview {
  const pe = fund.pe_trailing ?? fund.pe_forward;
  const pegFromGrowth = pe != null && pe > 0 && fund.revenue_growth != null && fund.revenue_growth > 0
    ? pe / (fund.revenue_growth * 100)
    : null;

  return {
    symbol: fund.symbol,
    name: fund.name,
    description: fund.summary || "",
    exchange: "",
    currency: fund.currency,
    country: "",
    sector: fund.sector || "",
    industry: fund.industry || "",
    website: fund.website,
    employees: fund.employees,
    market_cap: fund.market_cap,
    pe_trailing: fund.pe_trailing,
    pe_forward: fund.pe_forward,
    peg_ratio: pegFromGrowth,
    eps_trailing: fund.eps_trailing,
    eps_forward: fund.eps_forward,
    book_value: fund.book_value,
    price_to_book: fund.price_to_book,
    beta: fund.beta,
    profit_margin: fund.profit_margin,
    operating_margin: fund.operating_margin,
    roe: fund.roe,
    roa: fund.roa,
    ebitda: null,
    gross_profit: null,
    revenue: fund.revenue,
    revenue_growth: fund.revenue_growth,
    revenue_per_share: null,
    dividend_rate: fund.dividend_rate,
    dividend_yield: fund.dividend_yield,
    payout_ratio: fund.payout_ratio,
    ex_dividend_date: cal?.ex_dividend_date ?? null,
    dividend_date: cal?.dividend_date ?? null,
    total_debt: fund.total_debt,
    debt_to_equity: fund.debt_to_equity,
    total_cash: fund.total_cash,
    week52_high: fund.week52_high,
    week52_low: fund.week52_low,
    day50_ma: null,
    day200_ma: null,
    avg_volume: fund.avg_volume,
    shares_outstanding: null,
    analyst_target_price: null,
    analyst_rating_strong_buy: null,
    analyst_rating_buy: null,
    analyst_rating_hold: null,
    analyst_rating_sell: null,
    analyst_rating_strong_sell: null,
    earnings_date: cal?.earnings_date ?? null,
    meta: { source: "yahoo", fetched_at: now() },
  };
}

export function normalizeAlphaCompanyOverview(ov: CompanyOverview): NormalizedCompanyOverview {
  return {
    symbol: ov.symbol,
    name: ov.name,
    description: ov.description,
    exchange: ov.exchange,
    currency: ov.currency,
    country: ov.country,
    sector: ov.sector,
    industry: ov.industry,
    website: null,
    employees: null,
    market_cap: ov.market_cap,
    pe_trailing: ov.pe_ratio,
    pe_forward: null,
    peg_ratio: ov.peg_ratio,
    eps_trailing: ov.eps,
    eps_forward: null,
    book_value: ov.book_value,
    price_to_book: ov.book_value && ov.market_cap && ov.shares_outstanding
      ? (ov.market_cap / ov.shares_outstanding) / ov.book_value
      : null,
    beta: ov.beta,
    profit_margin: ov.profit_margin,
    operating_margin: ov.operating_margin,
    roe: ov.roe,
    roa: ov.roa,
    ebitda: ov.ebitda,
    gross_profit: ov.gross_profit,
    revenue: ov.revenue,
    revenue_growth: null,
    revenue_per_share: ov.revenue_per_share,
    dividend_rate: ov.dividend_per_share,
    dividend_yield: ov.dividend_yield,
    payout_ratio: null,
    ex_dividend_date: ov.ex_dividend_date,
    dividend_date: ov.dividend_date,
    total_debt: null,
    debt_to_equity: null,
    total_cash: null,
    week52_high: ov.week52_high,
    week52_low: ov.week52_low,
    day50_ma: ov.day50_ma,
    day200_ma: ov.day200_ma,
    avg_volume: null,
    shares_outstanding: ov.shares_outstanding,
    analyst_target_price: ov.analyst_target_price,
    analyst_rating_strong_buy: ov.analyst_rating_strong_buy,
    analyst_rating_buy: ov.analyst_rating_buy,
    analyst_rating_hold: ov.analyst_rating_hold,
    analyst_rating_sell: ov.analyst_rating_sell,
    analyst_rating_strong_sell: ov.analyst_rating_strong_sell,
    earnings_date: null,
    meta: { source: "alphavantage", fetched_at: now() },
  };
}

export function mergeCompanyOverview(
  yahoo: NormalizedCompanyOverview | null,
  alpha: NormalizedCompanyOverview | null
): NormalizedCompanyOverview {
  if (!yahoo && !alpha) {
    throw new Error("At least one data source required for company overview merge");
  }
  if (!alpha) return yahoo!;
  if (!yahoo) return alpha;

  return {
    symbol: yahoo.symbol,
    name: yahoo.name || alpha.name,
    description: yahoo.description || alpha.description,
    exchange: yahoo.exchange || alpha.exchange,
    currency: yahoo.currency || alpha.currency,
    country: alpha.country || yahoo.country,
    sector: yahoo.sector || alpha.sector,
    industry: yahoo.industry || alpha.industry,
    website: pick(yahoo.website, alpha.website),
    employees: pick(yahoo.employees, alpha.employees),
    market_cap: pick(yahoo.market_cap, alpha.market_cap),
    pe_trailing: pick(yahoo.pe_trailing, alpha.pe_trailing),
    pe_forward: pick(yahoo.pe_forward, alpha.pe_forward),
    peg_ratio: pick(alpha.peg_ratio, yahoo.peg_ratio),
    eps_trailing: pick(yahoo.eps_trailing, alpha.eps_trailing),
    eps_forward: pick(yahoo.eps_forward, alpha.eps_forward),
    book_value: pick(yahoo.book_value, alpha.book_value),
    price_to_book: pick(yahoo.price_to_book, alpha.price_to_book),
    beta: pick(yahoo.beta, alpha.beta),
    profit_margin: pick(yahoo.profit_margin, alpha.profit_margin),
    operating_margin: pick(yahoo.operating_margin, alpha.operating_margin),
    roe: pick(yahoo.roe, alpha.roe),
    roa: pick(yahoo.roa, alpha.roa),
    ebitda: pick(alpha.ebitda, yahoo.ebitda),
    gross_profit: pick(alpha.gross_profit, yahoo.gross_profit),
    revenue: pick(yahoo.revenue, alpha.revenue),
    revenue_growth: pick(yahoo.revenue_growth, alpha.revenue_growth),
    revenue_per_share: pick(alpha.revenue_per_share, yahoo.revenue_per_share),
    dividend_rate: pick(yahoo.dividend_rate, alpha.dividend_rate),
    dividend_yield: pick(yahoo.dividend_yield, alpha.dividend_yield),
    payout_ratio: pick(yahoo.payout_ratio, alpha.payout_ratio),
    ex_dividend_date: pick(yahoo.ex_dividend_date, alpha.ex_dividend_date),
    dividend_date: pick(yahoo.dividend_date, alpha.dividend_date),
    total_debt: pick(yahoo.total_debt, alpha.total_debt),
    debt_to_equity: pick(yahoo.debt_to_equity, alpha.debt_to_equity),
    total_cash: pick(yahoo.total_cash, alpha.total_cash),
    week52_high: pick(yahoo.week52_high, alpha.week52_high),
    week52_low: pick(yahoo.week52_low, alpha.week52_low),
    day50_ma: pick(alpha.day50_ma, yahoo.day50_ma),
    day200_ma: pick(alpha.day200_ma, yahoo.day200_ma),
    avg_volume: pick(yahoo.avg_volume, alpha.avg_volume),
    shares_outstanding: pick(alpha.shares_outstanding, yahoo.shares_outstanding),
    analyst_target_price: pick(alpha.analyst_target_price, yahoo.analyst_target_price),
    analyst_rating_strong_buy: pick(alpha.analyst_rating_strong_buy, yahoo.analyst_rating_strong_buy),
    analyst_rating_buy: pick(alpha.analyst_rating_buy, yahoo.analyst_rating_buy),
    analyst_rating_hold: pick(alpha.analyst_rating_hold, yahoo.analyst_rating_hold),
    analyst_rating_sell: pick(alpha.analyst_rating_sell, yahoo.analyst_rating_sell),
    analyst_rating_strong_sell: pick(alpha.analyst_rating_strong_sell, yahoo.analyst_rating_strong_sell),
    earnings_date: pick(yahoo.earnings_date, alpha.earnings_date),
    meta: { source: "merged", fetched_at: now() },
  };
}

// ── Earnings ─────────────────────────────────────────────────────────────────

export function normalizeEarnings(e: EarningsResult): NormalizedEarnings {
  return {
    symbol: e.symbol,
    annual: e.annual.map(a => ({
      fiscal_year: a.fiscal_year,
      reported_eps: a.reported_eps,
    })),
    quarterly: e.quarterly.map(q => ({
      fiscal_quarter: q.fiscal_quarter,
      reported_date: q.reported_date,
      reported_eps: q.reported_eps,
      estimated_eps: q.estimated_eps,
      surprise: q.surprise,
      surprise_pct: q.surprise_pct,
    })),
    meta: { source: "alphavantage", fetched_at: now() },
  };
}

// ── Search ───────────────────────────────────────────────────────────────────

export function normalizeSearchResult(r: SearchResult): NormalizedSearchResult {
  return {
    symbol: r.symbol,
    provider_ticker: r.yahoo,
    name: r.name,
    exchange: r.exchange,
    type: r.type,
  };
}

export function normalizeSearchResults(results: SearchResult[]): NormalizedSearchResult[] {
  return results.map(normalizeSearchResult);
}

// ── Calendar ─────────────────────────────────────────────────────────────────

export function normalizeCalendar(c: CalendarEvents, source: DataSource = "yahoo"): NormalizedCalendar {
  return {
    symbol: c.symbol,
    earnings_date: c.earnings_date,
    ex_dividend_date: c.ex_dividend_date,
    dividend_date: c.dividend_date,
    meta: { source, fetched_at: now() },
  };
}

// ── Crypto ───────────────────────────────────────────────────────────────────

export function normalizeCryptoQuote(c: CryptoQuote, source: DataSource = "yahoo"): NormalizedCryptoQuote {
  return {
    symbol: c.symbol,
    name: c.name,
    ltp: c.ltp,
    change_24h: c.change_24h,
    change_pct_24h: c.change_pct_24h,
    market_cap: c.market_cap,
    volume_24h: c.volume_24h,
    high_24h: c.high_24h,
    low_24h: c.low_24h,
    meta: { source, fetched_at: now() },
  };
}

// ── Scenario (pure computation, identity normalizer) ─────────────────────────

export function normalizeScenario(s: Scenario): NormalizedScenario {
  return {
    p_up: s.p_up,
    p_nu: s.p_nu,
    p_dn: s.p_dn,
    most_likely: s.most_likely,
    move: s.move,
    band_up: s.band_up,
    band_dn: s.band_dn,
    score: s.score,
  };
}

// ── Backward-compatibility adapters ──────────────────────────────────────────
// Convert normalized models back to legacy types for existing consumers.
// These allow gradual migration — existing code can keep working with old shapes.

export function toQuote(nq: NormalizedQuote): Quote {
  return {
    symbol: nq.symbol,
    ticker: nq.provider_ticker,
    name: nq.name,
    exchange: nq.exchange,
    ltp: nq.ltp,
    prev_close: nq.prev_close,
    open: nq.open,
    day_high: nq.day_high,
    day_low: nq.day_low,
    volume: nq.volume,
    week52_high: nq.week52_high,
    week52_low: nq.week52_low,
    change: nq.change,
    change_pct: nq.change_pct,
    updated: nq.updated,
  };
}

export function toFundamentals(nf: NormalizedFundamentals): Fundamentals {
  return {
    symbol: nf.symbol,
    name: nf.name,
    currency: nf.currency,
    market_cap: nf.market_cap,
    pe_trailing: nf.pe_trailing,
    pe_forward: nf.pe_forward,
    eps_trailing: nf.eps_trailing,
    eps_forward: nf.eps_forward,
    book_value: nf.book_value,
    price_to_book: nf.price_to_book,
    dividend_rate: nf.dividend_rate,
    dividend_yield: nf.dividend_yield,
    payout_ratio: nf.payout_ratio,
    beta: nf.beta,
    week52_high: nf.week52_high,
    week52_low: nf.week52_low,
    avg_volume: nf.avg_volume,
    roe: nf.roe,
    roa: nf.roa,
    profit_margin: nf.profit_margin,
    operating_margin: nf.operating_margin,
    revenue: nf.revenue,
    revenue_growth: nf.revenue_growth,
    net_income: nf.net_income,
    total_debt: nf.total_debt,
    debt_to_equity: nf.debt_to_equity,
    total_cash: nf.total_cash,
    sector: nf.sector,
    industry: nf.industry,
    summary: nf.summary,
    website: nf.website,
    employees: nf.employees,
  };
}

export function toSearchResult(ns: NormalizedSearchResult): SearchResult {
  return {
    symbol: ns.symbol,
    yahoo: ns.provider_ticker,
    name: ns.name,
    exchange: ns.exchange,
    type: ns.type,
  };
}
