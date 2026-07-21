import { getRecommendation } from "../recommend";
import { computeScoring } from "../scoring";
import { getProvider } from "../data-providers";
import { fetchPortfolioSnapshot, buildHoldingInsights, analyzeAllocation, analyzeRisk } from "../portfolio-ai";
import { generateSectorRotation } from "../sector-rotation";
import { generateEconomicDashboard } from "../economic";
import { generateEarningsReport } from "../earnings";
import type { GeneratedReport, ReportSection, ReportType } from "./types";

export type { GeneratedReport, ReportSection, ReportType } from "./types";
export { REPORT_TYPES } from "./types";

export async function generateReport(type: ReportType, ticker?: string): Promise<GeneratedReport> {
  switch (type) {
    case "company_analysis": return generateCompanyReport(ticker ?? "RELIANCE");
    case "portfolio_review": return generatePortfolioReport();
    case "sector_review": return generateSectorReport();
    case "investment_thesis": return generateThesisReport(ticker ?? "RELIANCE");
    case "risk_assessment": return generateRiskReport();
    case "opportunity_report": return generateOpportunityReport();
    case "macro_report": return generateMacroReport();
    case "watchlist_review": return generateWatchlistReport();
    default: throw new Error(`Unknown report type: ${type}`);
  }
}

async function generateCompanyReport(ticker: string): Promise<GeneratedReport> {
  const [rec, scoring, fundamentals, earnings, quote] = await Promise.all([
    getRecommendation(ticker).catch(() => null),
    computeScoring(ticker).catch(() => null),
    getProvider().getFundamentals(ticker).catch(() => null),
    generateEarningsReport(ticker).catch(() => null),
    getProvider().getQuote(ticker).catch(() => null),
  ]);

  const sections: ReportSection[] = [];

  sections.push({
    title: "Overview",
    type: "metrics",
    content: "",
    data: {
      metrics: [
        { label: "Price", value: quote ? `₹${quote.ltp.toLocaleString("en-IN")}` : "N/A" },
        { label: "Change", value: quote ? `${quote.change_pct >= 0 ? "+" : ""}${quote.change_pct.toFixed(2)}%` : "N/A" },
        { label: "Recommendation", value: rec?.call ?? "N/A" },
        { label: "Score", value: rec ? `${rec.combined_score}/100` : "N/A" },
        { label: "Confidence", value: rec ? `${rec.confidence}%` : "N/A" },
        { label: "Market Cap", value: fundamentals?.market_cap ? `₹${(fundamentals.market_cap / 1e7).toFixed(0)}Cr` : "N/A" },
      ],
    },
  });

  if (scoring) {
    const f = scoring.factors;
    sections.push({
      title: "Factor Analysis",
      type: "table",
      content: "",
      data: {
        headers: ["Factor", "Score", "Strengths", "Weaknesses"],
        rows: [
          ["Technical", `${f.technical.score}`, f.technical.strengths.slice(0, 2).join("; "), f.technical.weaknesses.slice(0, 2).join("; ")],
          ["Fundamental", `${f.fundamental.score}`, f.fundamental.strengths.slice(0, 2).join("; "), f.fundamental.weaknesses.slice(0, 2).join("; ")],
          ["Valuation", `${f.valuation.score}`, f.valuation.strengths.slice(0, 2).join("; "), f.valuation.weaknesses.slice(0, 2).join("; ")],
          ["Sentiment", `${f.sentiment.score}`, f.sentiment.strengths.slice(0, 2).join("; "), f.sentiment.weaknesses.slice(0, 2).join("; ")],
          ["Risk", `${f.risk.score}`, f.risk.strengths.slice(0, 2).join("; "), f.risk.weaknesses.slice(0, 2).join("; ")],
        ],
      },
    });
  }

  if (fundamentals) {
    sections.push({
      title: "Fundamentals",
      type: "metrics",
      content: "",
      data: {
        metrics: [
          { label: "PE Ratio", value: fundamentals.pe_trailing?.toFixed(1) ?? "N/A" },
          { label: "PB Ratio", value: fundamentals.price_to_book?.toFixed(1) ?? "N/A" },
          { label: "ROE", value: fundamentals.roe != null ? `${(fundamentals.roe * 100).toFixed(1)}%` : "N/A" },
          { label: "Revenue Growth", value: fundamentals.revenue_growth != null ? `${(fundamentals.revenue_growth * 100).toFixed(1)}%` : "N/A" },
          { label: "Debt/Equity", value: fundamentals.debt_to_equity?.toFixed(2) ?? "N/A" },
          { label: "Dividend Yield", value: fundamentals.dividend_yield != null ? `${(fundamentals.dividend_yield * 100).toFixed(1)}%` : "N/A" },
        ],
      },
    });
  }

  if (earnings) {
    sections.push({
      title: "Earnings Quality",
      type: "text",
      content: `${earnings.quality.rating} (${earnings.quality.score}/100)\n\n${earnings.summary}\n\nImpact: ${earnings.impact.impact_summary}`,
    });
  }

  if (rec) {
    sections.push({ title: "AI Reasoning", type: "text", content: rec.reasoning });
  }

  return {
    id: `report_${Date.now()}`,
    type: "company_analysis",
    title: `${ticker} — Company Analysis`,
    subtitle: `${fundamentals?.name ?? ticker} | ${new Date().toLocaleDateString("en-IN")}`,
    sections,
    generated_at: new Date().toISOString(),
    ticker,
  };
}

async function generatePortfolioReport(): Promise<GeneratedReport> {
  const [snapshot, { holdings }] = await Promise.all([fetchPortfolioSnapshot(), buildHoldingInsights()]);
  const sections: ReportSection[] = [];

  if (snapshot) {
    const allocation = analyzeAllocation(snapshot);
    const risk = analyzeRisk(snapshot, holdings);

    sections.push({
      title: "Portfolio Health",
      type: "metrics",
      content: "",
      data: {
        metrics: [
          { label: "Holdings", value: `${holdings.length}` },
          { label: "Diversification", value: `${allocation.diversification_score}/100 (${allocation.diversification_rating})` },
          { label: "Risk", value: `${risk.risk_score} (${risk.risk_rating})` },
          { label: "Top 3 Concentration", value: `${risk.top3_concentration_pct.toFixed(0)}%` },
          { label: "Sectors", value: `${allocation.sector_count}` },
        ],
      },
    });

    const buys = holdings.filter(h => h.recommendation === "Buy");
    const sells = holdings.filter(h => h.recommendation === "Sell");
    const holds = holdings.filter(h => h.recommendation === "Hold");

    sections.push({
      title: "Recommendation Summary",
      type: "text",
      content: `**Buy:** ${buys.length} (${buys.map(h => h.ticker).join(", ") || "None"})\n**Hold:** ${holds.length} (${holds.map(h => h.ticker).join(", ") || "None"})\n**Sell:** ${sells.length} (${sells.map(h => h.ticker).join(", ") || "None"})`,
    });

    sections.push({
      title: "Holdings Detail",
      type: "table",
      content: "",
      data: {
        headers: ["Ticker", "Recommendation", "Score", "P&L %", "Weight %"],
        rows: holdings.map(h => [h.ticker, h.recommendation, `${h.recommendation_score}`, `${(h.pnl_pct ?? 0).toFixed(1)}%`, `${h.weight_pct.toFixed(1)}%`]),
      },
    });

    sections.push({ title: "Risk Assessment", type: "text", content: risk.explanation });
    sections.push({ title: "Allocation Insights", type: "text", content: allocation.explanation });
  }

  return {
    id: `report_${Date.now()}`,
    type: "portfolio_review",
    title: "Portfolio Review Report",
    subtitle: new Date().toLocaleDateString("en-IN"),
    sections,
    generated_at: new Date().toISOString(),
  };
}

async function generateSectorReport(): Promise<GeneratedReport> {
  const report = await generateSectorRotation();
  const sections: ReportSection[] = [];

  sections.push({
    title: "Market Phase",
    type: "text",
    content: `Current market phase: **${report.market_phase.toUpperCase()}**`,
  });

  sections.push({
    title: "Sector Rankings",
    type: "table",
    content: "",
    data: {
      headers: ["Rank", "Sector", "1W Return", "Momentum", "Score", "Trend"],
      rows: report.sectors.map(s => [`#${s.rank}`, s.sector, `${s.avg_return_1w.toFixed(1)}%`, `${s.momentum_score.toFixed(1)}`, `${s.avg_score}`, s.trend]),
    },
  });

  if (report.rotation_signals.length > 0) {
    sections.push({
      title: "Rotation Signals",
      type: "list",
      content: "",
      data: { items: report.rotation_signals.map(r => `${r.from_sector} → ${r.to_sector} (${r.confidence}% confidence)`) },
    });
  }

  sections.push({
    title: "Sector Outlooks",
    type: "list",
    content: "",
    data: { items: report.outlooks.map(o => `**${o.sector}** [${o.outlook}]: ${o.reasoning}`) },
  });

  return {
    id: `report_${Date.now()}`,
    type: "sector_review",
    title: "Sector Rotation Report",
    subtitle: new Date().toLocaleDateString("en-IN"),
    sections,
    generated_at: new Date().toISOString(),
  };
}

async function generateThesisReport(ticker: string): Promise<GeneratedReport> {
  const [rec, scoring, fundamentals, earnings] = await Promise.all([
    getRecommendation(ticker).catch(() => null),
    computeScoring(ticker).catch(() => null),
    getProvider().getFundamentals(ticker).catch(() => null),
    generateEarningsReport(ticker).catch(() => null),
  ]);

  const sections: ReportSection[] = [];
  const call = rec?.call ?? "N/A";
  const score = rec?.combined_score ?? 0;

  sections.push({
    title: "Thesis Summary",
    type: "text",
    content: `**${ticker}** is rated **${call}** with a conviction score of **${score}/100**.\n\n${rec?.reasoning ?? "No reasoning available."}`,
  });

  if (scoring) {
    const allStrengths = Object.values(scoring.factors).flatMap(f => f.strengths).slice(0, 5);
    const allWeaknesses = Object.values(scoring.factors).flatMap(f => f.weaknesses).slice(0, 5);

    sections.push({
      title: "Bull Case",
      type: "list",
      content: "",
      data: { items: allStrengths.length > 0 ? allStrengths : ["No strong bull signals identified"] },
    });

    sections.push({
      title: "Bear Case",
      type: "list",
      content: "",
      data: { items: allWeaknesses.length > 0 ? allWeaknesses : ["No major bear signals identified"] },
    });
  }

  if (earnings) {
    sections.push({
      title: "Earnings Context",
      type: "text",
      content: `Earnings Quality: ${earnings.quality.rating} (${earnings.quality.score}/100)\n${earnings.summary}`,
    });
  }

  if (fundamentals) {
    const targetEst = fundamentals.pe_trailing && fundamentals.eps_trailing
      ? `Based on current PE of ${fundamentals.pe_trailing.toFixed(1)} and EPS of ₹${fundamentals.eps_trailing.toFixed(1)}`
      : "Insufficient data for target estimation";
    sections.push({ title: "Valuation Context", type: "text", content: targetEst });
  }

  return {
    id: `report_${Date.now()}`,
    type: "investment_thesis",
    title: `${ticker} — Investment Thesis`,
    subtitle: `${fundamentals?.name ?? ticker} | Generated ${new Date().toLocaleDateString("en-IN")}`,
    sections,
    generated_at: new Date().toISOString(),
    ticker,
  };
}

async function generateRiskReport(): Promise<GeneratedReport> {
  const [snapshot, { holdings }] = await Promise.all([fetchPortfolioSnapshot(), buildHoldingInsights()]);
  const sections: ReportSection[] = [];

  if (snapshot) {
    const risk = analyzeRisk(snapshot, holdings);
    sections.push({
      title: "Risk Overview",
      type: "metrics",
      content: "",
      data: {
        metrics: [
          { label: "Risk Rating", value: risk.risk_rating },
          { label: "Risk Score", value: `${risk.risk_score}` },
          { label: "Max Drawdown", value: `${risk.max_drawdown_pct?.toFixed(1) ?? "N/A"}%` },
          { label: "Top 3 Concentration", value: `${risk.top3_concentration_pct.toFixed(0)}%` },
        ],
      },
    });
    sections.push({ title: "Risk Assessment", type: "text", content: risk.explanation });

    const sellHoldings = holdings.filter(h => h.recommendation === "Sell");
    if (sellHoldings.length > 0) {
      sections.push({
        title: "Sell-Rated Holdings",
        type: "table",
        content: "",
        data: {
          headers: ["Ticker", "Score", "Concerns"],
          rows: sellHoldings.map(h => [h.ticker, `${h.recommendation_score}`, h.concerns.join("; ")]),
        },
      });
    }
  }

  return {
    id: `report_${Date.now()}`,
    type: "risk_assessment",
    title: "Risk Assessment Report",
    subtitle: new Date().toLocaleDateString("en-IN"),
    sections,
    generated_at: new Date().toISOString(),
  };
}

async function generateOpportunityReport(): Promise<GeneratedReport> {
  const { holdings } = await buildHoldingInsights();
  const buys = holdings.filter(h => h.recommendation === "Buy").sort((a, b) => b.recommendation_score - a.recommendation_score);

  const sections: ReportSection[] = [];
  sections.push({
    title: "Top Opportunities",
    type: "table",
    content: "",
    data: {
      headers: ["Ticker", "Score", "P&L %", "RS Classification"],
      rows: buys.slice(0, 10).map(h => [h.ticker, `${h.recommendation_score}`, `${(h.pnl_pct ?? 0).toFixed(1)}%`, h.rs_classification]),
    },
  });

  return {
    id: `report_${Date.now()}`,
    type: "opportunity_report",
    title: "Opportunity Report",
    subtitle: `${buys.length} Buy-rated holdings | ${new Date().toLocaleDateString("en-IN")}`,
    sections,
    generated_at: new Date().toISOString(),
  };
}

async function generateMacroReport(): Promise<GeneratedReport> {
  const dashboard = await generateEconomicDashboard();
  const sections: ReportSection[] = [];

  sections.push({
    title: "Market Outlook",
    type: "text",
    content: `**${dashboard.summary.overall_outlook.toUpperCase()}** (${dashboard.summary.confidence}% confidence)\n\nKey Themes: ${dashboard.summary.key_themes.join(", ")}`,
  });

  sections.push({
    title: "Market Indicators",
    type: "table",
    content: "",
    data: {
      headers: ["Indicator", "Value", "Change", "Trend"],
      rows: dashboard.indicators.map(i => [i.name, `${i.value}`, `${i.change_pct?.toFixed(2) ?? "0"}%`, i.trend]),
    },
  });

  if (dashboard.trends.length > 0) {
    sections.push({
      title: "Macro Trends",
      type: "list",
      content: "",
      data: { items: dashboard.trends.map(t => `**${t.indicator}** [${t.direction}]: ${t.impact}`) },
    });
  }

  return {
    id: `report_${Date.now()}`,
    type: "macro_report",
    title: "Macro Intelligence Report",
    subtitle: new Date().toLocaleDateString("en-IN"),
    sections,
    generated_at: new Date().toISOString(),
  };
}

async function generateWatchlistReport(): Promise<GeneratedReport> {
  const { holdings } = await buildHoldingInsights();
  const sections: ReportSection[] = [];
  sections.push({
    title: "Holdings Summary",
    type: "table",
    content: "",
    data: {
      headers: ["Ticker", "Call", "Score", "P&L %"],
      rows: holdings.map(h => [h.ticker, h.recommendation, `${h.recommendation_score}`, `${(h.pnl_pct ?? 0).toFixed(1)}%`]),
    },
  });

  return {
    id: `report_${Date.now()}`,
    type: "watchlist_review",
    title: "Watchlist Review",
    subtitle: new Date().toLocaleDateString("en-IN"),
    sections,
    generated_at: new Date().toISOString(),
  };
}
