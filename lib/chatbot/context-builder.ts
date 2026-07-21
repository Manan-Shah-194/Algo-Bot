// Context Builder — combines tool outputs into structured context for the LLM.
// The LLM receives clean, labeled sections rather than raw JSON.

import type { RoutedIntent } from "./router";
import type {
  ToolResult,
  StockAnalysis,
  StockComparison,
  RecommendationExplanation,
  OpportunityScanResult,
  TradePlanResult,
  ExitReviewResult,
  RecHistoryResult,
  PortfolioSummaryResult,
  PortfolioRiskResult,
  PortfolioAllocationResult,
  MarketContextResult,
} from "./types";
import {
  analyzeStock,
  compareStocks,
  explainRecommendation,
  getOpportunityScan,
  getTradePlan,
  getExitReview,
  getRecommendationHistory,
  getPortfolioSummary,
  getPortfolioRisk,
  getPortfolioAllocation,
  getMarketContext,
  getPortfolioHealth,
  getPortfolioInsights,
  getResearchWorkspace,
} from "./tools";
import type { Horizon } from "../scoring";
import type { UniverseSource } from "../universe";

export interface ContextSection {
  label: string;
  intent: string;
  data: unknown;
  error?: string;
}

export interface ChatContext {
  sections: ContextSection[];
  symbols: string[];
  has_data: boolean;
  generated_at: string;
}

type ToolExecutor = (intent: RoutedIntent) => Promise<ContextSection | ContextSection[]>;

const EXECUTORS: Record<string, ToolExecutor> = {
  analyze_stock: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    const horizon = (intent.params.horizon as Horizon) ?? "medium";

    if (symbols.length === 0) {
      return { label: "Stock Analysis", intent: "analyze_stock", data: null, error: "No ticker specified." };
    }

    if (symbols.length > 1) {
      const result = await compareStocks(symbols);
      return makeSection("Stock Comparison", "analyze_stock", result);
    }

    const result = await analyzeStock(symbols[0]!, horizon);
    return makeSection(`Analysis: ${symbols[0]}`, "analyze_stock", result);
  },

  compare_stocks: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length < 2) {
      return { label: "Stock Comparison", intent: "compare_stocks", data: null, error: "Need at least 2 tickers to compare." };
    }
    const result = await compareStocks(symbols);
    return makeSection("Stock Comparison", "compare_stocks", result);
  },

  explain_recommendation: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Recommendation Explanation", intent: "explain_recommendation", data: null, error: "No ticker specified." };
    }
    const result = await explainRecommendation(symbols[0]!);
    return makeSection(`Recommendation: ${symbols[0]}`, "explain_recommendation", result);
  },

  explain_opportunity: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Opportunity Classification", intent: "explain_opportunity", data: null, error: "No ticker specified." };
    }
    const result = await analyzeStock(symbols[0]!, "medium");
    return makeSection(`Opportunity: ${symbols[0]}`, "explain_opportunity", result);
  },

  explain_entry_readiness: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Entry Readiness", intent: "explain_entry_readiness", data: null, error: "No ticker specified." };
    }
    const result = await analyzeStock(symbols[0]!, "medium");
    return makeSection(`Entry Readiness: ${symbols[0]}`, "explain_entry_readiness", result);
  },

  explain_exit_review: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Exit Review", intent: "explain_exit_review", data: null, error: "No ticker specified." };
    }
    const result = await getExitReview(symbols[0]!);
    return makeSection(`Exit Review: ${symbols[0]}`, "explain_exit_review", result);
  },

  generate_trade_plan: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Trade Plan", intent: "generate_trade_plan", data: null, error: "No ticker specified." };
    }
    const result = await getTradePlan(symbols[0]!);
    return makeSection(`Trade Plan: ${symbols[0]}`, "generate_trade_plan", result);
  },

  opportunity_search: async (intent) => {
    const result = await getOpportunityScan({
      universe: intent.params.universe as UniverseSource | undefined,
      minScore: intent.params.minScore as number | undefined,
      classification: intent.params.classification as string | undefined,
      limit: 10,
    });
    return makeSection("Opportunity Scan", "opportunity_search", result);
  },

  portfolio_health: async () => {
    const result = await getPortfolioHealth();
    return makeSection("Portfolio Health", "portfolio_health", result);
  },

  portfolio_insights: async () => {
    const result = await getPortfolioInsights();
    return makeSection("Portfolio Insights", "portfolio_insights", result);
  },

  portfolio_summary: async () => {
    const result = await getPortfolioSummary();
    return makeSection("Portfolio Summary", "portfolio_summary", result);
  },

  portfolio_risk: async () => {
    const result = await getPortfolioRisk();
    return makeSection("Portfolio Risk", "portfolio_risk", result);
  },

  portfolio_allocation: async () => {
    const result = await getPortfolioAllocation();
    return makeSection("Portfolio Allocation", "portfolio_allocation", result);
  },

  recommendation_history: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Recommendation History", intent: "recommendation_history", data: null, error: "No ticker specified." };
    }
    const limit = (intent.params.limit as number) ?? 20;
    const result = await getRecommendationHistory(symbols[0]!, limit);
    return makeSection(`History: ${symbols[0]}`, "recommendation_history", result);
  },

  market_overview: async () => {
    const result = await getMarketContext();
    return makeSection("Market Context", "market_overview", result);
  },

  research_request: async (intent) => {
    const symbols = (intent.params.symbols as string[]) ?? [];
    if (symbols.length === 0) {
      return { label: "Research", intent: "research_request", data: null, error: "No ticker specified for research." };
    }
    const result = await getResearchWorkspace(symbols[0]!, { includePeers: true });
    return makeSection(`Research: ${symbols[0]}`, "research_request", result);
  },
};

function makeSection(
  label: string,
  intent: string,
  result: ToolResult<unknown>
): ContextSection {
  if (!result.success) {
    return { label, intent, data: null, error: result.error ?? "Unknown error" };
  }
  return { label, intent, data: result.data };
}

export async function buildContext(intents: RoutedIntent[]): Promise<ChatContext> {
  const sections: ContextSection[] = [];
  const symbolSet = new Set<string>();

  const seen = new Set<string>();

  for (const intent of intents) {
    const key = `${intent.type}:${JSON.stringify(intent.params)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const executor = EXECUTORS[intent.type];
    if (!executor) {
      sections.push({
        label: "Unknown",
        intent: intent.type,
        data: null,
        error: `Unrecognized intent: ${intent.type}`,
      });
      continue;
    }

    try {
      const result = await executor(intent);
      if (Array.isArray(result)) {
        sections.push(...result);
      } else {
        sections.push(result);
      }
    } catch (e: any) {
      sections.push({
        label: intent.type,
        intent: intent.type,
        data: null,
        error: String(e?.message || e),
      });
    }

    const symbols = (intent.params.symbols as string[]) ?? [];
    for (const s of symbols) symbolSet.add(s);
  }

  return {
    sections,
    symbols: [...symbolSet],
    has_data: sections.some(s => s.data != null),
    generated_at: new Date().toISOString(),
  };
}

export function contextToText(context: ChatContext): string {
  if (!context.has_data) {
    const errors = context.sections
      .filter(s => s.error)
      .map(s => `${s.label}: ${s.error}`)
      .join("\n");
    return errors || "No data available for this query.";
  }

  const parts: string[] = [];

  for (const section of context.sections) {
    if (section.error) {
      parts.push(`## ${section.label}\n[Error: ${section.error}]`);
      continue;
    }
    if (section.data == null) continue;

    parts.push(`## ${section.label}\n${JSON.stringify(section.data, null, 2)}`);
  }

  return parts.join("\n\n");
}
