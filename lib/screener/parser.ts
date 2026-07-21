// Natural Language Stock Screener — intent parser.
// Converts natural language queries into structured filters.

import type { ParsedIntent, ScreenerFilter, MarketCapCategory } from "./types";

const SECTOR_KEYWORDS: Record<string, string[]> = {
  IT: ["it", "tech", "technology", "software", "digital", "computer"],
  Pharma: ["pharma", "pharmaceutical", "healthcare", "health", "medicine", "drug"],
  Banking: ["bank", "banking", "nbfc", "financial services", "finance"],
  Auto: ["auto", "automobile", "automotive", "vehicle", "car"],
  FMCG: ["fmcg", "consumer", "staples", "food", "beverage"],
  Energy: ["energy", "oil", "gas", "power", "electricity", "renewable"],
  Metal: ["metal", "metals", "steel", "mining", "aluminium", "copper"],
  Realty: ["real estate", "realty", "property", "construction", "housing"],
  Cement: ["cement", "building material"],
  Telecom: ["telecom", "telecommunication", "communication"],
  Infrastructure: ["infra", "infrastructure", "engineering"],
  Chemical: ["chemical", "chemicals", "specialty chemical"],
  Textile: ["textile", "textiles", "garment", "apparel"],
  Manufacturing: ["manufacturing", "industrial", "capital goods"],
  Insurance: ["insurance", "life insurance", "general insurance"],
  Media: ["media", "entertainment", "broadcasting"],
};

const MARKET_CAP_KEYWORDS: Record<MarketCapCategory, string[]> = {
  mega_cap: ["mega cap", "mega-cap", "megacap", "bluechip", "blue chip", "blue-chip", "nifty 50"],
  large_cap: ["large cap", "large-cap", "largecap", "big cap", "nifty 100", "nifty100"],
  mid_cap: ["mid cap", "mid-cap", "midcap", "medium cap", "nifty midcap"],
  small_cap: ["small cap", "small-cap", "smallcap", "micro cap", "penny"],
};

interface FilterPattern {
  patterns: RegExp[];
  build: (match: RegExpMatchArray) => ScreenerFilter | null;
}

const FILTER_PATTERNS: FilterPattern[] = [
  {
    patterns: [/(?:low|cheap)\s*(?:pe|p\/e|price[\s-]?to[\s-]?earnings?)/i],
    build: () => ({ field: "pe_ratio", operator: "lt", value: 20, label: "P/E < 20" }),
  },
  {
    patterns: [/(?:high|expensive)\s*(?:pe|p\/e)/i],
    build: () => ({ field: "pe_ratio", operator: "gt", value: 30, label: "P/E > 30" }),
  },
  {
    patterns: [/pe\s*(?:below|under|less than|<)\s*(\d+)/i, /(?:pe|p\/e)\s*<\s*(\d+)/i],
    build: (m) => ({ field: "pe_ratio", operator: "lt", value: Number(m[1]), label: `P/E < ${m[1]}` }),
  },
  {
    patterns: [/pe\s*(?:above|over|greater than|more than|>)\s*(\d+)/i],
    build: (m) => ({ field: "pe_ratio", operator: "gt", value: Number(m[1]), label: `P/E > ${m[1]}` }),
  },
  {
    patterns: [/(?:low|cheap)\s*(?:pb|p\/b|price[\s-]?to[\s-]?book)/i],
    build: () => ({ field: "pb_ratio", operator: "lt", value: 3, label: "P/B < 3" }),
  },
  {
    patterns: [/(?:high|good|strong)\s*(?:roe|return on equity)/i, /roe\s*(?:above|over|>)\s*(\d+)/i],
    build: (m) => ({ field: "roe", operator: "gt", value: m[1] ? Number(m[1]) : 15, label: `ROE > ${m[1] || 15}%` }),
  },
  {
    patterns: [/(?:high|good|strong)\s*(?:roce|return on capital)/i, /roce\s*(?:above|over|>)\s*(\d+)/i],
    build: (m) => ({ field: "roce", operator: "gt", value: m[1] ? Number(m[1]) : 15, label: `ROCE > ${m[1] || 15}%` }),
  },
  {
    patterns: [/(?:low|no|zero|minimal)\s*debt/i, /debt[\s-]?free/i],
    build: () => ({ field: "debt_to_equity", operator: "lt", value: 0.5, label: "D/E < 0.5" }),
  },
  {
    patterns: [/(?:high|good)\s*dividend/i, /dividend\s*(?:paying|yield)/i],
    build: () => ({ field: "dividend_yield", operator: "gt", value: 1.5, label: "Dividend Yield > 1.5%" }),
  },
  {
    patterns: [/(?:revenue|sales)\s*(?:growth|growing|improving)/i, /growing\s*(?:revenue|sales)/i],
    build: () => ({ field: "revenue_growth", operator: "gt", value: 10, label: "Revenue Growth > 10%" }),
  },
  {
    patterns: [/(?:profit|earnings?)\s*(?:growth|growing|improving)/i, /growing\s*(?:profit|earnings?)/i, /improving\s*earnings?/i],
    build: () => ({ field: "profit_growth", operator: "gt", value: 10, label: "Profit Growth > 10%" }),
  },
  {
    patterns: [/(?:high|strong)\s*(?:eps|earnings per share)/i],
    build: () => ({ field: "eps", operator: "gt", value: 20, label: "EPS > ₹20" }),
  },
  {
    patterns: [/undervalued/i, /value\s*(?:stock|pick|play)/i],
    build: () => ({ field: "pe_ratio", operator: "lt", value: 18, label: "Undervalued (P/E < 18)" }),
  },
  {
    patterns: [/momentum/i, /trending\s*up/i],
    build: () => ({ field: "change_pct", operator: "gt", value: 0, label: "Positive momentum" }),
  },
];

export function parseScreenerQuery(query: string): ParsedIntent {
  const lowerQuery = query.toLowerCase().trim();
  const filters: ScreenerFilter[] = [];
  const sectors: string[] = [];
  const industries: string[] = [];
  const marketCaps: MarketCapCategory[] = [];

  // Detect sectors
  for (const [sector, keywords] of Object.entries(SECTOR_KEYWORDS)) {
    if (keywords.some(kw => lowerQuery.includes(kw))) {
      sectors.push(sector);
    }
  }

  // Detect market cap
  for (const [cap, keywords] of Object.entries(MARKET_CAP_KEYWORDS)) {
    if (keywords.some(kw => lowerQuery.includes(kw))) {
      marketCaps.push(cap as MarketCapCategory);
    }
  }

  // Apply market cap filters
  for (const cap of marketCaps) {
    switch (cap) {
      case "mega_cap":
        filters.push({ field: "market_cap", operator: "gt", value: 500000, label: "Mega Cap (>₹5L Cr)" });
        break;
      case "large_cap":
        filters.push({ field: "market_cap", operator: "gt", value: 50000, label: "Large Cap (>₹50K Cr)" });
        break;
      case "mid_cap":
        filters.push({ field: "market_cap", operator: "between", value: [10000, 50000], label: "Mid Cap (₹10K-50K Cr)" });
        break;
      case "small_cap":
        filters.push({ field: "market_cap", operator: "lt", value: 10000, label: "Small Cap (<₹10K Cr)" });
        break;
    }
  }

  // Apply filter patterns
  for (const pattern of FILTER_PATTERNS) {
    for (const regex of pattern.patterns) {
      const match = lowerQuery.match(regex);
      if (match) {
        const filter = pattern.build(match);
        if (filter && !filters.some(f => f.field === filter.field)) {
          filters.push(filter);
        }
        break;
      }
    }
  }

  // Detect sort preference
  let sortBy: string | null = null;
  let sortOrder: "asc" | "desc" = "desc";
  if (/sort(?:ed)?\s*(?:by)?\s*(?:pe|p\/e)/i.test(lowerQuery)) {
    sortBy = "pe_ratio";
    sortOrder = "asc";
  } else if (/sort(?:ed)?\s*(?:by)?\s*(?:roe)/i.test(lowerQuery)) {
    sortBy = "roe";
  } else if (/sort(?:ed)?\s*(?:by)?\s*(?:market cap|mcap)/i.test(lowerQuery)) {
    sortBy = "market_cap";
  } else if (/(?:top|best|highest)/i.test(lowerQuery)) {
    sortBy = "recommendation_score";
  }

  // Detect limit
  let limit = 20;
  const limitMatch = lowerQuery.match(/(?:top|first|show)\s*(\d+)/i);
  if (limitMatch) limit = Math.min(Number(limitMatch[1]), 50);

  const explanationParts: string[] = [];
  if (sectors.length) explanationParts.push(`Sector: ${sectors.join(", ")}`);
  if (marketCaps.length) explanationParts.push(`Market cap: ${marketCaps.join(", ").replace(/_/g, " ")}`);
  if (filters.length) explanationParts.push(`Filters: ${filters.map(f => f.label).join(", ")}`);
  if (sortBy) explanationParts.push(`Sorted by ${sortBy} (${sortOrder})`);

  return {
    filters,
    sort_by: sortBy,
    sort_order: sortOrder,
    limit,
    sectors,
    industries,
    market_caps: marketCaps,
    explanation: explanationParts.length > 0
      ? explanationParts.join(" | ")
      : "General stock screen",
  };
}
