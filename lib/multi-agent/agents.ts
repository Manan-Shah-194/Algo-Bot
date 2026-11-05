import { computeScoring, type ScoringResult } from "../scoring";
import { analyzeDividend } from "../dividend-intelligence";
import { buildHoldingInsights } from "../portfolio-ai/insights";
import { generateResponse } from "../chatbot/llm";
import type { AgentOutput, AgentType } from "./types";

function makeOutput(agent: AgentType, ticker: string, score: number, confidence: number, signal: "bullish" | "bearish" | "neutral", findings: string[], risks: string[], data: Record<string, any> = {}, method: "llm" | "deterministic" = "deterministic", model?: string): AgentOutput {
  return { agent, ticker, confidence, signal, score, findings, risks, data, timestamp: new Date().toISOString(), method, model };
}

export async function runTechnicalAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const tech = s.factors.technical;
    const score = tech.score;
    const signal = score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
    return makeOutput("technical", ticker, score, tech.available ? 75 : 30, signal,
      tech.strengths.slice(0, 3),
      tech.weaknesses.slice(0, 3),
      { trend: s.technical_details, regime: s.market_context?.regime }
    );
  } catch {
    return makeOutput("technical", ticker, 50, 10, "neutral", ["Data unavailable"], [], {});
  }
}

export async function runFundamentalAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const fund = s.factors.fundamental;
    const score = fund.score;
    const signal = score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
    return makeOutput("fundamental", ticker, score, fund.available ? 70 : 25, signal,
      fund.strengths.slice(0, 3),
      fund.weaknesses.slice(0, 3),
      {}
    );
  } catch {
    return makeOutput("fundamental", ticker, 50, 10, "neutral", ["Data unavailable"], [], {});
  }
}

export async function runValuationAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const val = s.factors.valuation;
    const score = val.score;
    const signal = score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
    return makeOutput("valuation", ticker, score, val.available ? 70 : 25, signal,
      val.strengths.slice(0, 3),
      val.weaknesses.slice(0, 3),
      {}
    );
  } catch {
    return makeOutput("valuation", ticker, 50, 10, "neutral", ["Data unavailable"], [], {});
  }
}

export async function runRiskAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const risk = s.factors.risk;
    const score = risk.score;
    const signal = score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
    return makeOutput("risk", ticker, score, risk.available ? 65 : 20, signal,
      risk.strengths.slice(0, 3),
      risk.weaknesses.slice(0, 3),
      {}
    );
  } catch {
    return makeOutput("risk", ticker, 50, 10, "neutral", ["Data unavailable"], [], {});
  }
}

export async function runMacroAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const regime = s.market_context?.regime ?? "unknown";
    const isBullRegime = regime === "STRONG_BULL" || regime === "BULL";
    const isBearRegime = regime === "BEAR" || regime === "STRONG_BEAR";
    const signal = isBullRegime ? "bullish" : isBearRegime ? "bearish" : "neutral";
    const score = isBullRegime ? 70 : isBearRegime ? 30 : 50;
    return makeOutput("macro", ticker, score, 60, signal,
      [`Market regime: ${regime}`],
      isBearRegime ? ["Bear market conditions"] : [],
      { regime }
    );
  } catch {
    return makeOutput("macro", ticker, 50, 10, "neutral", ["Regime data unavailable"], [], {});
  }
}

export async function runPortfolioAgent(ticker: string, _scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const { holdings } = await buildHoldingInsights();
    const holding = holdings.find(h => h.ticker === ticker);
    if (!holding) return makeOutput("portfolio", ticker, 50, 30, "neutral", ["Not in portfolio"], [], {});

    const signal = holding.recommendation === "Buy" ? "bullish" : holding.recommendation === "Sell" ? "bearish" : "neutral";
    return makeOutput("portfolio", ticker, holding.recommendation_score, 65, signal,
      [`Portfolio weight: ${holding.weight_pct.toFixed(1)}%`, `Recommendation: ${holding.recommendation}`],
      holding.recommendation === "Sell" ? ["Sell-rated holding"] : [],
      { weight: holding.weight_pct, pnl_pct: holding.pnl_pct }
    );
  } catch {
    return makeOutput("portfolio", ticker, 50, 10, "neutral", ["Portfolio data unavailable"], [], {});
  }
}

export async function runDividendAgent(ticker: string, _scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const div = await analyzeDividend(ticker);
    const score = div.dividend_yield > 3 ? 70 : div.dividend_yield > 1.5 ? 55 : 40;
    const signal = div.growth_rating === "excellent" || div.growth_rating === "good" ? "bullish" : div.growth_rating === "no_dividend" ? "bearish" : "neutral";
    return makeOutput("dividend", ticker, score, 60, signal,
      div.strengths.slice(0, 3),
      div.risk_factors.slice(0, 3),
      { yield: div.dividend_yield, payout: div.payout_ratio }
    );
  } catch {
    return makeOutput("dividend", ticker, 50, 10, "neutral", ["Dividend data unavailable"], [], {});
  }
}

export async function runResearchAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const medium = s.horizons.medium;
    const signal = medium.call === "Buy" ? "bullish" : medium.call === "Sell" ? "bearish" : "neutral";
    return makeOutput("research", ticker, medium.combined_score, 70, signal,
      [`Score: ${medium.combined_score}/100`, `Call: ${medium.call}`, `Confidence: ${medium.confidence}%`],
      medium.call === "Sell" ? ["Sell signal from recommendation engine"] : [],
      { call: medium.call, confidence: medium.confidence }
    );
  } catch {
    return makeOutput("research", ticker, 50, 10, "neutral", ["Research data unavailable"], [], {});
  }
}

export async function runNewsAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  try {
    const s = scoring ?? await computeScoring(ticker);
    const sent = s.factors.sentiment;
    const score = sent.score;
    const signal = score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
    return makeOutput("news", ticker, score, sent.available ? 55 : 15, signal,
      sent.strengths.slice(0, 3),
      sent.weaknesses.slice(0, 3),
      {}
    );
  } catch {
    return makeOutput("news", ticker, 50, 10, "neutral", ["News data unavailable"], [], {});
  }
}

export async function runSentimentAgent(ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  const result = await runNewsAgent(ticker, scoring);
  return { ...result, agent: "sentiment" };
}

type AgentRunner = (ticker: string, scoring?: ScoringResult | null) => Promise<AgentOutput>;

const AGENT_RUNNERS: Record<AgentType, AgentRunner> = {
  technical: runTechnicalAgent,
  fundamental: runFundamentalAgent,
  valuation: runValuationAgent,
  risk: runRiskAgent,
  macro: runMacroAgent,
  portfolio: runPortfolioAgent,
  dividend: runDividendAgent,
  research: runResearchAgent,
  news: runNewsAgent,
  sentiment: runSentimentAgent,
};

const AGENT_ROLES: Record<AgentType, string> = {
  technical: "You are the technical-analysis specialist. Evaluate trend structure, moving averages, momentum, support/resistance and price action only.",
  fundamental: "You are the fundamental-analysis specialist. Evaluate business quality, growth, profitability, balance-sheet strength and earnings quality only.",
  valuation: "You are the valuation specialist. Evaluate whether the current valuation is attractive or stretched relative to the available company metrics and peers.",
  risk: "You are the risk specialist. Look for volatility, drawdown, liquidity, data-quality, downside and event risks. Be conservative.",
  macro: "You are the macro/market-regime specialist. Evaluate Nifty/sector regime and whether the broader market supports or fights the stock thesis.",
  portfolio: "You are the portfolio specialist. Evaluate how this stock fits the user's existing holdings, concentration, P&L and recommendation context.",
  dividend: "You are the dividend specialist. Evaluate yield quality, payout sustainability, dividend growth and income relevance.",
  research: "You are the investment-research specialist. Synthesize the available horizons and recommendation data into an independent thesis, without blindly copying the raw call.",
  news: "You are the news specialist. Evaluate the provided headlines and their direction, recency and possible impact. Do not invent news.",
  sentiment: "You are the market-sentiment specialist. Evaluate the aggregate sentiment and headline evidence, and explain whether sentiment confirms or conflicts with price action.",
};

function llmAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);
}

function agentContext(type: AgentType, ticker: string, scoring: ScoringResult, fallback: AgentOutput): string {
  const factor = type === "technical" ? scoring.factors.technical
    : type === "fundamental" ? scoring.factors.fundamental
    : type === "valuation" ? scoring.factors.valuation
    : type === "risk" ? scoring.factors.risk
    : type === "news" || type === "sentiment" ? scoring.factors.sentiment
    : null;

  const context: Record<string, any> = {
    ticker,
    specialist: type,
    raw_factor: factor ? {
      score: factor.score,
      available: factor.available,
      strengths: factor.strengths.slice(0, 8),
      weaknesses: factor.weaknesses.slice(0, 8),
    } : null,
    market_context: type === "macro" || type === "risk" ? scoring.market_context : undefined,
    technical_details: type === "technical" || type === "risk" ? scoring.technical_details : undefined,
    horizons: type === "research" ? scoring.horizons : undefined,
    sentiment_headlines: type === "news" || type === "sentiment" ? scoring.sentiment_headlines.slice(0, 8) : undefined,
    recommendation: type === "research" ? { call: scoring.horizons.medium.call, confidence: scoring.horizons.medium.confidence, reasoning: scoring.reasoning } : undefined,
    deterministic_reference: {
      score: fallback.score,
      signal: fallback.signal,
      findings: fallback.findings,
      risks: fallback.risks,
    },
  };
  return JSON.stringify(context);
}

function parseJson(content: string): any {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced ?? content.match(/\{[\s\S]*\}/)?.[0];
  if (!candidate) throw new Error("Agent returned no JSON");
  return JSON.parse(candidate);
}

function normaliseLlmOutput(type: AgentType, ticker: string, parsed: any, fallback: AgentOutput, model: string): AgentOutput {
  const signal = parsed.signal === "bullish" || parsed.signal === "bearish" || parsed.signal === "neutral" ? parsed.signal : fallback.signal;
  const score = Number.isFinite(Number(parsed.score)) ? Math.max(0, Math.min(100, Math.round(Number(parsed.score)))) : fallback.score;
  const confidence = Number.isFinite(Number(parsed.confidence)) ? Math.max(0, Math.min(100, Math.round(Number(parsed.confidence)))) : fallback.confidence;
  const findings = Array.isArray(parsed.findings) ? parsed.findings.filter((v: any) => typeof v === "string").slice(0, 5) : fallback.findings;
  const risks = Array.isArray(parsed.risks) ? parsed.risks.filter((v: any) => typeof v === "string").slice(0, 5) : fallback.risks;
  return makeOutput(type, ticker, score, confidence, signal, findings.length ? findings : fallback.findings, risks, { ...fallback.data, llm_summary: typeof parsed.summary === "string" ? parsed.summary : undefined }, "llm", model);
}

async function runLlmAgent(type: AgentType, ticker: string, scoring: ScoringResult, fallback: AgentOutput): Promise<AgentOutput> {
  const response = await generateResponse([
    { role: "system", content: `${AGENT_ROLES[type]} Return strict JSON only with this shape: {"signal":"bullish|bearish|neutral","score":0,"confidence":0,"summary":"one concise sentence","findings":["..."],"risks":["..."]}. Use only the supplied data. If data is missing, lower confidence and say so. Do not give personalized financial advice.` },
    { role: "user", content: `Perform your independent ${type} review for ${ticker}. Data context:\n${agentContext(type, ticker, scoring, fallback)}` },
  ], { temperature: 0.15, max_tokens: 700 });
  return normaliseLlmOutput(type, ticker, parseJson(response.content), fallback, response.content ? "configured-llm" : "unknown");
}

export async function runAgent(type: AgentType, ticker: string, scoring?: ScoringResult | null): Promise<AgentOutput> {
  const runner = AGENT_RUNNERS[type];
  if (!runner) throw new Error(`Unknown agent type: ${type}`);
  const fallback = await runner(ticker, scoring);
  if (!scoring || !llmAvailable()) return fallback;
  try {
    return await runLlmAgent(type, ticker, scoring, fallback);
  } catch (error) {
    return makeOutput(type, ticker, fallback.score, fallback.confidence, fallback.signal, fallback.findings, fallback.risks, { ...fallback.data, llm_error: error instanceof Error ? error.message : "LLM agent failed" }, "deterministic");
  }
}

export const ALL_AGENTS: AgentType[] = ["technical", "fundamental", "valuation", "risk", "macro", "portfolio", "dividend", "research", "news", "sentiment"];
