// Chatbot Tool Layer — reusable backend functions that power the AI chatbot.
//
// The chatbot NEVER generates recommendations independently. Every investment
// decision comes from the project's own engines. These tools are the only
// interface between the chatbot and the application logic.
//
// Each tool returns structured JSON via ToolResult<T>. All calculations are
// delegated to existing modules — no duplication.

import { computeScoring, type ScoringResult, type Horizon } from "../scoring";
import { analyzePortfolio, generateProactiveInsights } from "../portfolio-ai";
import { generateResearchWorkspace } from "../research";
import { assessOpportunity, checkEligibility, DEFAULT_ELIGIBILITY } from "../opportunities";
import { generateTradePlan } from "../trade-plan";
import { detectMarketRegime } from "../regime";
import { assessExitReview } from "../exit-review";
import { getRecHistory, explainChange } from "../rec-history";
import { getAllPositions, xirr, getTransactions } from "../transactions";
import { getProvider } from "../data-providers";
import { getUniverse, type UniverseSource } from "../universe";
import { all } from "../db";
import { ensureTables } from "../schema";
import type {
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

// ── analyzeStock ────────────────────────────────────────────────────────────

export async function analyzeStock(
  symbol: string,
  horizon: Horizon = "medium"
): Promise<ToolResult<StockAnalysis>> {
  try {
    const r = await computeScoring(symbol);
    const h = r.horizons[horizon];
    const fd = r.fundamental_details;
    const er = r.entry_readiness;
    const tp = generateTradePlan(r);

    const analysis: StockAnalysis = {
      ticker: r.ticker,
      recommendation: h.call,
      recommendation_score: h.combined_score,
      confidence: h.confidence,
      horizon,
      factors: {
        technical: { score: r.factors.technical.score, available: r.factors.technical.available },
        fundamental: { score: r.factors.fundamental.score, available: r.factors.fundamental.available },
        valuation: { score: r.factors.valuation.score, available: r.factors.valuation.available },
        sentiment: { score: r.factors.sentiment.score, available: r.factors.sentiment.available },
        risk: { score: r.factors.risk.score, available: r.factors.risk.available },
      },
      horizons: {
        short: { call: r.horizons.short.call, score: r.horizons.short.combined_score, confidence: r.horizons.short.confidence },
        medium: { call: r.horizons.medium.call, score: r.horizons.medium.combined_score, confidence: r.horizons.medium.confidence },
        long: { call: r.horizons.long.call, score: r.horizons.long.combined_score, confidence: r.horizons.long.confidence },
      },
      technical_summary: {
        trend_score: r.technical_details.trend_score,
        momentum_score: r.technical_details.momentum_score,
        trend_strength_score: r.technical_details.trend_strength_score,
        volume_score: r.technical_details.volume_score,
        volatility_score: r.technical_details.volatility_score,
      },
      relative_strength: {
        score: r.relative_strength.score,
        classification: r.relative_strength.classification,
      },
      market_regime: {
        regime: r.market_context.regime,
        confidence: r.market_context.regime_confidence,
      },
      fundamental_intelligence: fd ? {
        overall: fd.overall.score,
        business_quality: { score: fd.business_quality.score, available: fd.business_quality.available },
        earnings_quality: { score: fd.earnings_quality.score, available: fd.earnings_quality.available },
        profitability: { score: fd.profitability.score, available: fd.profitability.available },
        balance_sheet: { score: fd.balance_sheet.score, available: fd.balance_sheet.available },
        consistency: { score: fd.consistency.score, available: fd.consistency.available },
        business_growth: { score: fd.business_growth.score, available: fd.business_growth.available },
      } : undefined,
      entry_readiness: er ? {
        entry_score: er.entry_score,
        entry_bias: er.entry_bias,
        confidence: er.confidence,
        explanation: er.explanation,
      } : undefined,
      trade_plan: tp ? {
        entry_zone: tp.entry_zone,
        stop_loss: tp.stop_loss,
        targets: tp.targets,
        risk_reward_ratio: tp.risk_reward_ratio,
        holding_horizon: tp.holding_horizon,
        confidence: tp.confidence,
        explanation: tp.explanation,
      } : undefined,
      news_sentiment: r.sentiment_headlines.length > 0 ? {
        summary: r.details.sentiment_label,
        news_count: r.details.news_count,
        positive: r.details.positive,
        negative: r.details.negative,
        neutral: r.details.neutral,
        headlines: r.sentiment_headlines,
      } : undefined,
      data_quality: r.data_quality,
      reasoning: r.reasoning,
    };

    return { success: true, data: analysis };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── compareStocks ───────────────────────────────────────────────────────────

export async function compareStocks(
  symbols: string[]
): Promise<ToolResult<StockComparison>> {
  try {
    const results: ScoringResult[] = [];
    const failed: string[] = [];

    for (const sym of symbols.slice(0, 10)) {
      try {
        results.push(await computeScoring(sym));
      } catch {
        failed.push(sym);
      }
    }

    if (results.length === 0) {
      return { success: false, error: "Could not analyze any of the provided symbols" };
    }

    const entries: StockComparisonEntry[] = results.map(r => {
      const opp = assessOpportunity(r);
      return {
        ticker: r.ticker,
        recommendation: r.horizons.medium.call,
        recommendation_score: r.horizons.medium.combined_score,
        opportunity_score: opp.opportunity_score,
        entry_score: r.entry_readiness?.entry_score ?? null,
        risk_reward: opp.trade_plan?.risk_reward_ratio ?? null,
        relative_strength: r.relative_strength.score,
        rs_classification: r.relative_strength.classification,
        data_quality: r.data_quality,
        categories: opp.categories.map(c => c.type),
      };
    });

    entries.sort((a, b) => b.opportunity_score - a.opportunity_score);

    const best = entries[0]!;
    const summary = entries.length === 1
      ? `${best.ticker}: ${best.recommendation} (score ${best.recommendation_score}).`
      : `${best.ticker} ranks highest (opportunity score ${best.opportunity_score}). ` +
        `${entries.map(e => `${e.ticker}: ${e.recommendation} (${e.recommendation_score})`).join(", ")}.` +
        (failed.length > 0 ? ` Failed: ${failed.join(", ")}.` : "");

    return { success: true, data: { stocks: entries, summary } };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── explainRecommendation ───────────────────────────────────────────────────

export async function explainRecommendation(
  symbol: string
): Promise<ToolResult<RecommendationExplanation>> {
  try {
    const r = await computeScoring(symbol);
    const medium = r.horizons.medium;

    const factorBreakdown = (Object.keys(r.factors) as (keyof typeof r.factors)[]).map(key => ({
      name: key,
      score: r.factors[key].score,
      available: r.factors[key].available,
      strengths: r.factors[key].strengths,
      weaknesses: r.factors[key].weaknesses,
    }));

    const horizonBreakdown = (["short", "medium", "long"] as Horizon[]).map(h => ({
      horizon: h,
      call: r.horizons[h].call,
      score: r.horizons[h].combined_score,
      confidence: r.horizons[h].confidence,
    }));

    const allStrengths: string[] = [];
    const allWeaknesses: string[] = [];
    for (const f of factorBreakdown) {
      if (f.available) {
        allStrengths.push(...f.strengths);
        allWeaknesses.push(...f.weaknesses);
      }
    }

    return {
      success: true,
      data: {
        ticker: r.ticker,
        call: medium.call,
        score: medium.combined_score,
        confidence: medium.confidence,
        reasoning: r.reasoning,
        strengths: allStrengths.slice(0, 8),
        weaknesses: allWeaknesses.slice(0, 8),
        factor_breakdown: factorBreakdown,
        horizon_breakdown: horizonBreakdown,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getOpportunityScan ──────────────────────────────────────────────────────

export async function getOpportunityScan(filters?: {
  universe?: UniverseSource;
  minScore?: number;
  classification?: string;
  limit?: number;
}): Promise<ToolResult<OpportunityScanResult>> {
  try {
    const universe = filters?.universe ?? "all";
    const minScore = filters?.minScore ?? 0;
    const classFilter = filters?.classification;
    const limit = Math.min(filters?.limit ?? 20, 50);

    const [tickers, regime] = await Promise.all([
      getUniverse(universe),
      detectMarketRegime().catch(() => ({
        regime: "SIDEWAYS" as const,
        confidence: 20,
        trend_direction: "flat" as const,
        trend_strength: "weak" as const,
        volatility_state: "normal" as const,
        evidence: ["Regime detection unavailable"],
      })),
    ]);

    const opportunities: OpportunityScanEntry[] = [];
    let scanned = 0;

    for (const ticker of tickers) {
      try {
        const scoring = await computeScoring(ticker);
        const eligibility = checkEligibility(scoring, DEFAULT_ELIGIBILITY);
        if (!eligibility.eligible) continue;

        const opp = assessOpportunity(scoring);
        scanned++;

        if (opp.opportunity_score < minScore) continue;
        if (classFilter && opp.classification !== classFilter.toUpperCase()) continue;

        opportunities.push({
          ticker: opp.ticker,
          opportunity_score: opp.opportunity_score,
          classification: opp.classification,
          recommendation: opp.recommendation,
          entry_bias: opp.entry_readiness?.entry_bias ?? null,
          risk_reward: opp.trade_plan?.risk_reward_ratio ?? null,
          categories: opp.categories.map(c => c.type),
          strengths: opp.strengths.slice(0, 3),
          concerns: opp.concerns.slice(0, 3),
        });
      } catch {
        // skip failed tickers
      }
    }

    opportunities.sort((a, b) => b.opportunity_score - a.opportunity_score);

    return {
      success: true,
      data: {
        opportunities: opportunities.slice(0, limit),
        meta: {
          scanned,
          eligible: opportunities.length,
          market_regime: regime.regime,
          generated_at: new Date().toISOString(),
        },
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getTradePlan ────────────────────────────────────────────────────────────

export async function getTradePlan(
  symbol: string
): Promise<ToolResult<TradePlanResult>> {
  try {
    const r = await computeScoring(symbol);
    const tp = generateTradePlan(r);
    const er = r.entry_readiness;

    return {
      success: true,
      data: {
        ticker: r.ticker,
        recommendation: r.horizons.medium.call,
        recommendation_score: r.horizons.medium.combined_score,
        entry_readiness: er ? {
          entry_score: er.entry_score,
          entry_bias: er.entry_bias,
          confidence: er.confidence,
        } : null,
        trade_plan: tp ? {
          entry_zone: tp.entry_zone,
          stop_loss: tp.stop_loss,
          targets: tp.targets,
          risk_per_share: tp.risk_per_share,
          reward_per_share: tp.reward_per_share,
          risk_reward_ratio: tp.risk_reward_ratio,
          holding_horizon: tp.holding_horizon,
          confidence: tp.confidence,
          strengths: tp.strengths,
          concerns: tp.concerns,
          explanation: tp.explanation,
        } : null,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getExitReview ───────────────────────────────────────────────────────────

export async function getExitReview(
  symbol: string
): Promise<ToolResult<ExitReviewResult>> {
  try {
    const r = await computeScoring(symbol);
    const review = await assessExitReview(symbol, r);

    return {
      success: true,
      data: {
        ticker: review.ticker,
        classification: review.classification,
        trend: review.trend,
        medium_score: review.medium_score,
        long_score: review.long_score,
        rs_classification: review.rs_classification,
        reasons: review.reasons,
        risks: review.risks,
        what_changed: review.what_changed,
        what_would_improve: review.what_would_improve,
        thesis_invalidated: review.thesis_invalidated,
        data_quality: review.data_quality,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getRecommendationHistory ────────────────────────────────────────────────

export async function getRecommendationHistory(
  symbol: string,
  limit = 20
): Promise<ToolResult<RecHistoryResult>> {
  try {
    const entries = await getRecHistory(symbol, "medium", limit);

    const result = entries.map((entry, i) => {
      const changes: string[] = [];
      if (i < entries.length - 1) {
        const prev = entries[i + 1]!;
        changes.push(...explainChange(prev, entry));
      }
      return {
        call: entry.call,
        combined_score: entry.combined_score,
        confidence: entry.confidence ?? 0,
        technical_score: entry.technical_score ?? 0,
        fundamental_score: entry.fundamental_score ?? 0,
        recorded_at: entry.created_at,
        changes,
      };
    });

    return {
      success: true,
      data: {
        ticker: symbol.toUpperCase(),
        entries: result,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getPortfolioSummary ─────────────────────────────────────────────────────

export async function getPortfolioSummary(userId?: string): Promise<ToolResult<PortfolioSummaryResult>> {
  try {
    await ensureTables();
    const positions = await getAllPositions(userId);
    const allTxs = await getTransactions(undefined, 5000, userId);
    const provider = getProvider();

    const activeTickers = positions.filter(p => p.quantity > 0).map(p => p.ticker);
    const quotes: Record<string, number> = {};

    await Promise.allSettled(
      activeTickers.map(async t => {
        try {
          const q = await provider.getQuote(t);
          quotes[t] = q.ltp;
        } catch {}
      })
    );

    let totalInvested = 0;
    let totalCurrent = 0;
    let realizedPnl = 0;
    let dividendIncome = 0;

    const positionList = positions
      .filter(p => p.quantity > 0)
      .map(p => {
        totalInvested += p.invested;
        realizedPnl += p.realized_pnl;
        dividendIncome += p.dividend_income;
        const ltp = quotes[p.ticker] ?? null;
        const currentValue = ltp != null ? ltp * p.quantity : null;
        if (currentValue != null) totalCurrent += currentValue;
        const pnl = currentValue != null ? currentValue - p.invested : null;
        const pnlPct = pnl != null && p.invested > 0 ? (pnl / p.invested) * 100 : null;
        return {
          ticker: p.ticker,
          quantity: p.quantity,
          avg_cost: p.avg_cost,
          invested: p.invested,
          current_value: currentValue,
          pnl,
          pnl_pct: pnlPct != null ? Math.round(pnlPct * 100) / 100 : null,
        };
      });

    const unrealizedPnl = totalCurrent - totalInvested;
    const totalReturn = unrealizedPnl + realizedPnl + dividendIncome;
    const totalReturnPct = totalInvested > 0 ? (totalReturn / totalInvested) * 100 : 0;

    // XIRR
    let xirrVal: number | null = null;
    if (allTxs.length >= 1 && totalCurrent > 0) {
      const cashflows: { date: Date; amount: number }[] = [];
      for (const tx of allTxs) {
        if (tx.type === "BUY") cashflows.push({ date: new Date(tx.date), amount: -(tx.price * tx.quantity + tx.fees) });
        else if (tx.type === "SELL") cashflows.push({ date: new Date(tx.date), amount: tx.price * tx.quantity - tx.fees });
        else if (tx.type === "DIVIDEND") cashflows.push({ date: new Date(tx.date), amount: tx.price * tx.quantity });
      }
      cashflows.push({ date: new Date(), amount: totalCurrent });
      cashflows.sort((a, b) => a.date.getTime() - b.date.getTime());
      xirrVal = xirr(cashflows);
    }

    return {
      success: true,
      data: {
        total_invested: totalInvested,
        total_current: totalCurrent,
        unrealized_pnl: unrealizedPnl,
        unrealized_pnl_pct: totalInvested > 0 ? Math.round((unrealizedPnl / totalInvested) * 10000) / 100 : 0,
        realized_pnl: realizedPnl,
        dividend_income: dividendIncome,
        total_return: totalReturn,
        total_return_pct: Math.round(totalReturnPct * 100) / 100,
        xirr: xirrVal,
        positions_count: positionList.length,
        positions: positionList,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getPortfolioRisk ────────────────────────────────────────────────────────

export async function getPortfolioRisk(userId?: string): Promise<ToolResult<PortfolioRiskResult>> {
  try {
    await ensureTables();
    const positions = await getAllPositions(userId);
    const snapshots = await all<{ date: string; invested: number; current: number; pnl: number; nifty: number | null }>(
      userId
        ? "SELECT date, invested, current, pnl, nifty FROM portfolio_snapshots WHERE user_id = ? ORDER BY date ASC"
        : "SELECT date, invested, current, pnl, nifty FROM portfolio_snapshots ORDER BY date ASC",
      userId ? [userId] : []
    );
    const provider = getProvider();

    const activeTickers = positions.filter(p => p.quantity > 0).map(p => p.ticker);
    const quotes: Record<string, number> = {};
    await Promise.allSettled(
      activeTickers.map(async t => {
        try { quotes[t] = (await provider.getQuote(t)).ltp; } catch {}
      })
    );

    let totalInvested = 0;
    let totalCurrent = 0;
    const positionValues: { ticker: string; value: number }[] = [];

    for (const p of positions.filter(pp => pp.quantity > 0)) {
      totalInvested += p.invested;
      const ltp = quotes[p.ticker] ?? p.avg_cost;
      const value = ltp * p.quantity;
      totalCurrent += value;
      positionValues.push({ ticker: p.ticker, value });
    }

    // Max drawdown
    let maxDrawdown = 0;
    if (snapshots.length >= 2) {
      let peak = snapshots[0].current;
      for (const s of snapshots) {
        if (s.current > peak) peak = s.current;
        const dd = peak > 0 ? (peak - s.current) / peak : 0;
        if (dd > maxDrawdown) maxDrawdown = dd;
      }
    }

    // Volatility & Sharpe
    let volatility: number | null = null;
    let sharpe: number | null = null;
    if (snapshots.length >= 10) {
      const returns: number[] = [];
      for (let i = 1; i < snapshots.length; i++) {
        const prev = snapshots[i - 1].current;
        if (prev > 0) returns.push(snapshots[i].current / prev - 1);
      }
      if (returns.length >= 5) {
        const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
        const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / returns.length;
        const dailyVol = Math.sqrt(variance);
        volatility = dailyVol * Math.sqrt(252);
        const riskFreeDaily = 0.065 / 252;
        sharpe = dailyVol > 0 ? ((mean - riskFreeDaily) / dailyVol) * Math.sqrt(252) : null;
      }
    }

    // Beta
    let portfolioBeta: number | null = null;
    if (snapshots.length >= 10) {
      const portReturns: number[] = [];
      const niftyReturns: number[] = [];
      for (let i = 1; i < snapshots.length; i++) {
        const prevP = snapshots[i - 1].current;
        const prevN = snapshots[i - 1].nifty;
        const currN = snapshots[i].nifty;
        if (prevP > 0 && prevN != null && prevN > 0 && currN != null) {
          portReturns.push(snapshots[i].current / prevP - 1);
          niftyReturns.push(currN / prevN - 1);
        }
      }
      if (portReturns.length >= 5) {
        const meanP = portReturns.reduce((s, r) => s + r, 0) / portReturns.length;
        const meanN = niftyReturns.reduce((s, r) => s + r, 0) / niftyReturns.length;
        let cov = 0, varN = 0;
        for (let i = 0; i < portReturns.length; i++) {
          cov += (portReturns[i] - meanP) * (niftyReturns[i] - meanN);
          varN += (niftyReturns[i] - meanN) ** 2;
        }
        portfolioBeta = varN > 0 ? cov / varN : null;
      }
    }

    // NIFTY return
    let niftyReturn: number | null = null;
    if (snapshots.length >= 2) {
      const first = snapshots[0].nifty;
      const last = snapshots[snapshots.length - 1].nifty;
      if (first != null && first > 0 && last != null) {
        niftyReturn = ((last - first) / first) * 100;
      }
    }

    // Concentration
    const totalValue = positionValues.reduce((s, p) => s + p.value, 0);
    const sorted = [...positionValues].sort((a, b) => b.value - a.value);
    const largestPosition = sorted.length > 0 && totalValue > 0
      ? { ticker: sorted[0].ticker, pct: Math.round((sorted[0].value / totalValue) * 10000) / 100 }
      : null;
    const top3Concentration = totalValue > 0
      ? Math.round((sorted.slice(0, 3).reduce((s, p) => s + p.value, 0) / totalValue) * 10000) / 100
      : 0;

    const portfolioReturnPct = totalInvested > 0 ? ((totalCurrent - totalInvested) / totalInvested) * 100 : 0;

    return {
      success: true,
      data: {
        max_drawdown: Math.round(maxDrawdown * 10000) / 100,
        annualized_volatility: volatility != null ? Math.round(volatility * 10000) / 100 : null,
        sharpe_ratio: sharpe != null ? Math.round(sharpe * 100) / 100 : null,
        portfolio_beta: portfolioBeta != null ? Math.round(portfolioBeta * 100) / 100 : null,
        nifty_return_pct: niftyReturn != null ? Math.round(niftyReturn * 100) / 100 : null,
        portfolio_return_pct: Math.round(portfolioReturnPct * 100) / 100,
        largest_position: largestPosition,
        top3_concentration_pct: top3Concentration,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getPortfolioAllocation ──────────────────────────────────────────────────

export async function getPortfolioAllocation(userId?: string): Promise<ToolResult<PortfolioAllocationResult>> {
  try {
    await ensureTables();
    const positions = await getAllPositions(userId);
    const provider = getProvider();

    const activeTickers = positions.filter(p => p.quantity > 0).map(p => p.ticker);
    const quotes: Record<string, number> = {};
    const sectors: Record<string, string> = {};

    await Promise.allSettled(
      activeTickers.map(async t => {
        try { quotes[t] = (await provider.getQuote(t)).ltp; } catch {}
      })
    );
    await Promise.allSettled(
      activeTickers.map(async t => {
        try {
          const f = await provider.getFundamentals(t);
          if (f.sector) sectors[t] = f.sector;
        } catch {}
      })
    );

    const positionValues: { ticker: string; value: number; sector: string }[] = [];
    for (const p of positions.filter(pp => pp.quantity > 0)) {
      const ltp = quotes[p.ticker] ?? p.avg_cost;
      positionValues.push({
        ticker: p.ticker,
        value: ltp * p.quantity,
        sector: sectors[p.ticker] || "Unknown",
      });
    }

    const totalValue = positionValues.reduce((s, p) => s + p.value, 0);

    // Sector allocation
    const sectorMap: Record<string, number> = {};
    for (const pv of positionValues) {
      sectorMap[pv.sector] = (sectorMap[pv.sector] || 0) + pv.value;
    }
    const sectorAllocation = Object.entries(sectorMap)
      .map(([sector, value]) => ({
        sector,
        pct: totalValue > 0 ? Math.round((value / totalValue) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.pct - a.pct);

    // Position allocation
    const positionAllocation = [...positionValues]
      .sort((a, b) => b.value - a.value)
      .map(p => ({
        ticker: p.ticker,
        pct: totalValue > 0 ? Math.round((p.value / totalValue) * 10000) / 100 : 0,
        value: Math.round(p.value),
      }));

    return {
      success: true,
      data: {
        sector_allocation: sectorAllocation,
        position_allocation: positionAllocation,
        total_value: Math.round(totalValue),
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getMarketContext ────────────────────────────────────────────────────────

export async function getMarketContext(): Promise<ToolResult<MarketContextResult>> {
  try {
    const regime = await detectMarketRegime();
    return {
      success: true,
      data: {
        regime: regime.regime,
        confidence: regime.confidence,
        trend_direction: regime.trend_direction,
        trend_strength: regime.trend_strength,
        volatility_state: regime.volatility_state,
        evidence: regime.evidence,
      },
    };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getPortfolioHealth ─────────────────────────────────────────────────────────

export async function getPortfolioHealth(): Promise<ToolResult<any>> {
  try {
    const result = await analyzePortfolio();
    return { success: true, data: result };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getPortfolioInsights ───────────────────────────────────────────────────────

export async function getPortfolioInsights(): Promise<ToolResult<any>> {
  try {
    const result = await generateProactiveInsights();
    return { success: true, data: result };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}

// ── getResearchWorkspace ───────────────────────────────────────────────────────

export async function getResearchWorkspace(
  symbol: string,
  options?: { includePeers?: boolean }
): Promise<ToolResult<any>> {
  try {
    const result = await generateResearchWorkspace(symbol, {
      includePeers: options?.includePeers ?? true,
      includeExitReview: true,
    });
    return { success: true, data: result };
  } catch (e: any) {
    return { success: false, error: String(e?.message || e) };
  }
}
