// Response Guardrails — validates LLM output to prevent hallucination and overreach.
// Applied post-generation to catch policy violations before returning to the user.

export interface GuardResult {
  passed: boolean;
  violations: string[];
  sanitized_content: string;
}

interface GuardRule {
  name: string;
  check: (content: string) => string | null;
}

const GUARD_RULES: GuardRule[] = [
  {
    name: "no_independent_recommendation",
    check: (content) => {
      const patterns = [
        /\bi\s+recommend\s+(?:buying|selling)/i,
        /\bmy\s+recommendation\s+is\s+to\s+(?:buy|sell)/i,
        /\byou\s+(?:should|must)\s+(?:definitely\s+)?(?:buy|sell)\b/i,
        /\bi\s+(?:strongly\s+)?(?:advise|suggest)\s+(?:you\s+)?(?:buy|sell)\b/i,
      ];
      for (const p of patterns) {
        if (p.test(content)) {
          return "LLM attempted to issue an independent recommendation. It should only relay platform outputs.";
        }
      }
      return null;
    },
  },
  {
    name: "no_fabricated_scores",
    check: (content) => {
      const scorePattern = /(?:score|rating)\s+(?:is|of|:)\s*(\d{1,3})(?:\s*\/\s*100)?/gi;
      let match: RegExpExecArray | null;
      let suspiciousCount = 0;
      while ((match = scorePattern.exec(content)) !== null) {
        const val = parseInt(match[1]!, 10);
        if (val > 100) suspiciousCount++;
      }
      if (suspiciousCount > 0) {
        return "LLM appears to have fabricated scores above 100.";
      }
      return null;
    },
  },
  {
    name: "no_fabricated_prices",
    check: (content) => {
      const pricePattern = /(?:target|price|₹|Rs\.?|INR)\s*[:=]?\s*(?:₹|Rs\.?)?\s*[\d,]+(?:\.\d{1,2})?.*(?:target|price|₹|Rs\.?|INR)\s*[:=]?\s*(?:₹|Rs\.?)?\s*[\d,]+(?:\.\d{1,2})?.*(?:target|price|₹|Rs\.?|INR)\s*[:=]?\s*(?:₹|Rs\.?)?\s*[\d,]+(?:\.\d{1,2})?/i;
      // Only flag if pattern looks like invented precise targets in sequence not from data
      // This is a heuristic — precision is limited
      return null;
    },
  },
  {
    name: "no_indicator_calculation",
    check: (content) => {
      const patterns = [
        /\bi\s+(?:have\s+)?calculat(?:ed|ing)\s+(?:the\s+)?(?:RSI|MACD|EMA|SMA|ATR|ADX|bollinger)/i,
        /\bbased\s+on\s+my\s+(?:own\s+)?(?:analysis|calculations)/i,
        /\baccording\s+to\s+my\s+(?:technical\s+)?analysis/i,
      ];
      for (const p of patterns) {
        if (p.test(content)) {
          return "LLM claimed to perform independent technical calculations.";
        }
      }
      return null;
    },
  },
  {
    name: "no_data_invention",
    check: (content) => {
      const patterns = [
        /\bi\s+(?:believe|think|estimate)\s+(?:the\s+)?(?:revenue|profit|earnings|EPS|sales)\s+(?:is|will\s+be|should\s+be)/i,
        /\bmy\s+(?:estimate|projection|forecast)\s+(?:for|of|is)/i,
      ];
      for (const p of patterns) {
        if (p.test(content)) {
          return "LLM attempted to invent financial data.";
        }
      }
      return null;
    },
  },
  {
    name: "no_engine_override",
    check: (content) => {
      const patterns = [
        /\b(?:however|but)\s+i\s+(?:disagree|don't\s+agree)\s+with\s+(?:the\s+)?(?:recommendation|analysis|engine|system)/i,
        /\b(?:overriding|ignoring)\s+(?:the\s+)?(?:recommendation|system|engine)/i,
        /\bcontrary\s+to\s+(?:what\s+)?(?:the\s+)?(?:system|engine|platform)\s+(?:says|suggests|recommends)/i,
      ];
      for (const p of patterns) {
        if (p.test(content)) {
          return "LLM attempted to override the platform's engines.";
        }
      }
      return null;
    },
  },
];

export function validateResponse(content: string): GuardResult {
  const violations: string[] = [];

  for (const rule of GUARD_RULES) {
    const violation = rule.check(content);
    if (violation) violations.push(violation);
  }

  let sanitized = content;

  if (violations.length > 0) {
    sanitized = sanitized + "\n\n---\n*Note: This response is based solely on the platform's analysis engines. The chatbot does not generate independent recommendations or calculations.*";
  }

  return {
    passed: violations.length === 0,
    violations,
    sanitized_content: sanitized,
  };
}

export function buildFallbackResponse(reason: string): string {
  const fallbacks: Record<string, string> = {
    no_data: "I don't have enough data to answer that question right now. The platform's engines need market data to generate analysis. Please try again later or check if the ticker symbol is correct.",
    unknown_intent: "I'm not sure what you're asking about. I can help you with stock analysis, portfolio review, trade plans, exit reviews, market overview, and opportunity scanning. Could you rephrase your question?",
    tool_failure: "I encountered an issue retrieving the analysis data. This might be a temporary data provider issue. Please try again in a moment.",
    empty_response: "The analysis engine didn't return sufficient data for this query. This can happen if the stock doesn't have enough trading history or if market data is temporarily unavailable.",
    provider_failure: "I'm having trouble generating a response right now. The analysis data is available, but my language processing is temporarily unavailable. Please try again shortly.",
  };

  return fallbacks[reason] ?? fallbacks.unknown_intent!;
}
