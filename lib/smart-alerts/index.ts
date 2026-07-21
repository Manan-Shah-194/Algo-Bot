import {
  buildHoldingInsights, analyzeRisk, analyzeAllocation,
  fetchPortfolioSnapshot, generateAlerts as generatePortfolioAlerts,
} from "../portfolio-ai";
import { getRecommendation } from "../recommend";
import { getRecHistory } from "../rec-history";
import { getProvider } from "../data-providers";
import { cached } from "../cache";
import type { SmartAlert, SmartAlertResponse, SmartAlertSummary, SmartAlertPriority } from "./types";

export type { SmartAlert, SmartAlertResponse, SmartAlertCategory, SmartAlertPriority } from "./types";

const ALERT_TTL = 15 * 60 * 1000;
let alertIdCounter = 0;

function makeId(): string {
  return `sa_${Date.now()}_${++alertIdCounter}`;
}

export async function generateSmartAlerts(): Promise<SmartAlertResponse> {
  return cached("smart_alerts", ALERT_TTL, async () => {
    const [snapshot, { holdings }] = await Promise.all([
      fetchPortfolioSnapshot(),
      buildHoldingInsights(),
    ]);

    const alerts: SmartAlert[] = [];
    const provider = getProvider();

    await Promise.all([
      detectRecommendationChanges(holdings, alerts),
      detectConfidenceShifts(holdings, alerts),
      detectFundamentalDeterioration(holdings, provider, alerts),
      detectValuationOpportunities(holdings, provider, alerts),
      detectRiskAlerts(snapshot, holdings, alerts),
      detectDiversificationWarnings(snapshot, holdings, alerts),
    ]);

    alerts.sort((a, b) => {
      const pOrder: Record<SmartAlertPriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
      return pOrder[a.priority] - pOrder[b.priority];
    });

    const summary = buildSummary(alerts);

    return {
      alerts,
      summary,
      generated_at: new Date().toISOString(),
    };
  });
}

async function detectRecommendationChanges(holdings: any[], alerts: SmartAlert[]) {
  await Promise.all(holdings.map(async (h) => {
    try {
      const history = await getRecHistory(h.ticker, "medium", 5);
      if (history.length < 2) return;
      const current = history[0]!;
      const prev = history[1]!;

      if (current.call !== prev.call) {
        const upgraded = isUpgrade(prev.call, current.call);
        alerts.push({
          id: makeId(),
          category: "recommendation_change",
          priority: "high",
          title: `${h.ticker} ${upgraded ? "Upgraded" : "Downgraded"}: ${prev.call} → ${current.call}`,
          message: `Recommendation changed from ${prev.call} to ${current.call}. Score: ${current.combined_score}/100.`,
          reason: `Recommendation shift detected based on updated scoring factors`,
          affected_tickers: [h.ticker],
          suggested_action: upgraded
            ? `Review ${h.ticker} for potential entry or position increase`
            : `Review ${h.ticker} — consider reducing exposure`,
          confidence: current.confidence ?? 60,
          data: { prev_call: prev.call, new_call: current.call, score: current.combined_score },
          created_at: new Date().toISOString(),
          read: false,
        });
      }

      const scoreDiff = current.combined_score - prev.combined_score;
      if (Math.abs(scoreDiff) >= 10 && current.call === prev.call) {
        alerts.push({
          id: makeId(),
          category: "confidence_shift",
          priority: Math.abs(scoreDiff) >= 20 ? "high" : "medium",
          title: `${h.ticker} Score ${scoreDiff > 0 ? "Improved" : "Declined"} by ${Math.abs(scoreDiff)}`,
          message: `Score moved from ${prev.combined_score} to ${current.combined_score} (${current.call}).`,
          reason: "Significant score change without recommendation flip",
          affected_tickers: [h.ticker],
          suggested_action: scoreDiff > 0
            ? "Conviction strengthening — hold or consider adding"
            : "Conviction weakening — monitor closely",
          confidence: 65,
          data: { prev_score: prev.combined_score, new_score: current.combined_score, diff: scoreDiff },
          created_at: new Date().toISOString(),
          read: false,
        });
      }
    } catch { /* skip */ }
  }));
}

async function detectConfidenceShifts(holdings: any[], alerts: SmartAlert[]) {
  await Promise.all(holdings.map(async (h) => {
    try {
      const rec = await getRecommendation(h.ticker);
      if (rec.confidence != null && rec.confidence < 40) {
        alerts.push({
          id: makeId(),
          category: "confidence_shift",
          priority: "medium",
          title: `${h.ticker} Low Confidence: ${rec.confidence}%`,
          message: `Recommendation confidence is low at ${rec.confidence}%. Call: ${rec.call}.`,
          reason: "Low confidence may indicate insufficient or conflicting data",
          affected_tickers: [h.ticker],
          suggested_action: "Treat recommendation with caution — seek additional research",
          confidence: rec.confidence,
          data: { call: rec.call, confidence: rec.confidence },
          created_at: new Date().toISOString(),
          read: false,
        });
      }
    } catch { /* skip */ }
  }));
}

async function detectFundamentalDeterioration(holdings: any[], provider: any, alerts: SmartAlert[]) {
  await Promise.all(holdings.map(async (h) => {
    try {
      const fund = await provider.getFundamentals(h.ticker);
      if (!fund) return;

      const issues: string[] = [];
      if (fund.debt_to_equity != null && fund.debt_to_equity > 2) issues.push(`High debt/equity: ${fund.debt_to_equity.toFixed(1)}`);
      if (fund.roe != null && fund.roe < 0.05) issues.push(`Low ROE: ${(fund.roe * 100).toFixed(1)}%`);
      if (fund.revenue_growth != null && fund.revenue_growth < -0.1) issues.push(`Revenue declining: ${(fund.revenue_growth * 100).toFixed(1)}%`);
      if (fund.profit_margin != null && fund.profit_margin < 0) issues.push(`Negative profit margin: ${(fund.profit_margin * 100).toFixed(1)}%`);

      if (issues.length >= 2) {
        alerts.push({
          id: makeId(),
          category: "fundamental_deterioration",
          priority: issues.length >= 3 ? "high" : "medium",
          title: `${h.ticker} Fundamental Concerns (${issues.length} issues)`,
          message: issues.join(". ") + ".",
          reason: "Multiple fundamental metrics showing weakness",
          affected_tickers: [h.ticker],
          suggested_action: "Review position thesis — fundamentals may no longer support it",
          confidence: 70,
          data: { issues },
          created_at: new Date().toISOString(),
          read: false,
        });
      }
    } catch { /* skip */ }
  }));
}

async function detectValuationOpportunities(holdings: any[], provider: any, alerts: SmartAlert[]) {
  await Promise.all(holdings.map(async (h) => {
    try {
      const [fund, quote] = await Promise.all([
        provider.getFundamentals(h.ticker),
        provider.getQuote(h.ticker),
      ]);
      if (!fund || !quote) return;

      if (fund.pe_trailing != null && fund.pe_trailing > 0 && fund.pe_trailing < 12 && h.recommendation_score >= 55) {
        alerts.push({
          id: makeId(),
          category: "valuation_opportunity",
          priority: "medium",
          title: `${h.ticker} Looks Undervalued (PE: ${fund.pe_trailing.toFixed(1)})`,
          message: `Low PE of ${fund.pe_trailing.toFixed(1)} combined with a recommendation score of ${h.recommendation_score}.`,
          reason: "Attractive valuation with positive recommendation",
          affected_tickers: [h.ticker],
          suggested_action: "Consider increasing position if thesis remains intact",
          confidence: 60,
          data: { pe: fund.pe_trailing, score: h.recommendation_score },
          created_at: new Date().toISOString(),
          read: false,
        });
      }

      if (quote.week52_low && quote.ltp) {
        const fromLow = ((quote.ltp - quote.week52_low) / quote.week52_low) * 100;
        if (fromLow < 10 && h.recommendation_score >= 50) {
          alerts.push({
            id: makeId(),
            category: "unusual_opportunity",
            priority: "high",
            title: `${h.ticker} Near 52-Week Low`,
            message: `Trading ${fromLow.toFixed(1)}% above 52-week low with score ${h.recommendation_score}.`,
            reason: "Price near yearly low with positive scoring",
            affected_tickers: [h.ticker],
            suggested_action: "Potential buying opportunity — verify support levels",
            confidence: 55,
            data: { from_low_pct: fromLow, ltp: quote.ltp, week52_low: quote.week52_low },
            created_at: new Date().toISOString(),
            read: false,
          });
        }
      }
    } catch { /* skip */ }
  }));
}

async function detectRiskAlerts(snapshot: any, holdings: any[], alerts: SmartAlert[]) {
  if (!snapshot) return;
  const risk = analyzeRisk(snapshot, holdings);

  if (risk.risk_rating === "VERY_HIGH" || risk.risk_rating === "HIGH") {
    alerts.push({
      id: makeId(),
      category: "risk_increase",
      priority: risk.risk_rating === "VERY_HIGH" ? "critical" : "high",
      title: `Portfolio Risk: ${risk.risk_rating.replace("_", " ")}`,
      message: `Risk score: ${risk.risk_score}. ${risk.explanation}`,
      reason: "Portfolio risk metrics exceed comfortable thresholds",
      affected_tickers: risk.high_risk_holdings?.map((h: any) => h.ticker) ?? [],
      suggested_action: "Consider rebalancing or hedging to reduce risk exposure",
      confidence: 80,
      data: { risk_score: risk.risk_score, rating: risk.risk_rating },
      created_at: new Date().toISOString(),
      read: false,
    });
  }

  if (risk.top3_concentration_pct > 60) {
    alerts.push({
      id: makeId(),
      category: "risk_increase",
      priority: "high",
      title: `Top 3 Holdings = ${risk.top3_concentration_pct.toFixed(0)}% of Portfolio`,
      message: "High concentration risk — top 3 positions dominate the portfolio.",
      reason: "Concentration exceeds safe diversification thresholds",
      affected_tickers: [],
      suggested_action: "Spread allocation more evenly to reduce single-stock risk",
      confidence: 85,
      data: { top3_pct: risk.top3_concentration_pct },
      created_at: new Date().toISOString(),
      read: false,
    });
  }
}

async function detectDiversificationWarnings(snapshot: any, holdings: any[], alerts: SmartAlert[]) {
  if (!snapshot) return;
  const allocation = analyzeAllocation(snapshot);

  if (allocation.diversification_rating === "POOR") {
    alerts.push({
      id: makeId(),
      category: "diversification_warning",
      priority: "high",
      title: "Poor Portfolio Diversification",
      message: `Diversification score: ${allocation.diversification_score}. ${allocation.explanation}`,
      reason: "Portfolio lacks adequate sector and position diversification",
      affected_tickers: [],
      suggested_action: "Add positions in underrepresented sectors",
      confidence: 80,
      data: { score: allocation.diversification_score, sectors: allocation.sector_count },
      created_at: new Date().toISOString(),
      read: false,
    });
  }

  for (const w of allocation.concentration_warnings) {
    if (w.severity === "high" || w.severity === "medium") {
      alerts.push({
        id: makeId(),
        category: "diversification_warning",
        priority: w.severity === "high" ? "high" : "medium",
        title: w.message,
        message: `${w.name}: ${w.pct.toFixed(1)}% (threshold: ${w.threshold}%)`,
        reason: "Position or sector exceeds concentration limits",
        affected_tickers: w.type === "position" ? [w.name] : [],
        suggested_action: `Reduce ${w.type} allocation to below ${w.threshold}%`,
        confidence: 90,
        data: { type: w.type, pct: w.pct, threshold: w.threshold },
        created_at: new Date().toISOString(),
        read: false,
      });
    }
  }
}

function isUpgrade(prev: string, current: string): boolean {
  const order: Record<string, number> = { Sell: 0, Hold: 1, Buy: 2 };
  return (order[current] ?? 0) > (order[prev] ?? 0);
}

function buildSummary(alerts: SmartAlert[]): SmartAlertSummary {
  const byPriority: Record<SmartAlertPriority, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  const byCategory: Record<string, number> = {};

  for (const a of alerts) {
    byPriority[a.priority]++;
    byCategory[a.category] = (byCategory[a.category] ?? 0) + 1;
  }

  return {
    total: alerts.length,
    by_priority: byPriority,
    by_category: byCategory,
    critical_count: byPriority.critical,
    unread_count: alerts.filter(a => !a.read).length,
  };
}
