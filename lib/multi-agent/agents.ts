import { computeScoring } from "../scoring";
import { getRecommendation } from "../recommend";
import { analyzeDividend } from "../dividend-intelligence";
import { buildHoldingInsights } from "../portfolio-ai/insights";
import type { AgentOutput, AgentType } from "./types";

function makeOutput(agent: AgentType, ticker: string, score: number, confidence: number, signal: "bullish" | "bearish" | "neutral", findings: string[], risks: string[], data: Record<string, any> = {}): AgentOutput {
  return { agent, ticker, confidence, signal, score, findings, risks, data, timestamp: new Date().toISOString() };
}

export async function runTechnicalAgent(ticker: string): Promise<AgentOutput> {
  try {
    const scoring = await computeScoring(ticker);
    const tech = scoring.factors.technical;
    const score = tech.score;
    const signal = score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
    return makeOutput("technical", ticker, score, tech.available ? 75 : 30, signal,
      tech.strengths.slice(0, 3),
      tech.weaknesses.slice(0, 3),
      { trend: scoring.technical_details, regime: scoring.market_context?.regime }
    );
  } catch {
    return makeOutput("technical", ticker, 50, 10, "neutral", ["Data unavailable"], [], {});
  }
}

export async function runFundamentalAgent(ticker: string): Promise<AgentOutput> {
  try {
    const scoring = await computeScoring(ticker);
    const fund = scoring.factors.fundamental;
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

export async function runValuationAgent(ticker: string): Promise<AgentOutput> {
  try {
    const scoring = await computeScoring(ticker);
    const val = scoring.factors.valuation;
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

export async function runRiskAgent(ticker: string): Promise<AgentOutput> {
  try {
    const scoring = await computeScoring(ticker);
    const risk = scoring.factors.risk;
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

export async function runMacroAgent(ticker: string): Promise<AgentOutput> {
  try {
    const scoring = await computeScoring(ticker);
    const regime = scoring.market_context?.regime ?? "unknown";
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

export async function runPortfolioAgent(ticker: string): Promise<AgentOutput> {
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

export async function runDividendAgent(ticker: string): Promise<AgentOutput> {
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

export async function runResearchAgent(ticker: string): Promise<AgentOutput> {
  try {
    const rec = await getRecommendation(ticker);
    const signal = rec.call === "Buy" ? "bullish" : rec.call === "Sell" ? "bearish" : "neutral";
    return makeOutput("research", ticker, rec.combined_score, 70, signal,
      [`Score: ${rec.combined_score}/100`, `Call: ${rec.call}`, `Confidence: ${rec.confidence}%`],
      rec.call === "Sell" ? ["Sell signal from recommendation engine"] : [],
      { call: rec.call, confidence: rec.confidence }
    );
  } catch {
    return makeOutput("research", ticker, 50, 10, "neutral", ["Research data unavailable"], [], {});
  }
}

export async function runNewsAgent(ticker: string): Promise<AgentOutput> {
  try {
    const scoring = await computeScoring(ticker);
    const sent = scoring.factors.sentiment;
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

export async function runSentimentAgent(ticker: string): Promise<AgentOutput> {
  const result = await runNewsAgent(ticker);
  return { ...result, agent: "sentiment" };
}

const AGENT_RUNNERS: Record<AgentType, (ticker: string) => Promise<AgentOutput>> = {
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

export async function runAgent(type: AgentType, ticker: string): Promise<AgentOutput> {
  const runner = AGENT_RUNNERS[type];
  if (!runner) throw new Error(`Unknown agent type: ${type}`);
  return runner(ticker);
}

export const ALL_AGENTS: AgentType[] = ["technical", "fundamental", "valuation", "risk", "macro", "portfolio", "dividend", "research", "news", "sentiment"];
