import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import { detectIntent } from "./intent-router";
import { getRecommendation } from "../recommend";
import { computeScoring } from "../scoring";
import { fetchPortfolioSnapshot, buildHoldingInsights, analyzeAllocation, analyzeRisk } from "../portfolio-ai";
import { generateSmartAlerts } from "../smart-alerts";
import { generateSectorRotation } from "../sector-rotation";
import { generateEarningsReport } from "../earnings";
import { getProvider } from "../data-providers";
import { getSwingAnalysis } from "../patterns/swing-analysis";
import type { CopilotMessage, CopilotConversation, CopilotIntent } from "./types";

export type { CopilotMessage, CopilotConversation, CopilotIntent } from "./types";

export async function processQuery(query: string, conversationId?: number): Promise<{
  response: CopilotMessage;
  conversationId: number;
}> {
  await ensureTables();
  const intent = detectIntent(query);
  const handler = INTENT_HANDLERS[intent.intent] ?? handleGeneral;
  const result = await handler(query, intent.entities);

  const userMsg: CopilotMessage = { role: "user", content: query, intent: intent.intent, timestamp: new Date().toISOString() };
  const assistantMsg: CopilotMessage = {
    role: "assistant",
    content: result.text,
    data: result.data,
    intent: intent.intent,
    suggestions: result.suggestions,
    timestamp: new Date().toISOString(),
  };

  const convId = await saveToConversation(conversationId, userMsg, assistantMsg);
  return { response: assistantMsg, conversationId: convId };
}

export async function getConversations(limit = 20): Promise<CopilotConversation[]> {
  await ensureTables();
  const rows = await all<any>("SELECT * FROM copilot_conversations ORDER BY updated_at DESC LIMIT ?", [limit]);
  return rows.map(parseConversation);
}

export async function getConversation(id: number): Promise<CopilotConversation | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM copilot_conversations WHERE id = ?", [id]);
  return row ? parseConversation(row) : null;
}

export async function deleteConversation(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM copilot_conversations WHERE id = ?", [id]);
}

async function saveToConversation(convId: number | undefined, user: CopilotMessage, assistant: CopilotMessage): Promise<number> {
  if (convId) {
    const existing = await one<any>("SELECT messages FROM copilot_conversations WHERE id = ?", [convId]);
    if (existing) {
      const msgs: CopilotMessage[] = safeJson(existing.messages, []);
      msgs.push(user, assistant);
      await run("UPDATE copilot_conversations SET messages = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [JSON.stringify(msgs), convId]);
      return convId;
    }
  }

  const title = user.content.slice(0, 60) + (user.content.length > 60 ? "…" : "");
  const rs = await run(
    "INSERT INTO copilot_conversations (title, messages) VALUES (?, ?)",
    [title, JSON.stringify([user, assistant])],
  );
  return Number(rs.lastInsertRowid ?? 0);
}

interface HandlerResult { text: string; data?: any; suggestions?: string[] }
type IntentHandler = (query: string, entities: Record<string, string>) => Promise<HandlerResult>;

const INTENT_HANDLERS: Record<CopilotIntent, IntentHandler> = {
  portfolio_analysis: handlePortfolio,
  stock_analysis: handleStockAnalysis,
  buy_analysis: handleBuyAnalysis,
  stock_comparison: handleStockComparison,
  explain_recommendation: handleExplainRec,
  risk_analysis: handleRisk,
  sector_analysis: handleSector,
  macro_analysis: handleMacro,
  opportunities: handleOpportunities,
  alerts_summary: handleAlerts,
  research_summary: handleResearch,
  diversification: handleDiversification,
  earnings_analysis: handleEarnings,
  watchlist_analysis: handleWatchlist,
  journal_query: handleJournal,
  dividend_analysis: handleDividend,
  insider_analysis: handleInsider,
  ipo_query: handleIPO,
  multi_agent_analysis: handleMultiAgent,
  general: handleGeneral,
};

async function handlePortfolio(): Promise<HandlerResult> {
  const [snapshot, { holdings }] = await Promise.all([fetchPortfolioSnapshot(), buildHoldingInsights()]);
  if (!snapshot || holdings.length === 0) return { text: "No portfolio data found. Add holdings to get started.", suggestions: ["How do I add holdings?"] };

  const allocation = analyzeAllocation(snapshot);
  const risk = analyzeRisk(snapshot, holdings);
  const buys = holdings.filter(h => h.recommendation === "Buy");
  const sells = holdings.filter(h => h.recommendation === "Sell");
  const winners = holdings.filter(h => (h.pnl_pct ?? 0) > 0).length;

  const parts = [
    `**Portfolio Overview** (${holdings.length} holdings)`,
    `- Health: ${allocation.diversification_rating} diversification (${allocation.diversification_score}/100)`,
    `- Risk: ${risk.risk_rating} (score: ${risk.risk_score})`,
    `- Win rate: ${holdings.length > 0 ? Math.round((winners / holdings.length) * 100) : 0}% profitable`,
    `- ${buys.length} Buy-rated, ${sells.length} Sell-rated holdings`,
    risk.explanation,
  ];

  if (sells.length > 0) parts.push(`\n**Attention**: ${sells.map(s => s.ticker).join(", ")} rated Sell.`);

  return {
    text: parts.join("\n"),
    data: { holdings_count: holdings.length, risk_rating: risk.risk_rating, diversification: allocation.diversification_rating },
    suggestions: ["Which holdings increase my risk?", "Show me opportunities", "Explain my weakest holding"],
  };
}

async function handleStockAnalysis(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  let ticker = entities.ticker;
  if (!ticker) return { text: "Which stock would you like me to analyse? Please mention a ticker symbol.", suggestions: ["Analyse RELIANCE", "Analyse TCS"] };

  let [scoring, quote] = await Promise.all([
    computeScoring(ticker).catch(() => null),
    getProvider().getQuote(ticker).catch(() => null),
  ]);

  if (!scoring && !quote) {
    const searchResults = await getProvider().searchSymbols(ticker).catch(() => []);
    if (searchResults.length > 0) {
      const match = searchResults[0];
      ticker = match.symbol;
      [scoring, quote] = await Promise.all([
        computeScoring(ticker).catch(() => null),
        getProvider().getQuote(ticker).catch(() => null),
      ]);
    }
    if (!scoring && !quote) {
      return { text: `I couldn't find data for "${entities.ticker}". Please use the NSE/BSE ticker symbol (e.g., RELIANCE, TCS, URBANCO).`, suggestions: ["Analyse RELIANCE", "Search for stocks"] };
    }
  }

  const parts = [`**${ticker} Analysis**`];
  if (quote) parts.push(`Price: ₹${quote.ltp.toLocaleString("en-IN")} (${quote.change_pct >= 0 ? "+" : ""}${quote.change_pct.toFixed(2)}%)`);
  if (scoring) {
    const medium = scoring.horizons.medium;
    parts.push(`Recommendation: **${medium.call}** | Score: ${medium.combined_score}/100 | Confidence: ${medium.confidence}%`);
    parts.push("");
    parts.push(`**Factor Scores:**`);
    parts.push(`- Technical: ${scoring.factors.technical.score}/100 | Fundamental: ${scoring.factors.fundamental.score}/100`);
    parts.push(`- Valuation: ${scoring.factors.valuation.score}/100 | Sentiment: ${scoring.factors.sentiment.score}/100 | Risk: ${scoring.factors.risk.score}/100`);

    if (scoring.entry_readiness) {
      parts.push("");
      parts.push(`**Entry:** ${scoring.entry_readiness.entry_bias} (score: ${scoring.entry_readiness.entry_score}/100) — ${scoring.entry_readiness.explanation}`);
    }

    if (scoring.sentiment_headlines.length > 0) {
      parts.push("");
      parts.push(`**News Sentiment:** ${scoring.details.sentiment_label} (${scoring.details.news_count} articles — ${scoring.details.positive} positive, ${scoring.details.negative} negative, ${scoring.details.neutral} neutral)`);
      for (const h of scoring.sentiment_headlines.slice(0, 5)) {
        const icon = h.sentiment === "positive" ? "+" : h.sentiment === "negative" ? "-" : "~";
        parts.push(`  [${icon}] ${h.title}`);
      }
    }

    parts.push("");
    parts.push(scoring.reasoning);
  }
  if (quote?.week52_high && quote?.week52_low) {
    parts.push(`52W Range: ₹${quote.week52_low.toLocaleString("en-IN")} — ₹${quote.week52_high.toLocaleString("en-IN")}`);
  }

  return {
    text: parts.join("\n"),
    data: { ticker, call: scoring?.horizons.medium.call, score: scoring?.horizons.medium.combined_score },
    suggestions: [`Explain ${ticker} recommendation`, `Compare ${ticker} with peers`, `${ticker} earnings`],
  };
}

async function handleBuyAnalysis(query: string, entities: Record<string, string>): Promise<HandlerResult> {
  let ticker = entities.ticker;
  const priceMatch = query.match(/(?:at|price)\s+([\d.]+)/i) ?? query.match(/([\d.]+)/);
  const buyPrice = priceMatch ? parseFloat(priceMatch[1]!) : null;

  if (!ticker) return { text: "Which stock did you buy? Please mention the ticker and your buying price.", suggestions: ["Bought RELIANCE at 2800", "Bought TCS at 3500"] };

  let [scoring, quote, swing] = await Promise.all([
    computeScoring(ticker).catch(() => null),
    getProvider().getQuote(ticker).catch(() => null),
    getSwingAnalysis(ticker).catch(() => null),
  ]);

  if (!scoring && !quote) {
    const searchResults = await getProvider().searchSymbols(ticker).catch(() => []);
    if (searchResults.length > 0) {
      ticker = searchResults[0]!.symbol;
      [scoring, quote, swing] = await Promise.all([
        computeScoring(ticker).catch(() => null),
        getProvider().getQuote(ticker).catch(() => null),
        getSwingAnalysis(ticker).catch(() => null),
      ]);
    }
    if (!scoring && !quote) {
      return { text: `I couldn't find data for "${entities.ticker}". Please use the NSE/BSE ticker symbol.`, suggestions: ["Bought RELIANCE at 2800"] };
    }
  }

  const ltp = quote?.ltp ?? 0;
  const parts: string[] = [`**${ticker} — Buy Analysis**`];

  if (buyPrice && ltp > 0) {
    const pnlPct = ((ltp - buyPrice) / buyPrice) * 100;
    const pnlLabel = pnlPct >= 0 ? "profit" : "loss";
    parts.push(`You bought at ₹${buyPrice.toLocaleString("en-IN")} → Current price: ₹${ltp.toLocaleString("en-IN")} (**${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}% ${pnlLabel}**)`);
  } else if (ltp > 0) {
    parts.push(`Current price: ₹${ltp.toLocaleString("en-IN")}`);
  }

  // Entry quality assessment
  parts.push("");
  if (buyPrice && swing) {
    const supports = swing.key_levels.filter((l: any) => l.type === "support");
    const resistances = swing.key_levels.filter((l: any) => l.type === "resistance");
    const nearestSupport = supports.length > 0 ? supports[0]!.price : null;
    const nearestResistance = resistances.length > 0 ? resistances[0]!.price : null;

    let entryVerdict: string;
    const reasons: string[] = [];

    if (nearestSupport && buyPrice <= nearestSupport * 1.02) {
      reasons.push("bought near support level — good entry zone");
    } else if (nearestResistance && buyPrice >= nearestResistance * 0.98) {
      reasons.push("bought near resistance — risky entry, may face selling pressure");
    }

    if (swing.trend.structure === "uptrend" && buyPrice <= ltp) {
      reasons.push("bought in an uptrend — trend is your friend");
    } else if (swing.trend.structure === "downtrend") {
      reasons.push("bought in a downtrend — catching a falling knife, higher risk");
    }

    if (scoring) {
      if (scoring.horizons.medium.call === "Buy" && scoring.horizons.medium.combined_score >= 60) {
        reasons.push(`scoring engine rates it Buy (${scoring.horizons.medium.combined_score}/100) — fundamentals support the trade`);
      } else if (scoring.horizons.medium.call === "Sell") {
        reasons.push(`scoring engine rates it Sell (${scoring.horizons.medium.combined_score}/100) — fundamentals don't support holding`);
      }
    }

    const positiveReasons = reasons.filter(r => r.includes("good") || r.includes("uptrend") || r.includes("Buy") || r.includes("friend"));
    const negativeReasons = reasons.filter(r => r.includes("risk") || r.includes("resistance") || r.includes("Sell") || r.includes("falling"));

    if (positiveReasons.length > negativeReasons.length) {
      entryVerdict = "GOOD ENTRY";
    } else if (negativeReasons.length > positiveReasons.length) {
      entryVerdict = "RISKY ENTRY";
    } else {
      entryVerdict = "NEUTRAL ENTRY";
    }

    parts.push(`**Entry Quality: ${entryVerdict}**`);
    for (const r of reasons) parts.push(`- ${r}`);
  }

  // Price targets / projection
  parts.push("");
  parts.push("**Where can it go?**");

  if (swing) {
    const resistances = swing.key_levels.filter((l: any) => l.type === "resistance").sort((a: any, b: any) => a.price - b.price);
    const supports = swing.key_levels.filter((l: any) => l.type === "support").sort((a: any, b: any) => b.price - a.price);

    if (resistances.length > 0) {
      parts.push(`- **Upside targets:** ${resistances.slice(0, 3).map((r: any) => `₹${r.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })} (${r.strength})`).join(" → ")}`);
    }
    if (supports.length > 0) {
      parts.push(`- **Downside risk:** ${supports.slice(0, 2).map((s: any) => `₹${s.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })} (${s.strength})`).join(" → ")}`);
    }

    if (buyPrice && supports.length > 0 && resistances.length > 0) {
      const stopLoss = supports[0]!.price;
      const target = resistances[0]!.price;
      const riskPct = ((buyPrice - stopLoss) / buyPrice * 100).toFixed(1);
      const rewardPct = ((target - buyPrice) / buyPrice * 100).toFixed(1);
      parts.push(`- **Stop loss suggestion:** ₹${stopLoss.toLocaleString("en-IN", { maximumFractionDigits: 2 })} (${riskPct}% risk)`);
      parts.push(`- **First target:** ₹${target.toLocaleString("en-IN", { maximumFractionDigits: 2 })} (${rewardPct}% reward)`);
    }
  }

  // Holding advice
  parts.push("");
  if (scoring) {
    const short = scoring.horizons.short;
    const medium = scoring.horizons.medium;
    if (short.call === "Sell" || medium.call === "Sell") {
      parts.push(`**Holding Advice:** Consider exiting — ${short.call === "Sell" ? "short-term" : "medium-term"} outlook is Sell (score: ${short.call === "Sell" ? short.combined_score : medium.combined_score}/100)`);
    } else if (short.call === "Buy" && medium.call === "Buy") {
      parts.push(`**Holding Advice:** Hold with confidence — both short and medium term outlook is Buy`);
    } else {
      parts.push(`**Holding Advice:** Hold for now — short-term: ${short.call} (${short.combined_score}), medium-term: ${medium.call} (${medium.combined_score})`);
    }
  }

  if (scoring?.sentiment_headlines.length) {
    parts.push("");
    parts.push(`**Recent News:** ${scoring.details.sentiment_label}`);
    for (const h of scoring.sentiment_headlines.slice(0, 3)) {
      const icon = h.sentiment === "positive" ? "+" : h.sentiment === "negative" ? "-" : "~";
      parts.push(`  [${icon}] ${h.title}`);
    }
  }

  return {
    text: parts.join("\n"),
    data: { ticker, buy_price: buyPrice, current_price: ltp, call: scoring?.horizons.medium.call },
    suggestions: [`${ticker} full analysis`, `${ticker} exit plan`, `Compare ${ticker} with peers`],
  };
}

async function handleStockComparison(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  const a = entities.ticker_a ?? entities.ticker;
  const b = entities.ticker_b;
  if (!a || !b) return { text: "Please specify two tickers to compare, e.g. 'Compare TCS and INFY'." };

  const [recA, recB] = await Promise.all([
    getRecommendation(a).catch(() => null),
    getRecommendation(b).catch(() => null),
  ]);

  const parts = [`**${a} vs ${b}**\n`];
  const row = (label: string, valA: string, valB: string) => `| ${label} | ${valA} | ${valB} |`;

  parts.push(`| Metric | ${a} | ${b} |`);
  parts.push(`|--------|------|------|`);
  parts.push(row("Call", recA?.call ?? "N/A", recB?.call ?? "N/A"));
  parts.push(row("Score", recA ? `${recA.combined_score}` : "N/A", recB ? `${recB.combined_score}` : "N/A"));
  parts.push(row("Confidence", recA ? `${recA.confidence}%` : "N/A", recB ? `${recB.confidence}%` : "N/A"));
  parts.push(row("Technical", recA?.technical_score != null ? `${recA.technical_score}` : "N/A", recB?.technical_score != null ? `${recB.technical_score}` : "N/A"));

  const winner = (recA?.combined_score ?? 0) > (recB?.combined_score ?? 0) ? a : b;
  parts.push(`\n**${winner}** scores higher overall.`);

  return {
    text: parts.join("\n"),
    data: { ticker_a: a, ticker_b: b },
    suggestions: [`Analyse ${a}`, `Analyse ${b}`, `${a} earnings`],
  };
}

async function handleExplainRec(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  const ticker = entities.ticker;
  if (!ticker) return { text: "Which stock's recommendation should I explain? Mention a ticker." };

  const scoring = await computeScoring(ticker).catch(() => null);
  if (!scoring) return { text: `Could not compute scoring for ${ticker}.` };

  const medium = scoring.horizons.medium;
  const factors = scoring.factors;
  const parts = [
    `**Why ${ticker} is rated ${medium.call}** (Score: ${medium.combined_score}/100)`,
    "",
    `**Factor Breakdown:**`,
    `- Technical: ${factors.technical.score}/100 ${factors.technical.available ? "" : "(unavailable)"}`,
    `- Fundamental: ${factors.fundamental.score}/100`,
    `- Valuation: ${factors.valuation.score}/100`,
    `- Sentiment: ${factors.sentiment.score}/100`,
    `- Risk: ${factors.risk.score}/100`,
    "",
    `**Key Strengths:** ${factors.technical.strengths.slice(0, 2).concat(factors.fundamental.strengths.slice(0, 2)).join("; ") || "None identified"}`,
    `**Key Concerns:** ${factors.technical.weaknesses.slice(0, 2).concat(factors.fundamental.weaknesses.slice(0, 2)).join("; ") || "None identified"}`,
  ];

  if (scoring.sentiment_headlines.length > 0) {
    parts.push("");
    parts.push(`**News Sentiment:** ${scoring.details.sentiment_label} (${scoring.details.news_count} articles)`);
    for (const h of scoring.sentiment_headlines.slice(0, 5)) {
      const icon = h.sentiment === "positive" ? "+" : h.sentiment === "negative" ? "-" : "~";
      parts.push(`  [${icon}] ${h.title}`);
    }
  }

  parts.push(
    "",
    `Confidence: ${medium.confidence}% | Data Quality: ${scoring.data_quality}%`,
    scoring.reasoning,
  );

  return {
    text: parts.join("\n"),
    data: { ticker, call: medium.call, score: medium.combined_score },
    suggestions: [`${ticker} earnings`, `Compare ${ticker} with peers`, "Portfolio risk analysis"],
  };
}

async function handleRisk(): Promise<HandlerResult> {
  const [snapshot, { holdings }] = await Promise.all([fetchPortfolioSnapshot(), buildHoldingInsights()]);
  if (!snapshot) return { text: "No portfolio data available." };

  const risk = analyzeRisk(snapshot, holdings);
  const highRisk = holdings.filter(h => h.recommendation === "Sell" || h.concerns.length >= 2);

  const parts = [
    `**Portfolio Risk Assessment**: ${risk.risk_rating}`,
    `Risk Score: ${risk.risk_score} | Volatility: ${risk.volatility_pct?.toFixed(1) ?? "N/A"}%`,
    `Max Drawdown: ${risk.max_drawdown_pct?.toFixed(1) ?? "N/A"}% | Top 3 Concentration: ${risk.top3_concentration_pct.toFixed(0)}%`,
    "",
    risk.explanation,
  ];

  if (highRisk.length > 0) {
    parts.push(`\n**Holdings Adding Risk:** ${highRisk.map(h => `${h.ticker} (${h.concerns.join(", ")})`).join("; ")}`);
  }

  return {
    text: parts.join("\n"),
    suggestions: ["Run stress test", "Show diversification", "Rebalance suggestions"],
  };
}

async function handleSector(): Promise<HandlerResult> {
  const report = await generateSectorRotation().catch(() => null);
  if (!report) return { text: "Could not generate sector analysis." };

  const parts = [
    `**Sector Rotation** — Market Phase: ${report.market_phase.toUpperCase()}`,
    "",
    `**Leaders:** ${report.leadership.leaders.map(s => `${s.sector} (#${s.rank})`).join(", ")}`,
    `**Laggards:** ${report.leadership.laggards.map(s => `${s.sector} (#${s.rank})`).join(", ")}`,
    `**Strengthening:** ${report.leadership.improving.join(", ") || "None"}`,
    `**Weakening:** ${report.leadership.deteriorating.join(", ") || "None"}`,
  ];

  if (report.rotation_signals.length > 0) {
    parts.push(`\n**Rotation:** ${report.rotation_signals.slice(0, 2).map(r => `${r.from_sector} → ${r.to_sector} (${r.confidence}%)`).join("; ")}`);
  }

  return {
    text: parts.join("\n"),
    suggestions: ["Show sector heatmap", "Which sectors are bullish?", "Portfolio sector exposure"],
  };
}

async function handleMacro(): Promise<HandlerResult> {
  const { generateEconomicDashboard } = await import("../economic");
  const dashboard = await generateEconomicDashboard().catch(() => null);
  if (!dashboard) return { text: "Could not fetch macro data." };

  const parts = [
    `**Macro Outlook**: ${dashboard.summary.overall_outlook.toUpperCase()} (${dashboard.summary.confidence}% conf)`,
    `**Key Themes:** ${dashboard.summary.key_themes.join(", ")}`,
  ];
  if (dashboard.summary.risks.length > 0) parts.push(`**Risks:** ${dashboard.summary.risks.join("; ")}`);
  if (dashboard.summary.opportunities.length > 0) parts.push(`**Opportunities:** ${dashboard.summary.opportunities.join("; ")}`);

  const nifty = dashboard.indicators.find(i => i.name === "NIFTY 50");
  if (nifty) parts.push(`\nNIFTY 50: ${nifty.value.toLocaleString("en-IN")} (${nifty.change_pct! >= 0 ? "+" : ""}${nifty.change_pct!.toFixed(2)}%)`);

  return {
    text: parts.join("\n"),
    suggestions: ["How does macro affect my portfolio?", "Sector rotation", "Interest rate impact"],
  };
}

async function handleOpportunities(): Promise<HandlerResult> {
  const { holdings } = await buildHoldingInsights();
  const buys = holdings.filter(h => h.recommendation === "Buy" && h.recommendation_score >= 60)
    .sort((a, b) => b.recommendation_score - a.recommendation_score);

  const parts = [`**Top Opportunities in Portfolio** (${buys.length} Buy-rated)`];
  for (const h of buys.slice(0, 5)) {
    parts.push(`- **${h.ticker}** — Score: ${h.recommendation_score}, P&L: ${(h.pnl_pct ?? 0) >= 0 ? "+" : ""}${(h.pnl_pct ?? 0).toFixed(1)}%`);
  }
  if (buys.length === 0) parts.push("No strong Buy signals in current holdings.");

  return {
    text: parts.join("\n"),
    suggestions: ["Run stock screener", "What should I research?", "Sector leaders"],
  };
}

async function handleAlerts(): Promise<HandlerResult> {
  const result = await generateSmartAlerts().catch(() => null);
  if (!result || result.alerts.length === 0) return { text: "No active smart alerts at this time.", suggestions: ["Portfolio analysis", "Risk check"] };

  const parts = [`**Smart Alerts** — ${result.summary.total} total (${result.summary.critical_count} critical)`];
  for (const a of result.alerts.slice(0, 5)) {
    parts.push(`- [${a.priority.toUpperCase()}] ${a.title}`);
    parts.push(`  ${a.suggested_action}`);
  }
  if (result.alerts.length > 5) parts.push(`\n...and ${result.alerts.length - 5} more alerts.`);

  return {
    text: parts.join("\n"),
    suggestions: ["Show critical alerts only", "Risk analysis", "Portfolio review"],
  };
}

async function handleResearch(): Promise<HandlerResult> {
  const { searchNotes } = await import("../research-notebook");
  const notes = await searchNotes({ limit: 5 });
  if (notes.length === 0) return { text: "No research notes found. Create notes in the Research Notebook.", suggestions: ["Open Research Notebook"] };

  const parts = [`**Recent Research Notes** (${notes.length})`];
  for (const n of notes) {
    parts.push(`- **${n.title}** [${n.category}] — ${n.updated_at.split("T")[0]}`);
  }
  return { text: parts.join("\n"), suggestions: ["Create a new note", "Portfolio analysis"] };
}

async function handleDiversification(): Promise<HandlerResult> {
  const { generateCorrelationReport } = await import("../correlation");
  const report = await generateCorrelationReport().catch(() => null);
  if (!report) return { text: "Could not generate correlation analysis. Ensure you have multiple holdings." };

  const parts = [
    `**Diversification Score**: ${report.diversification.score}/100 (${report.diversification.rating})`,
    `Average Correlation: ${report.diversification.avg_correlation.toFixed(3)}`,
    report.diversification.explanation,
  ];

  if (report.risk_clusters.length > 0) {
    parts.push(`\n**Risk Clusters** (correlated groups):`);
    report.risk_clusters.forEach((c, i) => parts.push(`  ${i + 1}. ${c.join(", ")}`));
  }

  return {
    text: parts.join("\n"),
    suggestions: ["Rebalance suggestions", "Correlation matrix", "Risk analysis"],
  };
}

async function handleEarnings(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  const ticker = entities.ticker;
  if (!ticker) return { text: "Which stock's earnings should I analyse? Mention a ticker.", suggestions: ["RELIANCE earnings", "TCS earnings"] };

  const report = await generateEarningsReport(ticker).catch(() => null);
  if (!report) return { text: `Could not fetch earnings data for ${ticker}.` };

  const parts = [
    `**${ticker} Earnings** — Quality: ${report.quality.rating} (${report.quality.score}/100)`,
    report.summary,
  ];
  if (report.positive_signals.length > 0) parts.push(`\n**Positive:** ${report.positive_signals.slice(0, 3).map(s => s.message).join("; ")}`);
  if (report.negative_signals.length > 0) parts.push(`**Negative:** ${report.negative_signals.slice(0, 3).map(s => s.message).join("; ")}`);
  parts.push(`\nImpact on recommendation: ${report.impact.recommendation_alignment}`);

  return {
    text: parts.join("\n"),
    data: { ticker, quality: report.quality.score, alignment: report.impact.recommendation_alignment },
    suggestions: [`Explain ${ticker} recommendation`, `Compare ${ticker} peers`, "Portfolio review"],
  };
}

async function handleWatchlist(): Promise<HandlerResult> {
  const { getWatchlistAnalysis } = await import("../watchlist-manager");
  const result = await getWatchlistAnalysis().catch(() => null);
  if (!result || result.stocks.length === 0) return { text: "No watchlist stocks found. Add stocks to your watchlist to get AI analysis.", suggestions: ["Open Watchlist Manager"] };

  const parts = [
    `**Watchlist Summary** — ${result.summary.total} stocks | Health: ${result.summary.health.score}/100`,
    `Buy: ${result.summary.buy_rated} | Sell: ${result.summary.sell_rated} | Hold: ${result.summary.hold_rated}`,
    `Avg Score: ${result.summary.avg_score.toFixed(0)}`,
  ];
  if (result.summary.top_opportunities.length > 0) parts.push(`\n**Opportunities:** ${result.summary.top_opportunities.join(", ")}`);
  if (result.summary.top_risks.length > 0) parts.push(`**Risks:** ${result.summary.top_risks.join(", ")}`);

  return { text: parts.join("\n"), suggestions: ["Open Watchlist Manager", "Portfolio analysis", "Run screener"] };
}

async function handleJournal(): Promise<HandlerResult> {
  const { generateSummary } = await import("../investment-journal");
  const summary = await generateSummary().catch(() => null);
  if (!summary) return { text: "No journal entries found. Start writing in the Investment Journal.", suggestions: ["Open Investment Journal"] };

  const parts = [
    `**Journal Summary** — ${summary.total_entries} entries (${summary.entries_this_month} this month)`,
    `Average Confidence: ${summary.avg_confidence}%`,
  ];
  if (summary.behavior_insights.length > 0) parts.push(`\n**Insights:** ${summary.behavior_insights.join("; ")}`);
  if (summary.common_mistakes.length > 0) parts.push(`**Common Mistakes:** ${summary.common_mistakes.slice(0, 3).map(m => m.mistake).join("; ")}`);
  if (summary.common_lessons.length > 0) parts.push(`**Key Lessons:** ${summary.common_lessons.slice(0, 3).map(l => l.lesson).join("; ")}`);

  return { text: parts.join("\n"), suggestions: ["Open Investment Journal", "Portfolio review"] };
}

async function handleDividend(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  const ticker = entities.ticker;
  if (ticker) {
    const { analyzeDividend } = await import("../dividend-intelligence");
    const analysis = await analyzeDividend(ticker).catch(() => null);
    if (!analysis) return { text: `Could not analyse dividends for ${ticker}.` };

    const parts = [
      `**${ticker} Dividend Analysis**`,
      `Yield: ${analysis.dividend_yield.toFixed(2)}% | Payout: ${analysis.payout_ratio.toFixed(0)}%`,
      `Consistency: ${analysis.consistency_score}/100 | Sustainability: ${analysis.sustainability_score}/100`,
      `Growth Rating: ${analysis.growth_rating}`,
      analysis.ai_summary,
    ];
    return { text: parts.join("\n"), suggestions: ["My dividend income", "Screen dividend stocks", `Analyse ${ticker}`] };
  }

  const { analyzePortfolioDividends } = await import("../dividend-intelligence");
  const portfolio = await analyzePortfolioDividends().catch(() => null);
  if (!portfolio) return { text: "Could not analyse portfolio dividends. Ensure you have holdings.", suggestions: ["Add holdings"] };

  const parts = [
    `**Portfolio Dividend Income**`,
    `Annual: ₹${portfolio.total_annual_income.toLocaleString("en-IN")} | Monthly: ₹${portfolio.monthly_income_estimate.toLocaleString("en-IN")}`,
    `Yield: ${portfolio.portfolio_yield.toFixed(1)}%`,
    portfolio.ai_summary,
  ];
  return { text: parts.join("\n"), suggestions: ["Screen dividend stocks", "Portfolio analysis"] };
}

async function handleInsider(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  const ticker = entities.ticker;
  if (!ticker) return { text: "Which stock's insider activity should I check? Mention a ticker.", suggestions: ["Insider activity RELIANCE", "Promoter holding TCS"] };

  const { analyzeInsiderActivity } = await import("../insider-activity");
  const analysis = await analyzeInsiderActivity(ticker).catch(() => null);
  if (!analysis) return { text: `Could not fetch insider data for ${ticker}.` };

  const parts = [
    `**${ticker} Insider Activity**`,
    analysis.ai_summary,
    `\nPromoter Pledge: ${analysis.pledge_data.promoter_pledge_pct.toFixed(1)}% (${analysis.pledge_data.risk_level} risk)`,
  ];
  if (analysis.signals.length > 0) {
    parts.push(`\n**Signals:**`);
    for (const s of analysis.signals.slice(0, 4)) parts.push(`- [${s.type}] ${s.message}`);
  }
  parts.push(`\nConfidence Impact: ${analysis.confidence_impact}`);

  return { text: parts.join("\n"), suggestions: [`Analyse ${ticker}`, `${ticker} recommendation`, "Portfolio review"] };
}

async function handleIPO(): Promise<HandlerResult> {
  const { getIPODashboard } = await import("../ipo-intelligence");
  const dashboard = await getIPODashboard().catch(() => null);
  if (!dashboard) return { text: "No IPO data available. Add IPOs in the IPO Intelligence page.", suggestions: ["Open IPO Intelligence"] };

  const parts = [`**IPO Dashboard**`];
  if (dashboard.open.length > 0) parts.push(`Open: ${dashboard.open.map(i => i.company_name).join(", ")}`);
  if (dashboard.upcoming.length > 0) parts.push(`Upcoming: ${dashboard.upcoming.map(i => i.company_name).join(", ")}`);
  parts.push(`\nYTD: ${dashboard.performance_stats.total_listed_ytd} listed | Avg listing gain: ${dashboard.performance_stats.avg_listing_gain.toFixed(1)}% | ${dashboard.performance_stats.positive_listings_pct.toFixed(0)}% positive`);

  return { text: parts.join("\n"), suggestions: ["Open IPO Intelligence", "Upcoming IPOs"] };
}

async function handleMultiAgent(_q: string, entities: Record<string, string>): Promise<HandlerResult> {
  const ticker = entities.ticker;
  if (!ticker) return { text: "Which stock should I run multi-agent analysis on? Mention a ticker.", suggestions: ["Full analysis RELIANCE", "Run all agents on TCS"] };

  const { orchestrate } = await import("../multi-agent");
  const result = await orchestrate({ ticker }).catch(() => null);
  if (!result) return { text: `Could not run multi-agent analysis for ${ticker}.` };

  const parts = [
    `**${ticker} Multi-Agent Consensus**`,
    `Signal: ${result.consensus_signal.toUpperCase()} | Action: ${result.recommended_action}`,
    `Score: ${result.consensus_score}/100 | Confidence: ${result.consensus_confidence}%`,
    `Agent Agreement: ${result.agent_agreement_pct}%`,
    "",
    result.final_reasoning,
  ];
  if (result.conflicts.length > 0) parts.push(`\n**Conflicts:** ${result.conflicts.map(c => c.disagreement).join("; ")}`);
  if (result.key_findings.length > 0) parts.push(`\n**Key Findings:** ${result.key_findings.slice(0, 5).join("; ")}`);

  return {
    text: parts.join("\n"),
    data: { ticker, consensus: result.consensus_signal, score: result.consensus_score },
    suggestions: [`Explain ${ticker} recommendation`, `${ticker} insider activity`, `${ticker} dividend`],
  };
}

async function handleGeneral(query: string): Promise<HandlerResult> {
  return {
    text: "I can help you with portfolio analysis, stock research, recommendations, risk assessment, sector analysis, and more. Try asking something specific!",
    suggestions: [
      "How is my portfolio doing?",
      "Which holdings are risky?",
      "Compare TCS and INFY",
      "Today's opportunities",
      "Sector rotation analysis",
      "Explain RELIANCE recommendation",
    ],
  };
}

function parseConversation(row: any): CopilotConversation {
  return {
    id: Number(row.id),
    title: row.title,
    messages: safeJson(row.messages, []),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function safeJson<T>(str: string, fallback: T): T {
  try { return JSON.parse(str); } catch { return fallback; }
}
