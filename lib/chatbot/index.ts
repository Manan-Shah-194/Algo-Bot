// Chatbot — public API.
//
// Import everything from this index file:
//   import { analyzeStock, orchestrate, routeQuery, ... } from "@/lib/chatbot";

// ── Tool Layer (Phase 15) ──────────────────────────────────────────────────────

export {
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

export type {
  ToolResult,
  StockAnalysis,
  StockComparison,
  StockComparisonEntry,
  RecommendationExplanation,
  OpportunityScanResult,
  OpportunityScanEntry,
  TradePlanResult,
  ExitReviewResult,
  RecHistoryResult,
  PortfolioSummaryResult,
  PortfolioRiskResult,
  PortfolioAllocationResult,
  MarketContextResult,
} from "./types";

// ── Orchestration Layer (Phase 16) ─────────────────────────────────────────────

export { routeQuery, expandIntents } from "./router";
export type { IntentType, RoutedIntent, RouterResult } from "./router";

export { buildContext, contextToText } from "./context-builder";
export type { ChatContext, ContextSection } from "./context-builder";

export { getSystemPrompt, selectTemplate, buildUserPrompt } from "./prompts";
export type { PromptTemplate } from "./prompts";

export {
  generateResponse,
  getLLMProvider,
  setLLMProvider,
  geminiProvider,
} from "./llm";
export type { LLMProvider, LLMMessage, LLMResponse, LLMConfig } from "./llm";

export { validateResponse, buildFallbackResponse } from "./guards";
export type { GuardResult } from "./guards";

// ── Orchestrate (full pipeline) ────────────────────────────────────────────────

import { routeQuery, expandIntents } from "./router";
import { buildContext, contextToText } from "./context-builder";
import { selectTemplate, getSystemPrompt, buildUserPrompt } from "./prompts";
import { generateResponse } from "./llm";
import { validateResponse, buildFallbackResponse } from "./guards";
import type { LLMConfig } from "./llm";

export interface OrchestrateResult {
  response: string;
  intents: string[];
  guard_passed: boolean;
  violations: string[];
  has_data: boolean;
}

export async function orchestrate(
  query: string,
  config?: LLMConfig
): Promise<OrchestrateResult> {
  const routed = routeQuery(query);

  if (routed.intents.length === 0) {
    return {
      response: buildFallbackResponse("unknown_intent"),
      intents: [],
      guard_passed: true,
      violations: [],
      has_data: false,
    };
  }

  const expanded = expandIntents(routed);
  const context = await buildContext(expanded);

  if (!context.has_data) {
    return {
      response: buildFallbackResponse("no_data"),
      intents: expanded.map(i => i.type),
      guard_passed: true,
      violations: [],
      has_data: false,
    };
  }

  const template = selectTemplate(expanded.map(i => i.type));
  const systemPrompt = getSystemPrompt(template);
  const contextText = contextToText(context);
  const userPrompt = buildUserPrompt(query, contextText);

  try {
    const llmResponse = await generateResponse(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      config
    );

    if (!llmResponse.content) {
      return {
        response: buildFallbackResponse("empty_response"),
        intents: expanded.map(i => i.type),
        guard_passed: true,
        violations: [],
        has_data: true,
      };
    }

    const guard = validateResponse(llmResponse.content);

    return {
      response: guard.sanitized_content,
      intents: expanded.map(i => i.type),
      guard_passed: guard.passed,
      violations: guard.violations,
      has_data: true,
    };
  } catch {
    return {
      response: buildFallbackResponse("provider_failure"),
      intents: expanded.map(i => i.type),
      guard_passed: true,
      violations: [],
      has_data: true,
    };
  }
}
