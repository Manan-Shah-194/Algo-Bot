import { cached } from "../cache";
import { getUniverse } from "../universe";
import { fetchBulkDeals, fetchBlockDeals, fetchFIIDIIActivity, getLastTradingDate, nseFetch, nseFetchText } from "../next-day-picks/nse-data";
import type {
  InsiderAnalysis, InsiderTransaction, InstitutionalCompanyActivity, InstitutionalMarketActivity,
  InsiderSignal, PledgeData, QuarterlyCompanyActivity, QuarterlyInstitutionalActivityResponse,
  QuarterlyShareholding, ShareholdingEntry, OwnershipTrend,
} from "./types";

const INSIDER_TTL = 15 * 60 * 1000;
type RawDeal = { symbol: string; clientName: string; tradeType: "BUY" | "SELL"; quantity: number; price: number; date: string };

const QUARTERLY_TTL = 24 * 60 * 60 * 1000;
const QUARTERLY_SCAN_TTL = 6 * 60 * 60 * 1000;
const NSE_SHAREHOLDING_ENDPOINT = "https://www.nseindia.com/api/corporate-share-holdings-master?index=equities&symbol=";
const NSE_ARCHIVE_ORIGIN = "https://nsearchives.nseindia.com";

function localName(value: string): string {
  return value.split(":").pop()?.trim() || value.trim();
}

function xmlAttribute(attributes: string, name: string): string | null {
  const match = attributes.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match?.[1] || null;
}

function numericText(value: string): number | null {
  const parsed = Number(String(value).replace(/&(?:#160|nbsp);/gi, "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizePercentage(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  let normalized = value;
  // NSE XBRL taxonomies have used both basis points (5049 = 50.49%) and
  // decimal fractions (0.5049 = 50.49%) over time.
  if (Math.abs(normalized) > 1000) normalized *= 0.01;
  else if (Math.abs(normalized) > 0 && Math.abs(normalized) <= 2) normalized *= 100;
  return Math.max(0, Math.min(100, Math.round(normalized * 100) / 100));
}

function parseNseDate(value: unknown): Date | null {
  if (!value) return null;
  const text = String(value).trim();
  const match = text.match(/^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s](\d{4})$/);
  if (match) {
    const months: Record<string, number> = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
    const month = months[match[2].slice(0, 3).toUpperCase()];
    const date = new Date(Date.UTC(Number(match[3]), month, Number(match[1])));
    return Number.isNaN(date.getTime()) || date.getUTCMonth() !== month ? null : date;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function quarterLabel(date: string): string {
  const parsed = parseNseDate(date);
  if (!parsed) return date;
  return parsed.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

function categoryFromMembers(members: string[]): { category: "promoter" | "fii" | "dii" | "public"; priority: number } | null {
  const names = members.map(localName);
  const lower = names.join(" ").toLowerCase();
  // Prefer the regulator's roll-up member over a child category. For example,
  // NonInstitutionsMember is also public, but PublicShareholdingMember is the
  // value that must be displayed as total public holding.
  if (names.some(name => name === "ShareholdingOfPromoterAndPromoterGroupMember")) return { category: "promoter", priority: 3 };
  if (names.some(name => name === "InstitutionsForeignMember")) return { category: "fii", priority: 3 };
  if (names.some(name => name === "InstitutionsDomesticMember")) return { category: "dii", priority: 3 };
  if (names.some(name => name === "PublicShareholdingMember")) return { category: "public", priority: 3 };
  if (lower.includes("foreign") || lower.includes("fii") || lower.includes("fpi")) return { category: "fii", priority: 1 };
  if (lower.includes("domestic") || lower.includes("dii")) return { category: "dii", priority: 1 };
  if (lower.includes("promoter")) return { category: "promoter", priority: 1 };
  if (lower.includes("public") || lower.includes("noninstitutions")) return { category: "public", priority: 1 };
  return null;
}

function parseShareholdingXbrl(xml: string): Partial<Record<"promoter" | "fii" | "dii" | "public", number>> {
  const contexts = new Map<string, string[]>();
  const contextRegex = /<(?:[A-Za-z_][\w.-]*:)?context\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?context>/gi;
  let contextMatch: RegExpExecArray | null;
  while ((contextMatch = contextRegex.exec(xml))) {
    const members: string[] = [];
    const memberRegex = /<(?:[A-Za-z_][\w.-]*:)?explicitMember\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?explicitMember>/gi;
    let memberMatch: RegExpExecArray | null;
    while ((memberMatch = memberRegex.exec(contextMatch[2]))) members.push(memberMatch[1].replace(/<[^>]+>/g, "").trim());
    contexts.set(contextMatch[1], members);
  }

  const candidates = new Map<string, { value: number; dimensions: number; priority: number }>();
  const accept = (contextRef: string | null, rawValue: string) => {
    if (!contextRef) return;
    const members = contexts.get(contextRef) || [];
    if (members.length > 2) return;
    const classified = categoryFromMembers(members);
    const value = normalizePercentage(numericText(rawValue.replace(/<[^>]+>/g, "")));
    if (!classified || value === null) return;
    const current = candidates.get(classified.category);
    if (!current || classified.priority > current.priority || (classified.priority === current.priority && members.length < current.dimensions)) {
      candidates.set(classified.category, { value, dimensions: members.length, priority: classified.priority });
    }
  };

  const normalFactRegex = /<(?:[A-Za-z_][\w.-]*:)?ShareholdingAsAPercentageOfTotalNumberOfShares\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?ShareholdingAsAPercentageOfTotalNumberOfShares>/gi;
  let factMatch: RegExpExecArray | null;
  while ((factMatch = normalFactRegex.exec(xml))) accept(xmlAttribute(factMatch[1], "contextRef"), factMatch[2]);

  const inlineFactRegex = /<(?:[A-Za-z_][\w.-]*:)?nonFraction\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?nonFraction>/gi;
  while ((factMatch = inlineFactRegex.exec(xml))) {
    const name = xmlAttribute(factMatch[1], "name") || "";
    if (localName(name) !== "ShareholdingAsAPercentageOfTotalNumberOfShares") continue;
    accept(xmlAttribute(factMatch[1], "contextRef"), factMatch[2]);
  }

  return Object.fromEntries([...candidates.entries()].map(([key, item]) => [key, item.value])) as Partial<Record<"promoter" | "fii" | "dii" | "public", number>>;
}

type ShareholdingFiling = {
  quarterEnd: string;
  periodDistance: number;
  filingDate: string | null;
  submissionDate: string | null;
  xbrlUrl: string | null;
  fallbackPromoterPct: number | null;
  fallbackPublicPct: number | null;
};

function calendarQuarterEnd(date: Date): Date {
  const quarterEndMonth = Math.floor(date.getUTCMonth() / 3) * 3 + 2;
  return new Date(Date.UTC(date.getUTCFullYear(), quarterEndMonth + 1, 0));
}

async function fetchShareholdingFilings(ticker: string): Promise<ShareholdingFiling[]> {
  const payload = await nseFetch(`${NSE_SHAREHOLDING_ENDPOINT}${encodeURIComponent(ticker)}`);
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.results) ? payload.results : [];
  const latestByQuarter = new Map<string, ShareholdingFiling>();
  for (const row of rows) {
    const period = parseNseDate(row.date || row.asOnDate || row.quarterEnd || row.period);
    const xbrl = String(row.xbrl || row.xbrlFile || row.xbrlLink || "").trim();
    if (!period) continue;
    const quarterEndDate = calendarQuarterEnd(period);
    const quarterEnd = isoDate(quarterEndDate);
    const fallbackPromoterPct = normalizePercentage(numericText(row.pr_and_prgrp || row.promoterPct || row.promoterShareholding));
    const fallbackPublicPct = normalizePercentage(numericText(row.public_val || row.publicPct || row.publicShareholding));
    const placeholder = !xbrl || /^(?:-|n\/a|na|null|undefined)$/i.test(xbrl);
    let url: string | null = null;
    if (!placeholder) {
      const candidateUrl = xbrl.startsWith("http") ? xbrl : new URL(xbrl, NSE_ARCHIVE_ORIGIN).toString();
      if (!/(?:\/|-)(?:-|n\/a|na|null|undefined)$/i.test(new URL(candidateUrl).pathname)) url = candidateUrl;
    }
    if (!url && fallbackPromoterPct === null && fallbackPublicPct === null) continue;
    const filing: ShareholdingFiling = {
      quarterEnd,
      periodDistance: Math.abs(quarterEndDate.getTime() - period.getTime()),
      filingDate: row.broadcastDate || row.date || null,
      submissionDate: row.submissionDate || row.submittedDate || null,
      xbrlUrl: url,
      fallbackPromoterPct,
      fallbackPublicPct,
    };
    const previous = latestByQuarter.get(filing.quarterEnd);
    const previousDate = parseNseDate(previous?.submissionDate || previous?.filingDate)?.getTime() || 0;
    const currentDate = parseNseDate(filing.submissionDate || filing.filingDate)?.getTime() || 0;
    if (!previous || filing.periodDistance < previous.periodDistance || (filing.periodDistance === previous.periodDistance && currentDate >= previousDate)) latestByQuarter.set(filing.quarterEnd, filing);
  }
  return [...latestByQuarter.values()].sort((a, b) => b.quarterEnd.localeCompare(a.quarterEnd)).slice(0, 3);
}

async function getQuarterlyShareholding(ticker: string): Promise<QuarterlyShareholding[]> {
  const normalized = ticker.trim().toUpperCase();
  return cached(`insider_quarterly_${normalized}_v2`, QUARTERLY_TTL, async () => {
    const filings = await fetchShareholdingFilings(normalized);
    const rows: Array<QuarterlyShareholding | null> = await Promise.all(filings.map(async filing => {
      const base = {
        quarter_end: filing.quarterEnd,
        quarter_label: quarterLabel(filing.quarterEnd),
        filing_date: filing.filingDate,
        submission_date: filing.submissionDate,
        source_url: filing.xbrlUrl,
        promoter_pct: filing.fallbackPromoterPct,
        fii_pct: null as number | null,
        dii_pct: null as number | null,
        public_pct: filing.fallbackPublicPct,
        pledge_pct: null,
      } satisfies QuarterlyShareholding;
      try {
        if (!filing.xbrlUrl) return base;
        const parsed = parseShareholdingXbrl(await nseFetchText(filing.xbrlUrl));
        return {
          ...base,
          promoter_pct: parsed.promoter ?? base.promoter_pct,
          fii_pct: parsed.fii ?? null,
          dii_pct: parsed.dii ?? null,
          public_pct: parsed.public ?? base.public_pct,
        } satisfies QuarterlyShareholding;
      } catch (error: any) {
        console.warn(`Quarterly shareholding parse failed for ${normalized} ${filing.quarterEnd}:`, error?.message || error);
        return base;
      }
    }));
    return rows.filter((row): row is QuarterlyShareholding => row !== null);
  });
}

function difference(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : Math.round((current - previous) * 100) / 100;
}

function makeQuarterlyCompanyActivity(symbol: string, quarters: QuarterlyShareholding[]): QuarterlyCompanyActivity {
  const latest = quarters[0];
  const previous = quarters[1];
  const oldest = quarters[quarters.length - 1];
  const fiiChangeQoq = difference(latest?.fii_pct ?? null, previous?.fii_pct ?? null);
  const diiChangeQoq = difference(latest?.dii_pct ?? null, previous?.dii_pct ?? null);
  const fiiChangePeriod = difference(latest?.fii_pct ?? null, oldest?.fii_pct ?? null);
  const diiChangePeriod = difference(latest?.dii_pct ?? null, oldest?.dii_pct ?? null);
  return {
    symbol,
    quarters,
    latest_quarter: latest?.quarter_end || "",
    fii_change_qoq: fiiChangeQoq,
    dii_change_qoq: diiChangeQoq,
    fii_change_period: fiiChangePeriod,
    dii_change_period: diiChangePeriod,
    combined_change_qoq: fiiChangeQoq === null || diiChangeQoq === null ? null : Math.round((fiiChangeQoq + diiChangeQoq) * 100) / 100,
    combined_change_period: fiiChangePeriod === null || diiChangePeriod === null ? null : Math.round((fiiChangePeriod + diiChangePeriod) * 100) / 100,
    data_quality: latest?.fii_pct !== null && latest?.dii_pct !== null ? "verified" : "partial",
  };
}

function ranked(rows: QuarterlyCompanyActivity[], key: keyof QuarterlyCompanyActivity, direction: "asc" | "desc"): QuarterlyCompanyActivity[] {
  const eligible = rows.filter(row => typeof row[key] === "number");
  return eligible.sort((a, b) => {
    const left = Number(a[key]);
    const right = Number(b[key]);
    return direction === "desc" ? right - left : left - right;
  }).slice(0, 25);
}

export async function getQuarterlyInstitutionalActivity(signal?: AbortSignal): Promise<QuarterlyInstitutionalActivityResponse> {
  return cached("insider_quarterly_companies_v2", QUARTERLY_SCAN_TTL, async () => {
    const throwIfAborted = () => {
      if (signal?.aborted) throw new DOMException("Quarterly insider scan cancelled", "AbortError");
    };
    throwIfAborted();
    const symbols = [...new Set((await getUniverse("all_nse")).map(symbol => symbol.trim().toUpperCase()).filter(Boolean))];
    const results: QuarterlyCompanyActivity[] = [];
    // This is deliberately bounded to avoid hammering NSE; the result is cached
    // for six hours and subsequent page loads are instant.
    for (let index = 0; index < symbols.length; index += 6) {
      throwIfAborted();
      const batch = symbols.slice(index, index + 6);
      const settled = await Promise.allSettled(batch.map(async symbol => makeQuarterlyCompanyActivity(symbol, await getQuarterlyShareholding(symbol))));
      throwIfAborted();
      for (const item of settled) if (item.status === "fulfilled" && item.value.quarters.length) results.push(item.value);
    }
    const companies = results.sort((a, b) => a.symbol.localeCompare(b.symbol));
    const quarterEnds = [...new Set(companies.flatMap(company => company.quarters.map(quarter => quarter.quarter_end)))].sort().reverse().slice(0, 3);
    return {
      as_of_date: quarterEnds[0] || getLastTradingDate(),
      quarter_ends: quarterEnds,
      companies,
      top_fii_increase: ranked(companies.filter(row => (row.fii_change_period ?? 0) > 0), "fii_change_period", "desc"),
      top_fii_decrease: ranked(companies.filter(row => (row.fii_change_period ?? 0) < 0), "fii_change_period", "asc"),
      top_dii_increase: ranked(companies.filter(row => (row.dii_change_period ?? 0) > 0), "dii_change_period", "desc"),
      top_dii_decrease: ranked(companies.filter(row => (row.dii_change_period ?? 0) < 0), "dii_change_period", "asc"),
      top_combined_increase: ranked(companies.filter(row => (row.combined_change_period ?? 0) > 0), "combined_change_period", "desc"),
      top_combined_decrease: ranked(companies.filter(row => (row.combined_change_period ?? 0) < 0), "combined_change_period", "asc"),
      top_combined_movement: companies.filter(row => typeof row.combined_change_period === "number").sort((a, b) => Math.abs(Number(b.combined_change_period)) - Math.abs(Number(a.combined_change_period))).slice(0, 25),
      coverage_note: "This table uses NSE corporate shareholding filings as of each quarter-end. FII/DII company-level daily flow is not publicly published; the movement is the percentage-point change in reported ownership between the latest three available quarters. Companies with no usable NSE XBRL filing are omitted.",
    };
  });
}

function dealCategory(clientName: string): "fii" | "dii" | null {
  const name = clientName.toUpperCase();
  if (/(FII|FPI|FOREIGN|NORGES|MORGAN|BLACKROCK|VANGUARD|GOLDMAN|JPMORGAN|UBS|CITIGROUP|FIDELITY|SINGAPORE|ABU DHABI|QATAR)/.test(name)) return "fii";
  if (/(MUTUAL FUND|AMC|INSURANCE|LIFE INSURANCE|LIC |SBI MF|HDFC MF|ICICI PRUDENTIAL|NIPPON|KOTAK MF|AXIS MF|UTI MF|ADITYA BIRLA|DII)/.test(name)) return "dii";
  return null;
}

function valueInRupees(deal: RawDeal): number {
  return Math.max(0, Number(deal.quantity) || 0) * Math.max(0, Number(deal.price) || 0);
}

function pctOfGross(net: number, buy: number, sell: number): number {
  const gross = buy + sell;
  return gross > 0 ? Math.round((net / gross) * 1000) / 10 : 0;
}

async function rawInstitutionalDeals(): Promise<{ deals: RawDeal[]; asOfDate: string }> {
  const [bulk, block] = await Promise.all([fetchBulkDeals(), fetchBlockDeals()]);
  const deals = [...bulk, ...block] as RawDeal[];
  const dates = deals.map(deal => deal.date).filter(Boolean).sort().reverse();
  return { deals, asOfDate: dates[0] || getLastTradingDate() };
}

export async function getInstitutionalMarketActivity(): Promise<InstitutionalMarketActivity | null> {
  return cached("insider_market_activity_v2", INSIDER_TTL, async () => {
    const activity = await fetchFIIDIIActivity();
    if (!activity) return null;
    return {
      as_of_date: activity.as_of_date,
      fii_buy: activity.fii_buy,
      fii_sell: activity.fii_sell,
      fii_net: activity.fii_net,
      fii_net_pct: pctOfGross(activity.fii_net, activity.fii_buy, activity.fii_sell),
      dii_buy: activity.dii_buy,
      dii_sell: activity.dii_sell,
      dii_net: activity.dii_net,
      dii_net_pct: pctOfGross(activity.dii_net, activity.dii_buy, activity.dii_sell),
      combined_net: activity.fii_net + activity.dii_net,
    };
  });
}

export async function getInstitutionalCompanyActivity(): Promise<{ as_of_date: string; top_buying: InstitutionalCompanyActivity[]; top_selling: InstitutionalCompanyActivity[]; coverage_note: string }> {
  return cached("insider_company_activity_v4", INSIDER_TTL, async () => {
    const { deals, asOfDate } = await rawInstitutionalDeals();
    const map = new Map<string, InstitutionalCompanyActivity>();
    for (const deal of deals) {
      const category = dealCategory(deal.clientName);
      if (!deal.symbol) continue;
      const value = valueInRupees(deal);
      const current = map.get(deal.symbol.toUpperCase()) ?? {
        symbol: deal.symbol.toUpperCase(), reported_buy: 0, reported_sell: 0, reported_net: 0,
        fii_buy: 0, fii_sell: 0, fii_net: 0,
        dii_buy: 0, dii_sell: 0, dii_net: 0, total_value: 0, deal_count: 0, last_date: deal.date,
      };
      if (deal.tradeType === "BUY") current.reported_buy += value; else current.reported_sell += value;
      current.reported_net = current.reported_buy - current.reported_sell;
      if (category === "fii") {
        if (deal.tradeType === "BUY") current.fii_buy += value; else current.fii_sell += value;
        current.fii_net = current.fii_buy - current.fii_sell;
      } else if (category === "dii") {
        if (deal.tradeType === "BUY") current.dii_buy += value; else current.dii_sell += value;
        current.dii_net = current.dii_buy - current.dii_sell;
      }
      current.total_value += value;
      current.deal_count += 1;
      if (deal.date > current.last_date) current.last_date = deal.date;
      map.set(current.symbol, current);
    }
    const companies = [...map.values()].map(item => ({ ...item, total_value: Math.round(item.total_value) }));
    return {
      as_of_date: asOfDate,
      top_buying: companies.filter(item => item.reported_net > 0).sort((a, b) => b.reported_net - a.reported_net).slice(0, 25),
      top_selling: companies.filter(item => item.reported_net < 0).sort((a, b) => a.reported_net - b.reported_net).slice(0, 25),
      coverage_note: "This is the NSE-reported bulk/block deal feed, not a company-level FII/DII flow ledger. Reported net includes every reported deal; FII/DII columns are populated only when the reported client name can be classified. A dash means unclassified, not zero. The Deals column is the number of reported bulk/block deal records for that symbol.",
    };
  });
}

function buildSignals(deals: InsiderTransaction[]): InsiderSignal[] {
  const signals: InsiderSignal[] = [];
  const net = deals.reduce((sum, deal) => sum + (deal.type === "buy" ? deal.value : -deal.value), 0);
  if (net > 0) signals.push({ type: "bullish", message: `Reported institutional deals are net buying by ₹${(net / 1e7).toFixed(2)} Cr`, category: "institutional", significance: "medium" });
  if (net < 0) signals.push({ type: "bearish", message: `Reported institutional deals are net selling by ₹${(Math.abs(net) / 1e7).toFixed(2)} Cr`, category: "institutional", significance: "medium" });
  if (!deals.length) signals.push({ type: "neutral", message: "No identifiable FII/DII bulk or block deal was found in the current NSE feed", category: "institutional", significance: "low" });
  return signals;
}

export async function analyzeInsiderActivity(ticker: string): Promise<InsiderAnalysis> {
  const normalized = ticker.trim().toUpperCase();
  return cached(`insider_${normalized}_v3`, INSIDER_TTL, async () => {
    const [{ deals, asOfDate }, quarterlyShareholding] = await Promise.all([
      rawInstitutionalDeals(),
      getQuarterlyShareholding(normalized).catch(error => {
        console.warn(`Quarterly shareholding unavailable for ${normalized}:`, error?.message || error);
        return [] as QuarterlyShareholding[];
      }),
    ]);
    const transactions: InsiderTransaction[] = deals
      .filter(deal => deal.symbol.toUpperCase() === normalized)
      .map(deal => {
        const category: InsiderTransaction["category"] = dealCategory(deal.clientName) ?? "institutional";
        return {
          category,
          type: deal.tradeType === "BUY" ? ("buy" as const) : ("sell" as const),
          shares: deal.quantity,
          value: valueInRupees(deal),
          date: deal.date || asOfDate,
          person_name: deal.clientName,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
    const signals = buildSignals(transactions);
    const bullish = signals.filter(signal => signal.type === "bullish").length;
    const bearish = signals.filter(signal => signal.type === "bearish").length;
    const latest = quarterlyShareholding[0];
    const previous = quarterlyShareholding[1];
    const oldest = quarterlyShareholding[quarterlyShareholding.length - 1];
    const categoryRows = latest ? [
      { category: "promoter" as const, current: latest.promoter_pct, previous: previous?.promoter_pct ?? null, oldest: oldest?.promoter_pct ?? null },
      { category: "fii" as const, current: latest.fii_pct, previous: previous?.fii_pct ?? null, oldest: oldest?.fii_pct ?? null },
      { category: "dii" as const, current: latest.dii_pct, previous: previous?.dii_pct ?? null, oldest: oldest?.dii_pct ?? null },
      { category: "retail" as const, current: latest.public_pct, previous: previous?.public_pct ?? null, oldest: oldest?.public_pct ?? null },
    ] : [];
    const validCategoryRows = categoryRows.filter(row => row.current !== null) as Array<{ category: "promoter" | "fii" | "dii" | "retail"; current: number; previous: number | null; oldest: number | null }>;
    const shareholding: ShareholdingEntry[] = validCategoryRows.map(row => ({ category: row.category, pct: row.current, change: difference(row.current, row.previous) ?? 0, quarter: latest?.quarter_label || "" }));
    const ownership_trends: OwnershipTrend[] = validCategoryRows.map(row => {
      const qoq = difference(row.current, row.previous) ?? 0;
      const period = difference(row.current, row.oldest) ?? 0;
      return { category: row.category, current_pct: row.current, change_1q: qoq, change_1y: period, trend: period > 0.1 ? "increasing" as const : period < -0.1 ? "decreasing" as const : "stable" as const };
    });
    const quarterlySummary = latest
      ? `Latest NSE shareholding (${latest.quarter_label}): FII ${latest.fii_pct === null ? "—" : latest.fii_pct.toFixed(2) + "%"}, DII ${latest.dii_pct === null ? "—" : latest.dii_pct.toFixed(2) + "%"}.`
      : "NSE quarterly shareholding is not available for this ticker yet.";
    return {
      ticker: normalized,
      name: normalized,
      shareholding,
      ownership_trends,
      quarterly_shareholding: quarterlyShareholding,
      recent_transactions: transactions,
      pledge_data: { promoter_pledge_pct: 0, change_1q: 0, risk_level: "none", note: "Promoter pledge data is not available from the connected NSE deal feed." } as PledgeData,
      signals,
      confidence_impact: bullish > bearish ? "Reported institutional activity is a positive supporting signal, not a standalone recommendation" : bearish > bullish ? "Reported institutional activity is a negative risk signal, not a standalone recommendation" : "No directional institutional signal is available",
      ai_summary: `${quarterlySummary} ${transactions.length ? `${transactions.length} identifiable FII/DII bulk/block deal(s) were also found in the current feed; those deals do not represent every institutional transaction.` : "No identifiable FII/DII bulk/block deal was found in the current feed; that is not proof that institutions did not trade the stock."}`,
      as_of_date: asOfDate,
      data_source: "NSE FII/DII market activity + NSE reported bulk/block deals + NSE quarterly shareholding XBRL filings",
      coverage_note: "Company-level FII/DII daily flow is not publicly published. The quarter table is the percentage ownership reported in NSE shareholding filings as of each quarter-end; changes are percentage-point movements, not rupee buy/sell flow.",
    };
  });
}

export type { InsiderAnalysis, InsiderSignal, ShareholdingEntry, OwnershipTrend, PledgeData, InstitutionalMarketActivity, InstitutionalCompanyActivity, QuarterlyShareholding, QuarterlyCompanyActivity, QuarterlyInstitutionalActivityResponse } from "./types";
