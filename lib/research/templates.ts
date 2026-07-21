// Research Report — template definitions for structured report sections.
// Each template produces a formatted markdown section from workspace data.

import type { ResearchWorkspace } from "./types";

export type ReportSection =
  | "executive_summary"
  | "business_overview"
  | "competitive_position"
  | "fundamental_analysis"
  | "technical_analysis"
  | "valuation"
  | "risk_analysis"
  | "opportunity_analysis"
  | "trade_plan"
  | "exit_strategy"
  | "peer_comparison"
  | "news_summary"
  | "investment_thesis"
  | "final_recommendation";

export interface SectionOutput {
  id: ReportSection;
  title: string;
  content: string;
  available: boolean;
}

type SectionRenderer = (ws: ResearchWorkspace) => SectionOutput;

function fmtNum(n: number | null, decimals = 1): string {
  if (n == null) return "N/A";
  return n.toFixed(decimals);
}

function fmtINR(n: number | null): string {
  if (n == null) return "N/A";
  const abs = Math.abs(n);
  if (abs >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function callEmoji(call: string): string {
  if (call === "Buy") return "🟢";
  if (call === "Sell") return "🔴";
  return "🟡";
}

const RENDERERS: Record<ReportSection, SectionRenderer> = {
  executive_summary: (ws) => {
    const inv = ws.investment_summary;
    const tech = ws.technical_analysis;
    const opp = ws.opportunity_analysis;

    const lines: string[] = [];
    lines.push(`**${ws.ticker}** — ${ws.business_overview.name !== "Unknown" ? ws.business_overview.name : ws.ticker}`);
    lines.push("");
    lines.push(`| Metric | Value |`);
    lines.push(`|--------|-------|`);
    lines.push(`| Recommendation | ${inv.medium_term.call} (${inv.medium_term.score}/100) |`);
    lines.push(`| Conviction | ${inv.overall_conviction} |`);
    lines.push(`| Confidence | ${inv.medium_term.confidence}% |`);
    lines.push(`| Opportunity Score | ${opp.opportunity_score} |`);
    lines.push(`| Classification | ${opp.classification} |`);
    lines.push(`| Relative Strength | ${tech.rs_classification} (${tech.rs_score}) |`);
    lines.push(`| Market Regime | ${tech.regime} |`);
    lines.push(`| Data Quality | ${inv.data_quality}% |`);
    lines.push("");
    if (inv.key_strengths.length > 0) {
      lines.push(`**Key Strengths:** ${inv.key_strengths.slice(0, 3).join(" • ")}`);
    }
    if (inv.key_risks.length > 0) {
      lines.push(`**Key Risks:** ${inv.key_risks.slice(0, 3).join(" • ")}`);
    }

    return { id: "executive_summary", title: "Executive Summary", content: lines.join("\n"), available: true };
  },

  business_overview: (ws) => {
    const biz = ws.business_overview;
    const lines: string[] = [];

    if (biz.name !== "Unknown") lines.push(`**Company:** ${biz.name}`);
    if (biz.sector) lines.push(`**Sector:** ${biz.sector}`);
    if (biz.industry) lines.push(`**Industry:** ${biz.industry}`);
    if (biz.market_cap != null) lines.push(`**Market Cap:** ${fmtINR(biz.market_cap)}`);
    if (biz.employees != null) lines.push(`**Employees:** ${biz.employees.toLocaleString()}`);
    if (biz.website) lines.push(`**Website:** ${biz.website}`);
    if (biz.summary) {
      lines.push("");
      lines.push(biz.summary);
    }

    return {
      id: "business_overview",
      title: "Business Overview",
      content: lines.length > 0 ? lines.join("\n") : "Business information unavailable.",
      available: biz.name !== "Unknown",
    };
  },

  competitive_position: (ws) => {
    const cp = ws.competitive_position;
    const lines: string[] = [];

    lines.push(`**Relative Strength:** ${cp.rs_classification} (score: ${cp.rs_score})`);
    if (cp.business_quality_available) {
      lines.push(`**Business Quality:** ${cp.business_quality_score}/100`);
    }
    lines.push("");

    if (cp.strengths.length > 0) {
      lines.push("**Competitive Strengths:**");
      cp.strengths.slice(0, 5).forEach(s => lines.push(`- ${s}`));
      lines.push("");
    }
    if (cp.weaknesses.length > 0) {
      lines.push("**Competitive Weaknesses:**");
      cp.weaknesses.slice(0, 5).forEach(w => lines.push(`- ${w}`));
    }

    return { id: "competitive_position", title: "Competitive Position", content: lines.join("\n"), available: true };
  },

  fundamental_analysis: (ws) => {
    const fa = ws.fundamental_analysis;
    if (!fa.available) {
      return { id: "fundamental_analysis", title: "Fundamental Analysis", content: "Fundamental data unavailable for this stock.", available: false };
    }

    const lines: string[] = [];
    lines.push(`**Overall Fundamental Score:** ${fa.overall_score}/100`);
    lines.push("");
    lines.push("| Sub-Score | Score | Status |");
    lines.push("|-----------|-------|--------|");

    const subs = fa.sub_scores;
    for (const [key, val] of Object.entries(subs)) {
      const label = key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      lines.push(`| ${label} | ${val.score}/100 | ${val.available ? "✓" : "—"} |`);
    }

    lines.push("");
    const allStrengths = Object.values(subs).flatMap(s => s.strengths).slice(0, 5);
    const allWeaknesses = Object.values(subs).flatMap(s => s.weaknesses).slice(0, 5);

    if (allStrengths.length > 0) {
      lines.push("**Strengths:**");
      allStrengths.forEach(s => lines.push(`- ${s}`));
      lines.push("");
    }
    if (allWeaknesses.length > 0) {
      lines.push("**Weaknesses:**");
      allWeaknesses.forEach(w => lines.push(`- ${w}`));
    }

    return { id: "fundamental_analysis", title: "Fundamental Analysis", content: lines.join("\n"), available: true };
  },

  technical_analysis: (ws) => {
    const ta = ws.technical_analysis;
    const lines: string[] = [];

    lines.push(`**Overall Technical Score:** ${ta.overall_score}/100`);
    lines.push("");
    lines.push("| Signal Family | Score |");
    lines.push("|--------------|-------|");
    lines.push(`| Trend | ${ta.trend_score}/100 |`);
    lines.push(`| Momentum | ${ta.momentum_score}/100 |`);
    lines.push(`| Trend Strength | ${ta.trend_strength_score}/100 |`);
    lines.push(`| Volume | ${ta.volume_score}/100 |`);
    lines.push(`| Volatility | ${ta.volatility_score}/100 |`);
    lines.push(`| Support/Resistance | ${ta.support_resistance_score}/100 |`);
    lines.push("");
    lines.push(`**Relative Strength:** ${ta.rs_classification} (${ta.rs_score})`);
    lines.push(`**Market Regime:** ${ta.regime} (confidence: ${ta.regime_confidence}%)`);

    if (ta.entry_readiness) {
      lines.push("");
      lines.push(`**Entry Readiness:** ${ta.entry_readiness.entry_bias} (${ta.entry_readiness.entry_score}/100)`);
      lines.push(`*${ta.entry_readiness.explanation}*`);
    }

    if (ta.strengths.length > 0) {
      lines.push("");
      lines.push("**Technical Strengths:**");
      ta.strengths.slice(0, 4).forEach(s => lines.push(`- ${s}`));
    }
    if (ta.weaknesses.length > 0) {
      lines.push("");
      lines.push("**Technical Weaknesses:**");
      ta.weaknesses.slice(0, 4).forEach(w => lines.push(`- ${w}`));
    }

    return { id: "technical_analysis", title: "Technical Analysis", content: lines.join("\n"), available: true };
  },

  valuation: (ws) => {
    const val = ws.valuation_analysis;
    if (!val.available) {
      return { id: "valuation", title: "Valuation", content: "Valuation data unavailable.", available: false };
    }

    const lines: string[] = [];
    lines.push(`**Valuation Score:** ${val.score}/100`);
    lines.push("");
    lines.push("| Metric | Value |");
    lines.push("|--------|-------|");
    lines.push(`| P/E (Trailing) | ${fmtNum(val.pe_trailing)} |`);
    lines.push(`| P/E (Forward) | ${fmtNum(val.pe_forward)} |`);
    lines.push(`| Price/Book | ${fmtNum(val.price_to_book)} |`);
    lines.push(`| PEG Ratio | ${fmtNum(val.peg_ratio, 2)} |`);
    lines.push(`| Earnings Yield | ${val.earnings_yield != null ? val.earnings_yield.toFixed(1) + "%" : "N/A"} |`);
    lines.push(`| Dividend Yield | ${val.dividend_yield != null ? val.dividend_yield.toFixed(2) + "%" : "N/A"} |`);

    if (val.strengths.length > 0 || val.weaknesses.length > 0) {
      lines.push("");
      val.strengths.slice(0, 3).forEach(s => lines.push(`- ✓ ${s}`));
      val.weaknesses.slice(0, 3).forEach(w => lines.push(`- ✗ ${w}`));
    }

    return { id: "valuation", title: "Valuation", content: lines.join("\n"), available: true };
  },

  risk_analysis: (ws) => {
    const risk = ws.risk_analysis;
    const lines: string[] = [];

    lines.push(`**Risk Score:** ${risk.score}/100 ${risk.score >= 60 ? "(Elevated)" : risk.score >= 40 ? "(Moderate)" : "(Low)"}`);
    lines.push("");
    if (risk.beta != null) lines.push(`- Beta: ${risk.beta.toFixed(2)}`);
    lines.push(`- Volatility Score: ${risk.volatility_score}/100`);
    if (risk.max_drawdown_pct != null) lines.push(`- Max Drawdown: ${risk.max_drawdown_pct.toFixed(1)}%`);

    if (risk.strengths.length > 0) {
      lines.push("");
      lines.push("**Risk Mitigants:**");
      risk.strengths.slice(0, 4).forEach(s => lines.push(`- ${s}`));
    }
    if (risk.weaknesses.length > 0) {
      lines.push("");
      lines.push("**Risk Factors:**");
      risk.weaknesses.slice(0, 4).forEach(w => lines.push(`- ${w}`));
    }

    return { id: "risk_analysis", title: "Risk Analysis", content: lines.join("\n"), available: risk.available };
  },

  opportunity_analysis: (ws) => {
    const opp = ws.opportunity_analysis;
    const lines: string[] = [];

    lines.push(`**Opportunity Score:** ${opp.opportunity_score}/100`);
    lines.push(`**Classification:** ${opp.classification}`);

    if (opp.categories.length > 0) {
      lines.push("");
      lines.push("**Categories:**");
      opp.categories.forEach(c => lines.push(`- ${c.type.replace(/_/g, " ")} (confidence: ${c.confidence}%)`));
    }

    if (opp.strengths.length > 0) {
      lines.push("");
      lines.push("**Strengths:**");
      opp.strengths.forEach(s => lines.push(`- ${s}`));
    }
    if (opp.concerns.length > 0) {
      lines.push("");
      lines.push("**Concerns:**");
      opp.concerns.forEach(c => lines.push(`- ${c}`));
    }

    return { id: "opportunity_analysis", title: "Opportunity Analysis", content: lines.join("\n"), available: true };
  },

  trade_plan: (ws) => {
    const tp = ws.trade_plan;
    if (!tp.available || !tp.entry_zone || !tp.stop_loss) {
      return { id: "trade_plan", title: "Trade Plan", content: "Trade plan unavailable — insufficient data.", available: false };
    }

    const lines: string[] = [];
    lines.push("| Parameter | Value |");
    lines.push("|-----------|-------|");
    lines.push(`| Entry Zone | ₹${tp.entry_zone.low.toFixed(2)} – ₹${tp.entry_zone.high.toFixed(2)} |`);
    lines.push(`| Entry Reason | ${tp.entry_zone.reason} |`);
    lines.push(`| Stop Loss | ₹${tp.stop_loss.price.toFixed(2)} (${tp.stop_loss.distance_pct.toFixed(1)}% below) |`);
    lines.push(`| Stop Reason | ${tp.stop_loss.reason} |`);
    lines.push(`| Risk/Reward | ${tp.risk_reward_ratio?.toFixed(2) ?? "N/A"} |`);
    lines.push(`| Holding Horizon | ${tp.holding_horizon?.replace(/_/g, " ") ?? "N/A"} |`);
    lines.push(`| Confidence | ${tp.confidence ?? 0}% |`);

    if (tp.targets.length > 0) {
      lines.push("");
      lines.push("**Targets:**");
      lines.push("| Level | Price | Reward |");
      lines.push("|-------|-------|--------|");
      tp.targets.forEach((t, i) => {
        lines.push(`| ${t.label} | ₹${t.price.toFixed(2)} | +${t.reward_pct.toFixed(1)}% |`);
      });
    }

    if (tp.strengths.length > 0) {
      lines.push("");
      lines.push("**Setup Strengths:**");
      tp.strengths.forEach(s => lines.push(`- ${s}`));
    }
    if (tp.concerns.length > 0) {
      lines.push("");
      lines.push("**Setup Concerns:**");
      tp.concerns.forEach(c => lines.push(`- ${c}`));
    }

    return { id: "trade_plan", title: "Trade Plan", content: lines.join("\n"), available: true };
  },

  exit_strategy: (ws) => {
    const ex = ws.exit_strategy;
    if (!ex.available) {
      return { id: "exit_strategy", title: "Exit Strategy", content: "Exit review not applicable (not currently held).", available: false };
    }

    const lines: string[] = [];
    lines.push(`**Classification:** ${ex.classification}`);
    lines.push(`**Trend:** ${ex.trend}`);
    lines.push(`**Thesis Invalidated:** ${ex.thesis_invalidated ? "Yes" : "No"}`);

    if (ex.reasons.length > 0) {
      lines.push("");
      lines.push("**Reasons for Classification:**");
      ex.reasons.forEach(r => lines.push(`- ${r}`));
    }
    if (ex.risks.length > 0) {
      lines.push("");
      lines.push("**Active Risks:**");
      ex.risks.forEach(r => lines.push(`- ${r}`));
    }
    if (ex.what_changed.length > 0) {
      lines.push("");
      lines.push("**What Changed:**");
      ex.what_changed.forEach(w => lines.push(`- ${w}`));
    }
    if (ex.what_would_improve.length > 0) {
      lines.push("");
      lines.push("**What Would Improve:**");
      ex.what_would_improve.forEach(w => lines.push(`- ${w}`));
    }

    return { id: "exit_strategy", title: "Exit Strategy", content: lines.join("\n"), available: true };
  },

  peer_comparison: (ws) => {
    const pc = ws.peer_comparison;
    if (pc.peers.length === 0) {
      return { id: "peer_comparison", title: "Peer Comparison", content: pc.summary, available: false };
    }

    const lines: string[] = [];
    lines.push("| Stock | Call | Score | RS | RS Class | Opp Score |");
    lines.push("|-------|------|-------|-----|----------|-----------|");
    pc.peers.forEach(p => {
      const marker = p.ticker === ws.ticker ? " **←**" : "";
      lines.push(`| ${p.ticker}${marker} | ${p.recommendation} | ${p.score} | ${p.rs_score} | ${p.rs_classification} | ${p.opportunity_score} |`);
    });
    lines.push("");
    lines.push(pc.summary);

    return { id: "peer_comparison", title: "Peer Comparison", content: lines.join("\n"), available: true };
  },

  news_summary: (ws) => {
    const ns = ws.news_summary;
    if (ns.news_count === 0) {
      return { id: "news_summary", title: "News & Sentiment", content: "No recent news available.", available: false };
    }

    const lines: string[] = [];
    lines.push(`**Sentiment:** ${ns.sentiment_label}`);
    lines.push(`**Headlines Analyzed:** ${ns.headline_count}`);
    lines.push("");
    lines.push("| Sentiment | Percentage |");
    lines.push("|-----------|-----------|");
    lines.push(`| Positive | ${ns.positive_pct}% |`);
    lines.push(`| Neutral | ${ns.neutral_pct}% |`);
    lines.push(`| Negative | ${ns.negative_pct}% |`);

    return { id: "news_summary", title: "News & Sentiment", content: lines.join("\n"), available: true };
  },

  investment_thesis: (ws) => {
    const inv = ws.investment_summary;
    const opp = ws.opportunity_analysis;
    const lines: string[] = [];

    lines.push("### Bull Case");
    lines.push("");
    if (inv.key_strengths.length > 0) {
      inv.key_strengths.forEach(s => lines.push(`- ${s}`));
    } else {
      lines.push("- Limited bullish signals identified");
    }
    if (opp.categories.length > 0) {
      lines.push(`- Classified as: ${opp.categories.map(c => c.type.replace(/_/g, " ")).join(", ")}`);
    }

    lines.push("");
    lines.push("### Bear Case");
    lines.push("");
    if (inv.key_risks.length > 0) {
      inv.key_risks.forEach(r => lines.push(`- ${r}`));
    } else {
      lines.push("- Limited bearish signals identified");
    }

    return { id: "investment_thesis", title: "Investment Thesis", content: lines.join("\n"), available: true };
  },

  final_recommendation: (ws) => {
    const inv = ws.investment_summary;
    const lines: string[] = [];

    lines.push("| Horizon | Call | Score | Confidence |");
    lines.push("|---------|------|-------|------------|");
    lines.push(`| Short-term | ${callEmoji(inv.short_term.call)} ${inv.short_term.call} | ${inv.short_term.score}/100 | ${inv.short_term.confidence}% |`);
    lines.push(`| Medium-term | ${callEmoji(inv.medium_term.call)} ${inv.medium_term.call} | ${inv.medium_term.score}/100 | ${inv.medium_term.confidence}% |`);
    lines.push(`| Long-term | ${callEmoji(inv.long_term.call)} ${inv.long_term.call} | ${inv.long_term.score}/100 | ${inv.long_term.confidence}% |`);
    lines.push("");
    lines.push(`**Overall Conviction:** ${inv.overall_conviction}`);
    lines.push(`**Data Quality:** ${inv.data_quality}%`);
    lines.push("");
    lines.push("---");
    lines.push("*This report is generated by the Stock Advisor platform's analysis engines. It is advisory only — the user reads the recommendation and acts on it manually. This is NOT an auto-trading bot.*");

    return { id: "final_recommendation", title: "Final Recommendation", content: lines.join("\n"), available: true };
  },
};

export const DEFAULT_SECTIONS: ReportSection[] = [
  "executive_summary",
  "business_overview",
  "competitive_position",
  "fundamental_analysis",
  "technical_analysis",
  "valuation",
  "risk_analysis",
  "opportunity_analysis",
  "trade_plan",
  "exit_strategy",
  "peer_comparison",
  "news_summary",
  "investment_thesis",
  "final_recommendation",
];

export function renderSection(ws: ResearchWorkspace, section: ReportSection): SectionOutput {
  const renderer = RENDERERS[section];
  return renderer(ws);
}

export function renderAllSections(ws: ResearchWorkspace, sections?: ReportSection[]): SectionOutput[] {
  const sectionList = sections ?? DEFAULT_SECTIONS;
  return sectionList.map(s => renderSection(ws, s));
}
