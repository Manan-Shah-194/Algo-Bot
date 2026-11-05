import { ensureTables } from "../schema";
import { detectIntent as copilotDetectIntent } from "../copilot/intent-router";
import { orchestrate } from "../multi-agent";
import {
  createConversation,
  getConversation,
  addMessage,
  type AIMessage,
  type AIConversation,
} from "./conversations";

export type { AIMessage, AIConversation } from "./conversations";
export {
  createConversation,
  getConversation,
  listConversations,
  addMessage,
  deleteConversation,
} from "./conversations";

export type Intent =
  | "quick_query"
  | "deep_analysis"
  | "portfolio_question"
  | "stock_research"
  | "strategy_question"
  | "general";

export interface IntentResult {
  intent: Intent;
  confidence: number;
  ticker?: string;
  copilot_intent?: string;
  entities?: Record<string, string>;
}

/* ── Intent detection ─────────────────────────────────────────────── */

const DEEP_ANALYSIS_RE =
  /(?:full|complete|deep|comprehensive|multi.?agent)\s+analysis|run\s+all\s+agents?|consensus/i;
const BUY_ANALYSIS_RE =
  /bought\s+\w+\s+at\s+[\d.]+|purchased\s+\w+\s+at\s+[\d.]+|entry\s+(?:price|at)\s+[\d.]+/i;
const PORTFOLIO_RE =
  /portfolio|holdings?|positions?|my\s+stocks?|allocation|diversif|rebalanc/i;
const STRATEGY_RE =
  /strategy|plan|approach|when\s+to\s+(?:buy|sell|exit|hold)|when\s+(?:should|to)\s+.*(?:sell|exit|hold)|till\s+when|how\s+long\s+(?:to|should)\s+hold|should\s+i\s+(?:hold|sell|exit|book)|trade\s+plan|investment\s+plan|keep\s+holding|exit\s+or\s+hold|hold\s+or\s+(?:sell|exit)/i;
const COMMON_WORDS = new Set([
  // articles, conjunctions, prepositions
  "THE","AND","FOR","BUT","NOR","YET","FROM","INTO","WITH","ABOUT","AFTER",
  "BEFORE","BETWEEN","DURING","UNDER","OVER","THROUGH","BELOW","ABOVE",
  // pronouns, determiners
  "MY","ME","HIS","HER","OUR","YOUR","ITS","THEIR","THIS","THAT","THESE","THOSE",
  "WHO","WHOM","WHICH","WHAT","WHERE","WHEN","WHY","HOW","MUCH","MANY",
  // verbs (common forms)
  "IS","ARE","WAS","WERE","WILL","WOULD","COULD","SHALL","HAS","HAD","HAVE",
  "DO","DOES","DID","CAN","MAY","MIGHT","MUST","NEED","SHOULD","OUGHT",
  "AM","BEEN","BEING","GET","GOT","GETS","GETTING","MAKE","MADE","MAKES",
  "GIVE","GAVE","TAKE","TOOK","KEEP","KEPT","COME","CAME","GOING","WENT",
  "THINK","KNOW","WANT","LIKE","TELL","SAID","SAY","LOOK","FIND","FOUND",
  "PUT","SET","RUN","SHOW","TRY","CALL","TURN","MOVE","START","STOP",
  // stock query verbs (NOT ticker symbols)
  "BUY","SELL","HOLD","BOUGHT","SOLD","HOLDING","SELLING","BUYING","HELD",
  "INVEST","INVESTED","INVESTING","TRADE","TRADED","TRADING","BOOK","BOOKED",
  "EXIT","EXITED","ENTER","ENTERED","TARGET","TARGETS","ADDED","ADD",
  // common query words
  "ANALYSE","ANALYZE","ANALYSIS","EXPLAIN","COMPARE","REVIEW","CHECK",
  "PLEASE","JUST","ALSO","ONLY","STILL","VERY","REALLY","ACTUALLY",
  "NOW","RIGHT","TILL","UNTIL","THEN","SOON","LONG","SHORT","TERM",
  "YES","NOT","NEVER","ALWAYS","ALREADY","AGAIN","EVER","HERE","THERE",
  // stock/market terms (NOT tickers)
  "PORTFOLIO","STOCK","SHARE","SHARES","SECTOR","MARKET","MARKETS",
  "RISK","RISKY","SAFE","VALUE","WORTH","PRICE","PRICED","ENTRY","LEVEL",
  "HIGH","LOW","PROFIT","LOSS","RETURNS","RETURN","GOOD","BAD","BEST","WORST",
  "MORE","LESS","BETTER","WORSE","COMPANY","COMPANIES","STOCKS","WATCHLIST",
  "STRONG","WEAK","BULLISH","BEARISH","NEUTRAL","SIGNAL","SIGNALS",
  "SUPPORT","RESISTANCE","BREAKOUT","BREAKDOWN","RALLY","CRASH","DIP",
  "CORRECTION","MOMENTUM","TREND","VOLUME","VOLATILE","VOLATILITY",
  "DIVIDEND","EARNINGS","GROWTH","DEBT","REVENUE","INCOME",
  "YEAR","MONTH","WEEK","DAY","DAYS","MONTHS","YEARS","WEEKS","DAILY",
  "TODAY","YESTERDAY","TOMORROW","RECENT","CURRENT","LAST","NEXT","FIRST",
  // common words that look like tickers
  "ANY","NEW","ALL","FULL","DEEP","PER","AGO","OLD","OWN","FEW","TOP","BOTTOM",
  "NEAR","FAR","DOWN","ALSO","EACH","EVEN","SAME","SUCH","WELL","WAY","AROUND",
  "SINCE","SOME","STILL","MOST","EVERY","BOTH","OPEN","CLOSE","BELOW","ABOVE",
]);

function extractBuyPrice(query: string): Record<string, string> {
  const m = query.match(/(?:at|price)\s+([\d.]+)/i) ?? query.match(/([\d.]+)/);
  return m?.[1] ? { buy_price: m[1] } : {};
}

export async function detectIntent(query: string): Promise<IntentResult> {
  const upper = query.toUpperCase();
  const tickerMatches = upper.match(/\b([A-Z]{2,15})\b/g);
  const tickers = tickerMatches?.filter(t => !COMMON_WORDS.has(t) && t.length >= 3) ?? [];
  const ticker = tickers[0];

  // Deep analysis takes priority
  if (DEEP_ANALYSIS_RE.test(query) && ticker) {
    return { intent: "deep_analysis", confidence: 90, ticker };
  }

  // "Bought X at Y" → buy quality analysis (before portfolio check)
  if (BUY_ANALYSIS_RE.test(query) && ticker) {
    return { intent: "stock_research", confidence: 90, ticker, copilot_intent: "buy_analysis", entities: { ticker, ...extractBuyPrice(query) } };
  }

  // Portfolio keywords
  if (PORTFOLIO_RE.test(query)) {
    return { intent: "portfolio_question", confidence: 85, ticker };
  }

  // Strategy keywords
  if (STRATEGY_RE.test(query)) {
    return { intent: "strategy_question", confidence: 80, ticker };
  }

  // Ticker mentioned → stock research
  if (ticker) {
    // Use copilot intent-router for more specific sub-classification
    const copilot = copilotDetectIntent(query);
    return {
      intent: "stock_research",
      confidence: copilot.confidence,
      ticker,
      copilot_intent: copilot.intent,
      entities: copilot.entities,
    };
  }

  // Fall back to copilot router for non-ticker queries
  const copilot = copilotDetectIntent(query);
  if (copilot.intent !== "general") {
    return {
      intent: "quick_query",
      confidence: copilot.confidence,
      copilot_intent: copilot.intent,
      entities: copilot.entities,
    };
  }

  return { intent: "general", confidence: 40 };
}

/* ── Query processing ─────────────────────────────────────────────── */

// Import copilot handler internals — we replicate the routing here
import { processQuery as copilotProcess } from "../copilot";

export async function processQuery(
  query: string,
  conversationId?: string,
): Promise<AIMessage> {
  await ensureTables();

  const intentResult = await detectIntent(query);
  let convId = conversationId;

  // Create conversation if needed
  if (!convId) {
    const title = query.slice(0, 60) + (query.length > 60 ? "..." : "");
    convId = await createConversation(title);
  }

  // Save user message
  const userMsg: AIMessage = {
    id: crypto.randomUUID(),
    role: "user",
    content: query,
    timestamp: new Date().toISOString(),
    intent: intentResult.intent,
  };
  await addMessage(convId, userMsg);

  let assistantMsg: AIMessage;

  if (intentResult.intent === "deep_analysis" && intentResult.ticker) {
    assistantMsg = await handleDeepAnalysis(intentResult.ticker, intentResult);
  } else {
    assistantMsg = await handleViaCopilot(query, intentResult);
  }

  // Save and return
  await addMessage(convId, assistantMsg);

  // Attach the conversationId so the client can continue
  (assistantMsg as any).conversation_id = convId;

  return assistantMsg;
}

/* ── Deep analysis via multi-agent orchestration ──────────────────── */

async function handleDeepAnalysis(
  ticker: string,
  intentResult: IntentResult,
): Promise<AIMessage> {
  try {
    const result = await orchestrate({ ticker });

    const agentSummaries: Record<string, any> = {};
    for (const agent of result.agents) {
      agentSummaries[agent.agent] = {
        signal: agent.signal,
        score: agent.score,
        confidence: agent.confidence,
        findings: agent.findings,
        risks: agent.risks,
      };
    }

    const parts = [
      `**${ticker} Deep Analysis** - Multi-Agent Consensus`,
      "",
      `**Signal:** ${result.consensus_signal.toUpperCase()} | **Action:** ${result.recommended_action}`,
      `**Score:** ${result.consensus_score}/100 | **Confidence:** ${result.consensus_confidence}% | **Agreement:** ${result.agent_agreement_pct}%`,
      "",
      result.final_reasoning,
    ];

    if (result.conflicts.length > 0) {
      parts.push("", "**Conflicts:**");
      for (const c of result.conflicts.slice(0, 3)) {
        parts.push(`- ${c.disagreement}`);
        parts.push(`  Resolution: ${c.resolution}`);
      }
    }

    if (result.key_findings.length > 0) {
      parts.push("", "**Key Findings:**");
      for (const f of result.key_findings.slice(0, 8)) {
        parts.push(`- ${f}`);
      }
    }

    if (result.key_risks.length > 0) {
      parts.push("", "**Key Risks:**");
      for (const r of result.key_risks.slice(0, 5)) {
        parts.push(`- ${r}`);
      }
    }

    return {
      id: crypto.randomUUID(),
      role: "assistant",
      content: parts.join("\n"),
      timestamp: new Date().toISOString(),
      intent: "deep_analysis",
      agents_used: result.data_sources,
      confidence: result.consensus_confidence,
      sources: result.data_sources,
      multi_agent_analysis: {
        consensus_signal: result.consensus_signal,
        consensus_score: result.consensus_score,
        recommended_action: result.recommended_action,
        agent_agreement_pct: result.agent_agreement_pct,
        agents: agentSummaries,
        conflicts: result.conflicts,
      },
    };
  } catch (e: any) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      content: `Could not run deep analysis for ${ticker}: ${e.message ?? "Unknown error"}`,
      timestamp: new Date().toISOString(),
      intent: "deep_analysis",
      confidence: 0,
    };
  }
}

/* ── Route through copilot for all other intents ──────────────────── */

async function handleViaCopilot(
  query: string,
  intentResult: IntentResult,
): Promise<AIMessage> {
  try {
    const result = await copilotProcess(query);
    const resp = result.response;

    return {
      id: crypto.randomUUID(),
      role: "assistant",
      content: resp.content,
      timestamp: new Date().toISOString(),
      intent: intentResult.intent,
      confidence: intentResult.confidence,
      sources: resp.intent ? [resp.intent] : undefined,
    };
  } catch (e: any) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      content: `Sorry, I could not process that request: ${e.message ?? "Unknown error"}`,
      timestamp: new Date().toISOString(),
      intent: intentResult.intent,
      confidence: 0,
    };
  }
}
