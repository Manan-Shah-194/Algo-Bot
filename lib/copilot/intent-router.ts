import type { CopilotIntent, IntentMatch } from "./types";

const INTENT_PATTERNS: { intent: CopilotIntent; patterns: RegExp[]; entityExtractors?: Record<string, RegExp> }[] = [
  {
    intent: "explain_recommendation",
    patterns: [
      /why\s+is\s+(\w+)\s+rated/i,
      /explain\s+(\w+)\s+recommendation/i,
      /why\s+(\w+)\s+(buy|sell|hold)/i,
      /explain\s+why\s+(\w+)/i,
      /recommendation\s+for\s+(\w+)/i,
    ],
    entityExtractors: { ticker: /\b([A-Z]{2,15})\b/ },
  },
  {
    intent: "stock_comparison",
    patterns: [
      /compare\s+(\w+)\s+(?:and|vs|with|&)\s+(\w+)/i,
      /(\w+)\s+vs\s+(\w+)/i,
      /difference\s+between\s+(\w+)\s+and\s+(\w+)/i,
    ],
    entityExtractors: { ticker_a: /compare\s+(\w+)/i, ticker_b: /(?:and|vs|with|&)\s+(\w+)/i },
  },
  {
    intent: "stock_analysis",
    patterns: [
      /(?:analyse|analyze|analysis|review)\s+(\w+)/i,
      /(?:tell|what)\s+(?:me\s+)?about\s+(\w+)\s+(?:stock|share)/i,
      /how\s+is\s+(\w+)\s+(?:doing|performing)/i,
      /(\w+)\s+(?:stock|share)\s+(?:analysis|review)/i,
    ],
    entityExtractors: { ticker: /\b([A-Z]{2,15})\b/ },
  },
  {
    intent: "portfolio_analysis",
    patterns: [
      /portfolio\s+(?:analysis|review|summary|health|performance)/i,
      /how\s+is\s+my\s+portfolio/i,
      /portfolio\s+(?:underperform|overperform)/i,
      /my\s+(?:holdings|portfolio|positions)/i,
      /why\s+.*portfolio.*underperform/i,
    ],
  },
  {
    intent: "risk_analysis",
    patterns: [
      /(?:risk|risky|riskiest|dangerous)\s+(?:holdings|stocks|positions)/i,
      /which\s+holdings?\s+(?:increase|add)\s+.*risk/i,
      /portfolio\s+risk/i,
      /stress\s+test/i,
      /what\s+happens\s+if/i,
    ],
  },
  {
    intent: "opportunities",
    patterns: [
      /opportunit/i,
      /what\s+should\s+I\s+(?:buy|research|look\s+at)/i,
      /summarize\s+.*opportunit/i,
      /today'?s?\s+opportunit/i,
      /what\s+to\s+research/i,
    ],
  },
  {
    intent: "sector_analysis",
    patterns: [
      /sector\s+(?:analysis|rotation|performance|trend)/i,
      /which\s+sectors?\s+(?:are|is)/i,
      /(?:best|worst|top|bottom)\s+sector/i,
      /sector\s+(?:leader|laggard)/i,
    ],
  },
  {
    intent: "macro_analysis",
    patterns: [
      /macro|economic|economy|inflation|gdp|interest\s+rate|rbi|fed/i,
      /market\s+(?:outlook|condition|environment)/i,
    ],
  },
  {
    intent: "diversification",
    patterns: [
      /diversif/i,
      /(?:too\s+)?concentrated/i,
      /correlation/i,
      /rebalanc/i,
    ],
  },
  {
    intent: "alerts_summary",
    patterns: [
      /alert|notification|warning/i,
      /what\s+changed/i,
      /any\s+(?:new|recent)\s+(?:alert|signal|change)/i,
    ],
  },
  {
    intent: "earnings_analysis",
    patterns: [
      /earnings?\s+(?:of|for|analysis|report|review)/i,
      /quarterly\s+results?/i,
      /(\w+)\s+earnings/i,
    ],
    entityExtractors: { ticker: /\b([A-Z]{2,15})\b/ },
  },
  {
    intent: "research_summary",
    patterns: [
      /research\s+(?:notes?|summary)/i,
      /my\s+(?:notes?|research)/i,
      /summarize\s+(?:my\s+)?research/i,
    ],
  },
  {
    intent: "watchlist_analysis",
    patterns: [
      /watchlist\s+(?:analysis|health|summary|review|manager)/i,
      /how\s+is\s+my\s+watchlist/i,
      /watchlist\s+(?:stocks?|picks?)/i,
      /analyze\s+(?:my\s+)?watchlist/i,
    ],
  },
  {
    intent: "journal_query",
    patterns: [
      /journal\s+(?:summary|analysis|review|insights?)/i,
      /my\s+(?:journal|trading\s+journal)/i,
      /investment\s+journal/i,
      /journal\s+(?:entry|entries|lesson|mistake)/i,
    ],
  },
  {
    intent: "dividend_analysis",
    patterns: [
      /dividend\s+(?:analysis|yield|income|portfolio|screen)/i,
      /(\w+)\s+dividend/i,
      /dividend\s+(?:of|for)\s+(\w+)/i,
      /my\s+dividend\s+income/i,
    ],
    entityExtractors: { ticker: /\b([A-Z]{2,15})\b/ },
  },
  {
    intent: "insider_analysis",
    patterns: [
      /insider\s+(?:activity|trading|buying|selling)/i,
      /promoter\s+(?:holding|pledge|stake)/i,
      /(?:fii|dii)\s+(?:holding|activity|buying|selling)/i,
      /insider\s+(?:of|for|in)\s+(\w+)/i,
    ],
    entityExtractors: { ticker: /\b([A-Z]{2,15})\b/ },
  },
  {
    intent: "ipo_query",
    patterns: [
      /ipo\s+(?:analysis|dashboard|list|upcoming|open|status)/i,
      /upcoming\s+ipo/i,
      /ipo\s+(?:gmp|subscription|listing)/i,
      /should\s+I\s+(?:apply|subscribe)\s+.*ipo/i,
    ],
  },
  {
    intent: "multi_agent_analysis",
    patterns: [
      /multi.?agent\s+(?:analysis|review|report)/i,
      /(?:full|complete|deep|comprehensive)\s+analysis\s+(?:of\s+)?(\w+)/i,
      /run\s+all\s+agents?\s+(?:on|for)\s+(\w+)/i,
      /consensus\s+(?:on|for|analysis)/i,
    ],
    entityExtractors: { ticker: /\b([A-Z]{2,15})\b/ },
  },
];

export function detectIntent(query: string): IntentMatch {
  const upperQuery = query.toUpperCase();

  for (const { intent, patterns, entityExtractors } of INTENT_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(query)) {
        const entities: Record<string, string> = {};

        if (entityExtractors) {
          for (const [key, extractor] of Object.entries(entityExtractors)) {
            const match = query.match(extractor);
            if (match?.[1]) entities[key] = match[1].toUpperCase();
          }
        }

        const tickerMatch = upperQuery.match(/\b([A-Z]{2,15})\b/g);
        if (tickerMatch && !entities.ticker) {
          const commonWords = new Set(["THE", "AND", "FOR", "WHY", "HOW", "WHAT", "TELL", "ABOUT", "WITH", "MY", "IS", "ARE", "DO", "DOES", "CAN", "SHOULD", "WHICH", "TODAY", "BUY", "SELL", "HOLD", "VS", "COMPARE", "ANALYSE", "ANALYZE", "EXPLAIN", "PORTFOLIO", "STOCK", "SHARE", "SECTOR", "MARKET", "RISK", "ANY", "NEW", "ME"]);
          const tickers = tickerMatch.filter(t => !commonWords.has(t) && t.length >= 3);
          if (tickers[0]) entities.ticker = tickers[0];
          if (tickers[1]) entities.ticker_b = tickers[1];
        }

        return { intent, confidence: 85, entities };
      }
    }
  }

  return { intent: "general", confidence: 40, entities: {} };
}
