// Intent Router — identifies user intent(s) from natural language queries.
// Extensible: add new intents by appending to INTENT_DEFINITIONS.

export type IntentType =
  | "analyze_stock"
  | "compare_stocks"
  | "explain_recommendation"
  | "explain_opportunity"
  | "explain_entry_readiness"
  | "explain_exit_review"
  | "portfolio_health"
  | "portfolio_insights"
  | "generate_trade_plan"
  | "opportunity_search"
  | "portfolio_summary"
  | "portfolio_risk"
  | "portfolio_allocation"
  | "recommendation_history"
  | "market_overview"
  | "research_request";

export interface IntentDefinition {
  type: IntentType;
  keywords: string[];
  patterns: RegExp[];
  extractParams: (query: string) => Record<string, unknown>;
}

export interface RoutedIntent {
  type: IntentType;
  confidence: number;
  params: Record<string, unknown>;
}

export interface RouterResult {
  intents: RoutedIntent[];
  raw_query: string;
}

const TICKER_PATTERN = /\b([A-Z]{2,20}(?:\.NS|\.BO)?)\b/g;
const TICKER_CONTEXT = /(?:of|for|about|on|stock|ticker|share)\s+([A-Za-z]{2,20})/gi;

function extractTickers(query: string): string[] {
  const tickers = new Set<string>();
  const upper = query.toUpperCase();

  const explicit = upper.match(TICKER_PATTERN) ?? [];
  for (const t of explicit) {
    if (!COMMON_WORDS.has(t)) tickers.add(t.replace(/\.(NS|BO)$/, ""));
  }

  let m: RegExpExecArray | null;
  const ctx = new RegExp(TICKER_CONTEXT.source, "gi");
  while ((m = ctx.exec(query)) !== null) {
    const candidate = m[1]!.toUpperCase();
    if (candidate.length >= 2 && !COMMON_WORDS.has(candidate)) {
      tickers.add(candidate);
    }
  }

  return [...tickers];
}

const COMMON_WORDS = new Set([
  "THE", "AND", "FOR", "ARE", "BUT", "NOT", "YOU", "ALL", "CAN",
  "HER", "WAS", "ONE", "OUR", "OUT", "BUY", "SELL", "HOLD",
  "HOW", "WHY", "WHAT", "WHEN", "WHERE", "WHICH", "SHOULD",
  "TODAY", "NOW", "THIS", "THAT", "WITH", "FROM", "HAVE", "WILL",
  "MY", "IS", "IT", "IN", "TO", "DO", "OF", "SO", "IF", "OR",
  "VS", "RSI", "ATR", "EMA", "SMA", "PE", "PB", "ROE", "IRR",
  "BEST", "GOOD", "BAD", "TOP", "LOW", "HIGH", "LONG", "SHORT",
  "RISK", "SAFE", "MAX", "MIN", "AVG", "BIG", "NEW", "OLD",
]);

const INTENT_DEFINITIONS: IntentDefinition[] = [
  {
    type: "analyze_stock",
    keywords: ["analyze", "analysis", "review", "look at", "check", "examine", "assess", "evaluate", "should i buy", "should i sell", "what about", "how is", "how's"],
    patterns: [
      /(?:analy[sz]e|review|check|examine|assess|evaluate)\s+/i,
      /(?:should\s+i\s+(?:buy|sell|hold))\s+/i,
      /(?:what\s+(?:about|do you think of))\s+/i,
      /(?:how\s+(?:is|are|does))\s+\w+\s+(?:look|doing|performing)/i,
      /(?:give\s+me\s+(?:a|the)\s+(?:analysis|view|opinion))/i,
    ],
    extractParams: (q) => {
      const tickers = extractTickers(q);
      const horizon = /short\s*term/i.test(q) ? "short" : /long\s*term/i.test(q) ? "long" : "medium";
      return { symbols: tickers, horizon };
    },
  },
  {
    type: "compare_stocks",
    keywords: ["compare", "comparison", "versus", "vs", "better", "which one", "between"],
    patterns: [
      /compare\s+/i,
      /\bvs\.?\b/i,
      /(?:which\s+(?:is|one)\s+better)/i,
      /(?:between)\s+\w+\s+(?:and|or|vs)/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
  {
    type: "explain_recommendation",
    keywords: ["explain", "why", "reason", "justification", "how come", "what makes"],
    patterns: [
      /(?:explain|why)\s+(?:is\s+\w+\s+(?:a\s+)?(?:buy|sell|hold))/i,
      /(?:why|reason|justification)\s+(?:for|behind)\s+(?:the\s+)?(?:recommendation|call|rating)/i,
      /what\s+makes\s+\w+\s+a\s+(?:buy|sell|hold)/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
  {
    type: "explain_opportunity",
    keywords: ["opportunity", "classification", "category", "type of stock", "what kind", "compounder", "value", "momentum", "breakout"],
    patterns: [
      /(?:what\s+(?:type|kind|category)\s+(?:of|is))/i,
      /(?:opportunity|classification)\s+(?:for|of)/i,
      /(?:why\s+is\s+\w+\s+(?:classified|categorized))/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
  {
    type: "explain_entry_readiness",
    keywords: ["entry", "when to buy", "timing", "ready", "readiness", "right time", "good time"],
    patterns: [
      /(?:when\s+(?:should\s+i|to)\s+(?:buy|enter))/i,
      /(?:is\s+(?:it|now)\s+(?:a\s+)?good\s+time)/i,
      /(?:entry\s+(?:readiness|timing|point|score))/i,
      /(?:ready\s+to\s+(?:buy|enter))/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
  {
    type: "explain_exit_review",
    keywords: ["exit", "sell", "reduce", "should i exit", "should i sell", "hold or sell", "keep or sell"],
    patterns: [
      /(?:should\s+i\s+(?:exit|sell|reduce|cut))/i,
      /(?:exit\s+(?:review|signal|plan))/i,
      /(?:hold\s+or\s+sell)/i,
      /(?:keep\s+or\s+(?:sell|exit))/i,
      /(?:time\s+to\s+(?:exit|sell|book\s+profit))/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
  {
    type: "generate_trade_plan",
    keywords: ["trade plan", "how to trade", "entry zone", "stop loss", "target", "position size", "how to execute"],
    patterns: [
      /(?:trade\s+plan)/i,
      /(?:how\s+(?:to|should\s+i)\s+(?:trade|execute|enter))/i,
      /(?:(?:entry|stop|target)\s+(?:zone|loss|price|level))/i,
      /(?:position\s+siz)/i,
      /(?:risk.?reward|r.?r\s+ratio)/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
  {
    type: "opportunity_search",
    keywords: ["opportunities", "scan", "screen", "find stocks", "best stocks", "top picks", "ideas", "what to buy"],
    patterns: [
      /(?:opportunit(?:y|ies))/i,
      /(?:scan|screen|find)\s+(?:stocks|opportunities)/i,
      /(?:best|top)\s+(?:stocks|picks|ideas)/i,
      /(?:what\s+(?:should\s+i|to)\s+buy)/i,
      /(?:any\s+(?:good|new)\s+(?:stocks|ideas|picks))/i,
    ],
    extractParams: (q) => {
      const params: Record<string, unknown> = {};
      if (/watchlist/i.test(q)) params.universe = "watchlist";
      else if (/holdings|portfolio/i.test(q)) params.universe = "holdings";
      else if (/nse|liquid/i.test(q)) params.universe = "nse_liquid";
      const scoreMatch = q.match(/(?:above|over|min(?:imum)?|score\s*[>≥])\s*(\d+)/i);
      if (scoreMatch) params.minScore = parseInt(scoreMatch[1]!, 10);
      return params;
    },
  },
  {
    type: "portfolio_health",
    keywords: ["portfolio health", "how healthy", "strongest holdings", "weakest holdings", "attention", "deteriorated", "strongest", "weakest"],
    patterns: [
      /(?:how\s+healthy\s+is\s+my\s+portfolio)/i,
      /(?:portfolio\s+health)/i,
      /(?:strongest|weakest)\s+(?:holdings?|stocks?|positions?)/i,
      /(?:which\s+(?:stocks?|holdings?)\s+(?:need|deserve|require)\s+attention)/i,
      /(?:(?:have|has)\s+deteriorated)/i,
      /(?:portfolio\s+(?:analysis|assessment|review|check))/i,
      /(?:analyze\s+(?:my\s+)?portfolio)/i,
    ],
    extractParams: () => ({}),
  },
  {
    type: "portfolio_insights",
    keywords: ["insights", "observations", "what should i know", "any alerts", "any risks", "portfolio opportunities", "proactive"],
    patterns: [
      /(?:portfolio\s+insights?)/i,
      /(?:what\s+should\s+i\s+(?:know|watch|be\s+aware))/i,
      /(?:any\s+(?:alerts?|warnings?|risks?|issues?))/i,
      /(?:any\s+(?:opportunities|ideas)\s+in\s+(?:my\s+)?portfolio)/i,
      /(?:what's\s+(?:happening|going\s+on)\s+(?:with|in)\s+my\s+portfolio)/i,
      /(?:portfolio\s+(?:alerts?|warnings?|observations?))/i,
    ],
    extractParams: () => ({}),
  },
  {
    type: "portfolio_summary",
    keywords: ["portfolio", "holdings", "my stocks", "positions", "invested", "pnl", "p&l", "returns", "xirr"],
    patterns: [
      /(?:my\s+)?(?:portfolio|holdings|positions)\s*(?:summary|overview)?/i,
      /(?:how\s+(?:is|are)\s+my\s+(?:stocks|investments|portfolio))/i,
      /(?:total\s+(?:invested|returns|pnl|p&l))/i,
      /(?:what's\s+my\s+(?:portfolio|return|pnl))/i,
    ],
    extractParams: () => ({}),
  },
  {
    type: "portfolio_risk",
    keywords: ["risk", "drawdown", "volatility", "sharpe", "beta", "concentration"],
    patterns: [
      /(?:portfolio|my)\s+risk/i,
      /(?:drawdown|volatility|sharpe|beta)\b/i,
      /(?:how\s+risky\s+is\s+my)/i,
      /(?:risk\s+(?:metrics|analysis|assessment))/i,
    ],
    extractParams: () => ({}),
  },
  {
    type: "portfolio_allocation",
    keywords: ["allocation", "sector", "diversification", "weightage", "exposure"],
    patterns: [
      /(?:sector|position)\s+(?:allocation|breakdown|split)/i,
      /(?:diversif(?:ied|ication))/i,
      /(?:how\s+(?:am\s+i|is\s+my)\s+(?:portfolio\s+)?(?:allocated|diversified))/i,
      /(?:exposure\s+(?:to|by))/i,
    ],
    extractParams: () => ({}),
  },
  {
    type: "recommendation_history",
    keywords: ["history", "past recommendations", "changes", "track record", "previous calls"],
    patterns: [
      /(?:recommendation|call)\s+history/i,
      /(?:past|previous|historical)\s+(?:recommendations|calls|ratings)/i,
      /(?:how\s+has\s+(?:the\s+)?(?:recommendation|call)\s+changed)/i,
      /(?:track\s+record)/i,
    ],
    extractParams: (q) => {
      const tickers = extractTickers(q);
      const limitMatch = q.match(/(?:last|recent|top)\s+(\d+)/i);
      return { symbols: tickers, limit: limitMatch ? parseInt(limitMatch[1]!, 10) : 20 };
    },
  },
  {
    type: "market_overview",
    keywords: ["market", "nifty", "regime", "overall market", "market condition", "bull", "bear"],
    patterns: [
      /(?:market\s+(?:overview|condition|status|context|regime))/i,
      /(?:how\s+(?:is|are)\s+(?:the\s+)?market)/i,
      /(?:bull(?:ish)?|bear(?:ish)?)\s+(?:market|phase)/i,
      /(?:what's\s+(?:the\s+)?market)/i,
      /(?:overall\s+market)/i,
    ],
    extractParams: () => ({}),
  },
  {
    type: "research_request",
    keywords: ["tell me about", "what is", "explain", "how does", "fundamentals of"],
    patterns: [
      /(?:tell\s+me\s+about)/i,
      /(?:what\s+is|what\s+are)\s+(?:the\s+)?(?:fundamentals|financials|business)/i,
      /(?:how\s+does\s+\w+\s+(?:make\s+money|work|operate))/i,
      /(?:fundamentals\s+(?:of|for))/i,
    ],
    extractParams: (q) => ({ symbols: extractTickers(q) }),
  },
];

function scoreIntent(def: IntentDefinition, query: string): number {
  const lower = query.toLowerCase();
  let score = 0;

  for (const kw of def.keywords) {
    if (lower.includes(kw)) score += 10;
  }

  for (const pat of def.patterns) {
    if (pat.test(query)) score += 20;
  }

  return score;
}

export function routeQuery(query: string): RouterResult {
  const scored: { def: IntentDefinition; score: number }[] = [];

  for (const def of INTENT_DEFINITIONS) {
    const s = scoreIntent(def, query);
    if (s > 0) scored.push({ def, score: s });
  }

  scored.sort((a, b) => b.score - a.score);

  const intents: RoutedIntent[] = [];
  const maxScore = scored[0]?.score ?? 0;

  for (const { def, score } of scored) {
    if (score < 10) break;
    if (intents.length >= 3) break;
    if (intents.length > 0 && score < maxScore * 0.4) break;

    intents.push({
      type: def.type,
      confidence: Math.min(score / 40, 1),
      params: def.extractParams(query),
    });
  }

  if (intents.length === 0) {
    const tickers = extractTickers(query);
    if (tickers.length > 0) {
      intents.push({
        type: "analyze_stock",
        confidence: 0.3,
        params: { symbols: tickers, horizon: "medium" },
      });
    }
  }

  return { intents, raw_query: query };
}

export function expandIntents(result: RouterResult): RoutedIntent[] {
  const expanded: RoutedIntent[] = [...result.intents];
  const types = new Set(expanded.map(i => i.type));

  const primary = expanded[0];
  if (!primary) return expanded;

  if (primary.type === "analyze_stock" && !types.has("generate_trade_plan")) {
    const symbols = (primary.params.symbols as string[]) ?? [];
    if (symbols.length === 1) {
      expanded.push({
        type: "explain_entry_readiness",
        confidence: 0.5,
        params: { symbols },
      });
      expanded.push({
        type: "generate_trade_plan",
        confidence: 0.5,
        params: { symbols },
      });
    }
  }

  if (primary.type === "explain_exit_review" && !types.has("analyze_stock")) {
    const symbols = (primary.params.symbols as string[]) ?? [];
    if (symbols.length > 0) {
      expanded.push({
        type: "analyze_stock",
        confidence: 0.4,
        params: { symbols, horizon: "medium" },
      });
    }
  }

  return expanded;
}
