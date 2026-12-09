import Parser from "rss-parser";
import { cached } from "./cache";

const parser = new Parser({ timeout: 10_000 });

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  pubDate: string | null;
}

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

function decodeEntities(text: string): string {
  return text.replace(/&(amp|quot|#39|apos|lt|gt);/g, (m) => HTML_ENTITIES[m] ?? m);
}

const MONEYCONTROL_GOOGLE_FEEDS = [
  `https://news.google.com/rss/search?q=${encodeURIComponent("site:moneycontrol.com markets")}&hl=en-IN&gl=IN&ceid=IN:en`,
  `https://news.google.com/rss/search?q=${encodeURIComponent("site:moneycontrol.com stock market india")}&hl=en-IN&gl=IN&ceid=IN:en`,
];

const GENERAL_FEEDS = [
  { url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms", source: "Economic Times" },
  { url: "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms", source: "ET Stocks" },
  { url: "https://www.livemint.com/rss/markets", source: "LiveMint" },
  { url: "https://www.cnbctv18.com/commonfeeds/v1/cne/rss/market.xml", source: "CNBC-TV18" },
  { url: "https://www.thehindubusinessline.com/markets/feeder/default.rss", source: "BusinessLine" },
];

const MAX_PER_SOURCE = 15;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function dedupeByTitle(items: NewsItem[]): NewsItem[] {
  const seen = new Map<string, NewsItem>();
  for (const item of items) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!key) continue;
    const prev = seen.get(key);
    if (!prev) { seen.set(key, item); continue; }
    const a = prev.pubDate ? new Date(prev.pubDate).getTime() : 0;
    const b = item.pubDate ? new Date(item.pubDate).getTime() : 0;
    if (b > a) seen.set(key, item);
  }
  return [...seen.values()];
}

function sortByDate(items: NewsItem[]): NewsItem[] {
  return items.sort((a, b) => {
    if (!a.pubDate) return 1;
    if (!b.pubDate) return -1;
    const ta = new Date(a.pubDate).getTime();
    const tb = new Date(b.pubDate).getTime();
    if (isNaN(ta)) return 1;
    if (isNaN(tb)) return -1;
    return tb - ta;
  });
}

async function parseFeed(url: string, source: string): Promise<NewsItem[]> {
  try {
    const feed = await parser.parseURL(url);
    return feed.items.map((item) => ({
      title: decodeEntities((item.title || "").trim()),
      link: item.link || "",
      source,
      pubDate: item.pubDate || item.isoDate || null,
    })).filter(i => i.title.length > 5);
  } catch {
    return [];
  }
}

// ── MoneyControl ticker-specific search ─────────────────────────────────

async function fetchMoneyControlSearch(ticker: string): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:moneycontrol.com ${ticker}`)}&hl=en-IN&gl=IN&ceid=IN:en`;
    return await parseFeed(url, "MoneyControl");
  } catch {
    return [];
  }
}

// ── BSE Announcements (Board Meetings, Results, Company Updates) ──────

const BSE_HEADERS: HeadersInit = {
  "User-Agent": UA,
  Accept: "application/json",
  Referer: "https://www.bseindia.com/corporates/ann.html",
};

function bseDateFmt(d: Date): string {
  return `${d.getFullYear()}${(d.getMonth() + 1).toString().padStart(2, "0")}${d.getDate().toString().padStart(2, "0")}`;
}

function parseBSERows(table: any[]): NewsItem[] {
  return table.map((row: any) => ({
    title: decodeEntities(
      `${row.SLONGNAME || ""}: ${row.HEADLINE || row.NEWSSUB || "BSE Filing"}`
    ).trim(),
    link: row.ATTACHMENTNAME
      ? `https://www.bseindia.com/xml-data/corpfiling/AttachLive/${row.ATTACHMENTNAME}`
      : `https://www.bseindia.com/corporates/ann.html`,
    source: "BSE",
    pubDate: row.NEWS_DT || row.DT_TM || null,
  })).filter(i => i.title.length > 10);
}

async function fetchBSEAnnouncements(ticker?: string): Promise<NewsItem[]> {
  try {
    const today = new Date();
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const from = bseDateFmt(weekAgo);
    const to = bseDateFmt(today);

    const scrip = ticker ? `&strScrip=${encodeURIComponent(ticker)}` : "&strScrip=";
    const categories = ["Board+Meeting", "Result", "Company+Update"];

    const results = await Promise.allSettled(
      categories.map(cat => {
        const url = `https://api.bseindia.com/BseIndiaAPI/api/AnnSubCategoryGetData/w?strCat=${cat}&strPrevDate=${from}${scrip}&strSearch=P&strToDate=${to}&strType=C`;
        return fetch(url, { headers: BSE_HEADERS, signal: AbortSignal.timeout(10_000) })
          .then(r => r.ok ? r.json() : null);
      })
    );

    const items: NewsItem[] = [];
    for (const r of results) {
      if (r.status === "fulfilled" && r.value?.Table) {
        items.push(...parseBSERows(r.value.Table.slice(0, 10)));
      }
    }
    return items;
  } catch {
    return [];
  }
}

// ── NSE Bulk/Block Deals via Google News (NSE API blocks server requests) ──

async function fetchBulkBlockDealsNews(): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent("NSE bulk deal OR block deal")}+when:3d&hl=en-IN&gl=IN&ceid=IN:en`;
    return await parseFeed(url, "Bulk/Block Deals");
  } catch {
    return [];
  }
}

// ── ScoutQuest ─────────────────────────────────────────────────────────

async function fetchScoutQuestNews(): Promise<NewsItem[]> {
  try {
    const urls = [
      "https://www.scoutquest.com/feed",
      "https://www.scoutquest.com/feed/rss",
      "https://scoutquest.com/feed",
    ];
    for (const url of urls) {
      const result = await parseFeed(url, "ScoutQuest");
      if (result.length > 0) return result;
    }
    // Fallback: search Google News for ScoutQuest content
    const gUrl = `https://news.google.com/rss/search?q=${encodeURIComponent("site:scoutquest.com")}&hl=en-IN&gl=IN&ceid=IN:en`;
    return await parseFeed(gUrl, "ScoutQuest");
  } catch {
    return [];
  }
}

async function fetchScoutQuestTicker(ticker: string): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:scoutquest.com ${ticker}`)}&hl=en-IN&gl=IN&ceid=IN:en`;
    return await parseFeed(url, "ScoutQuest");
  } catch {
    return [];
  }
}

// ── Public API ─────────────────────────────────────────────────────────

export async function fetchGeneralMarketNews(): Promise<NewsItem[]> {
  return cached("news:general", 5 * 60 * 1000, async () => {
    const [rssResults, mcResults, bse, bulkBlock, scoutquest] = await Promise.all([
      Promise.all(GENERAL_FEEDS.map((f) => parseFeed(f.url, f.source))),
      Promise.all(MONEYCONTROL_GOOGLE_FEEDS.map((url) => parseFeed(url, "MoneyControl"))),
      fetchBSEAnnouncements().catch(() => []),
      fetchBulkBlockDealsNews().catch(() => []),
      fetchScoutQuestNews().catch(() => []),
    ]);

    const capped = rssResults.map((items) => items.slice(0, MAX_PER_SOURCE));
    const mcCapped = mcResults.map((items) => items.slice(0, MAX_PER_SOURCE));
    const all = [
      ...capped.flat(),
      ...mcCapped.flat(),
      ...bse.slice(0, MAX_PER_SOURCE),
      ...bulkBlock.slice(0, MAX_PER_SOURCE),
      ...scoutquest.slice(0, MAX_PER_SOURCE),
    ];
    return sortByDate(dedupeByTitle(all));
  });
}

export async function fetchTickerNews(ticker: string): Promise<NewsItem[]> {
  const cleanTicker = ticker.toUpperCase().replace(/\.(NS|BO)$/i, "");
  return cached(`news:ticker:v2:${cleanTicker}`, 10 * 60 * 1000, async () => {
    let companyName = "";
    let query = `${cleanTicker} stock NSE BSE`;
    try {
      const { getProvider } = await import("./data-providers");
      const match = (await getProvider().searchSymbols(cleanTicker))[0];
      if (match && match.name && match.name.toUpperCase() !== cleanTicker) {
        companyName = match.name;
        query = `"${match.name}" OR ${cleanTicker} stock`;
      }
    } catch { /* fall back to plain ticker query */ }

    const googleUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
    const etUrl = `https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms`;

    const [google, mc, et, bse, scoutquest] = await Promise.allSettled([
      parseFeed(googleUrl, "Google News"),
      fetchMoneyControlSearch(cleanTicker),
      parseFeed(etUrl, "ET Stocks"),
      fetchBSEAnnouncements(cleanTicker),
      fetchScoutQuestTicker(cleanTicker),
    ]);

    const tickerLower = cleanTicker.toLowerCase();
    const companyShort = companyName.toLowerCase().split(/\s+/).filter(w => w.length > 3)[0] || "";
    const matchesTicker = (title: string) => {
      const t = title.toLowerCase();
      return t.includes(tickerLower) || (companyShort ? t.includes(companyShort) : false);
    };

    const all: NewsItem[] = [];
    for (const [idx, r] of [google, mc, et, bse, scoutquest].entries()) {
      if (r.status === "fulfilled") {
        // ET Stocks feed (idx === 2) is market-wide; filter it to headlines mentioning this stock.
        const items = idx === 2 ? r.value.filter(item => matchesTicker(item.title)) : r.value;
        all.push(...items);
      }
    }

    return sortByDate(dedupeByTitle(all));
  });
}
