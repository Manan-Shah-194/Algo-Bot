import { all } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import {
  analyzeBehavior,
  calculateBehaviorScore,
  getTradeHistory,
  getScoreHistory,
} from "./behavior-tracker";
import type {
  TradeRecord,
  BehaviorAnalysis,
  BehaviorScores,
  DetectedPattern,
} from "./behavior-tracker";

// ── Types ───────────────────────────────────────────────────────────────────

export interface CoachingInsight {
  category: string;
  severity: "info" | "warning" | "critical";
  message: string;
  action: string;
  metric: string;
}

export interface TradeCoachingResult {
  ticker: string;
  proposedAction: "buy" | "sell";
  warning: string;
  historicalSuccessRate: number;
  relevantTrades: number;
  recommendation: "proceed" | "caution" | "reconsider";
  details: string[];
}

export interface MonthlyReport {
  month: string;
  scoreTrend: { date: string; overall: number; discipline: number; fomo: number; patience: number; lossAversion: number }[];
  improvements: string[];
  successStories: string[];
  keyMetrics: { label: string; value: string; change?: string }[];
  summary: string;
}

export interface SimilarTradesResult {
  ticker: string;
  action: string;
  successRate: number;
  avgReturn: number;
  totalSimilar: number;
  exampleTrades: {
    ticker: string;
    entryDate: string;
    exitDate: string;
    returnPct: number;
    outcome: string;
    reason: string;
  }[];
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ── 1. Generate Coaching Insights ───────────────────────────────────────────

export async function generateCoachingInsights(): Promise<CoachingInsight[]> {
  const analysis = await analyzeBehavior();
  const scores = calculateBehaviorScore(analysis);
  const insights: CoachingInsight[] = [];

  if (analysis.totalTrades === 0) {
    insights.push({
      category: "Getting Started",
      severity: "info",
      message: "No trades recorded yet. Start logging your trades to receive personalized coaching.",
      action: "Log your first trade to begin tracking your behavior patterns.",
      metric: "0 trades",
    });
    return insights;
  }

  // Win/loss ratio analysis
  if (analysis.avgWinReturn > 0 && analysis.avgLossReturn < 0) {
    const winLossRatio = Math.abs(analysis.avgWinReturn / analysis.avgLossReturn);
    if (winLossRatio < 1.5) {
      insights.push({
        category: "Risk/Reward",
        severity: "warning",
        message: `Your average winner (+${analysis.avgWinReturn}%) is only ${round2(winLossRatio)}x your average loser (${analysis.avgLossReturn}%). Aim for at least 2:1.`,
        action: "Set profit targets at 2x your stop-loss distance before entering trades.",
        metric: `${round2(winLossRatio)}:1 win/loss ratio`,
      });
    } else if (winLossRatio >= 2) {
      insights.push({
        category: "Risk/Reward",
        severity: "info",
        message: `Good risk/reward: your winners (+${analysis.avgWinReturn}%) are ${round2(winLossRatio)}x your losers (${analysis.avgLossReturn}%).`,
        action: "Maintain this discipline. Consider if you can let winners run even longer.",
        metric: `${round2(winLossRatio)}:1 win/loss ratio`,
      });
    }
  }

  // Pattern-specific coaching
  for (const pattern of analysis.patterns) {
    if (!pattern.detected) continue;

    switch (pattern.name) {
      case "Overtrading":
        insights.push({
          category: "Overtrading",
          severity: pattern.severity === "severe" ? "critical" : "warning",
          message: `You're averaging ${analysis.tradesPerMonth} trades/month. High-frequency trading erodes returns through fees and emotional decisions.`,
          action: "Set a weekly trade limit (max 2-3). Write down your thesis before every trade and wait 24 hours.",
          metric: `${analysis.tradesPerMonth} trades/month`,
        });
        break;

      case "FOMO Buying":
        insights.push({
          category: "FOMO",
          severity: pattern.severity === "severe" ? "critical" : "warning",
          message: `${pattern.evidence}. Chasing momentum often means buying near the top.`,
          action: "When you feel FOMO, add it to your watchlist instead. If the thesis is valid, wait for a pullback to enter.",
          metric: pattern.evidence,
        });
        break;

      case "Panic Selling":
        insights.push({
          category: "Panic Selling",
          severity: pattern.severity === "severe" ? "critical" : "warning",
          message: `${pattern.evidence}. Pre-set stop-losses remove emotion from exits.`,
          action: "Define your stop-loss BEFORE entering. If a stock hits your stop, sell. If it hasn't, don't panic — volatility is normal.",
          metric: pattern.evidence,
        });
        break;

      case "Loss Aversion":
        insights.push({
          category: "Loss Aversion",
          severity: pattern.severity === "severe" ? "critical" : "warning",
          message: `${pattern.evidence}. Holding losers ties up capital that could be deployed profitably.`,
          action: "Review all losing positions monthly. Ask: 'Would I buy this today at this price?' If no, sell.",
          metric: pattern.evidence,
        });
        break;

      case "Disposition Effect":
        insights.push({
          category: "Disposition Effect",
          severity: "warning",
          message: `${pattern.evidence}. You're cutting winners short and letting losers run — the exact opposite of profitable trading.`,
          action: "Use trailing stop-losses on winners instead of fixed targets. Let the trend decide when to exit, not your fear of giving back profits.",
          metric: pattern.evidence,
        });
        break;

      case "Revenge Trading":
        insights.push({
          category: "Revenge Trading",
          severity: pattern.severity === "severe" ? "critical" : "warning",
          message: `${pattern.evidence}. Re-entering a stock right after a loss is emotional, not analytical.`,
          action: "After a loss, impose a 2-week cooling period on that ticker. Only re-enter with a new, written thesis.",
          metric: pattern.evidence,
        });
        break;
    }
  }

  // Win rate coaching
  if (analysis.winRate < 45 && analysis.totalTrades >= 10) {
    insights.push({
      category: "Win Rate",
      severity: "critical",
      message: `Your win rate is ${analysis.winRate}% across ${analysis.totalTrades} trades. This suggests systematic issues in stock selection or timing.`,
      action: "Review your entry criteria. Paper-trade your next 10 ideas before committing capital.",
      metric: `${analysis.winRate}% win rate`,
    });
  }

  // Holding period coaching
  if (analysis.avgHoldingDays < 7 && analysis.totalTrades >= 5) {
    insights.push({
      category: "Short Holding",
      severity: "warning",
      message: `Average hold is just ${analysis.avgHoldingDays} days. Very short holds increase transaction costs and reduce the odds of capturing full moves.`,
      action: "Shift to swing/positional trades (2-8 weeks). Short-term noise makes it harder to be right.",
      metric: `${analysis.avgHoldingDays} avg days`,
    });
  }

  // Streak coaching
  if (analysis.currentStreak.type === "loss" && analysis.currentStreak.count >= 3) {
    insights.push({
      category: "Losing Streak",
      severity: "critical",
      message: `You're on a ${analysis.currentStreak.count}-trade losing streak. This is when emotional decisions spike.`,
      action: "Take a break from trading for 1 week. Review your last 5 trades to find what changed. Reduce position sizes by 50% when you return.",
      metric: `${analysis.currentStreak.count} consecutive losses`,
    });
  }

  // Reason effectiveness
  if (analysis.topReasons.length >= 2) {
    const best = analysis.topReasons.reduce((a, b) => a.winRate > b.winRate ? a : b);
    const worst = analysis.topReasons.reduce((a, b) => a.winRate < b.winRate ? a : b);
    if (best.count >= 3 && worst.count >= 3 && best.winRate - worst.winRate > 20) {
      insights.push({
        category: "Strategy Selection",
        severity: "info",
        message: `"${best.reason}" trades win ${best.winRate}% of the time, but "${worst.reason}" trades only win ${worst.winRate}%. Lean into what works.`,
        action: `Do more "${best.reason}" trades and fewer "${worst.reason}" trades.`,
        metric: `${best.winRate}% vs ${worst.winRate}% win rate by reason`,
      });
    }
  }

  // Sort by severity
  const order = { critical: 0, warning: 1, info: 2 };
  insights.sort((a, b) => order[a.severity] - order[b.severity]);

  return insights.slice(0, 8);
}

// ── 2. Coach on Trade (Pre-Trade Warning) ───────────────────────────────────

export async function coachOnTrade(
  ticker: string,
  action: "buy" | "sell"
): Promise<TradeCoachingResult> {
  await ensureTables();
  const upperTicker = ticker.toUpperCase();

  const tickerTrades = await getTradeHistory(upperTicker, 100);
  const allTrades = await getTradeHistory(undefined, 500);
  const analysis = await analyzeBehavior();

  const details: string[] = [];
  let warning = "";
  let successRate = 50;
  let recommendation: "proceed" | "caution" | "reconsider" = "proceed";

  // Ticker-specific history
  if (tickerTrades.length > 0) {
    const wins = tickerTrades.filter((t) => t.outcome === "win").length;
    const tickerWinRate = round2((wins / tickerTrades.length) * 100);
    const avgReturn = round2(
      tickerTrades.reduce((s, t) => s + t.return_pct, 0) / tickerTrades.length
    );

    if (action === "buy") {
      const buyTrades = tickerTrades.filter((t) => true); // all trades are buy-sell pairs
      successRate = tickerWinRate;

      if (tickerWinRate < 40 && tickerTrades.length >= 3) {
        warning = `You're buying ${upperTicker}. Your last ${tickerTrades.length} trades on this stock: ${wins} wins, ${tickerTrades.length - wins} losses (${tickerWinRate}% win rate, avg return ${avgReturn}%).`;
        recommendation = "reconsider";
      } else if (tickerTrades.length >= 2) {
        details.push(`Past ${upperTicker} trades: ${tickerWinRate}% win rate, avg return ${avgReturn}%`);
      }
    }

    if (action === "sell") {
      const lastTrade = tickerTrades[0];
      if (lastTrade && lastTrade.return_pct > 0) {
        // Check if user typically sells too early
        const disposition = analysis.patterns.find((p) => p.name === "Disposition Effect");
        if (disposition?.detected) {
          warning = `You're selling ${upperTicker} at a gain. You tend to cut winners short (${disposition.evidence}). Consider a trailing stop instead of a fixed exit.`;
          recommendation = "caution";
        }
      }
    }
  }

  // FOMO check for buys
  if (action === "buy") {
    const fomoPattern = analysis.patterns.find((p) => p.name === "FOMO Buying");
    if (fomoPattern?.detected) {
      const fomoTrades = allTrades.filter((t) =>
        ["fomo", "breakout", "momentum", "rally"].some((k) =>
          t.reason.toLowerCase().includes(k)
        )
      );
      const fomoLossRate = fomoTrades.length > 0
        ? round2((fomoTrades.filter((t) => t.outcome === "loss").length / fomoTrades.length) * 100)
        : 0;

      if (fomoLossRate > 50) {
        details.push(`Your FOMO/momentum trades lose ${fomoLossRate}% of the time. Is this a FOMO entry?`);
        if (!warning) {
          recommendation = "caution";
        }
      }
    }

    // Overtrading check
    const overtrading = analysis.patterns.find((p) => p.name === "Overtrading");
    if (overtrading?.detected) {
      details.push(`You've been overtrading (${analysis.tradesPerMonth} trades/month). Is this trade in your plan?`);
      if (recommendation === "proceed") recommendation = "caution";
    }

    // Losing streak check
    if (analysis.currentStreak.type === "loss" && analysis.currentStreak.count >= 3) {
      details.push(`You're on a ${analysis.currentStreak.count}-trade losing streak. Consider reducing position size.`);
      if (recommendation === "proceed") recommendation = "caution";
    }
  }

  // Panic sell check
  if (action === "sell") {
    const panicPattern = analysis.patterns.find((p) => p.name === "Panic Selling");
    if (panicPattern?.detected) {
      details.push(`You have a pattern of panic selling. Has this stock hit your pre-defined stop-loss, or are you reacting to fear?`);
      if (!warning) recommendation = "caution";
    }

    // Revenge selling check — selling right after buying
    if (tickerTrades.length > 0) {
      const lastBuy = tickerTrades.find((t) => true);
      if (lastBuy) {
        const daysSinceLast = Math.round(
          (Date.now() - new Date(lastBuy.exit_date).getTime()) / 86400000
        );
        if (daysSinceLast < 7 && lastBuy.outcome === "loss") {
          details.push(`You had a loss on ${upperTicker} just ${daysSinceLast} day(s) ago. This might be revenge trading.`);
          recommendation = "reconsider";
        }
      }
    }
  }

  if (!warning && details.length === 0) {
    warning = `No specific warnings for ${action === "buy" ? "buying" : "selling"} ${upperTicker}.`;
    if (tickerTrades.length === 0) {
      details.push(`First trade on ${upperTicker} — no historical data to compare.`);
    }
  }

  return {
    ticker: upperTicker,
    proposedAction: action,
    warning: warning || details[0] || "No warnings.",
    historicalSuccessRate: successRate,
    relevantTrades: tickerTrades.length,
    recommendation,
    details,
  };
}

// ── 3. Monthly Behavior Report ──────────────────────────────────────────────

export async function generateMonthlyBehaviorReport(): Promise<MonthlyReport> {
  await ensureTables();

  const now = new Date();
  const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthStart = `${monthStr}-01`;
  const monthEnd = `${monthStr}-31`;

  // This month's trades
  const monthTrades = await all<TradeRecord>(
    `SELECT * FROM behavior_trades
     WHERE exit_date >= ? AND exit_date <= ?
     ORDER BY exit_date ASC`,
    [monthStart, monthEnd]
  );

  // Previous month trades for comparison
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthStr = `${prevMonth.getFullYear()}-${String(prevMonth.getMonth() + 1).padStart(2, "0")}`;
  const prevTrades = await all<TradeRecord>(
    `SELECT * FROM behavior_trades
     WHERE exit_date >= ? AND exit_date <= ?`,
    [`${prevMonthStr}-01`, `${prevMonthStr}-31`]
  );

  // Score trend (last 90 days)
  const scoreHistory = await getScoreHistory(90);
  const scoreTrend = scoreHistory.map((s) => ({
    date: s.date,
    overall: s.overall_score,
    discipline: s.discipline_score,
    fomo: s.fomo_score,
    patience: s.patience_score,
    lossAversion: s.loss_aversion_score,
  })).reverse();

  // Current analysis
  const analysis = await analyzeBehavior();
  const scores = calculateBehaviorScore(analysis);

  // Identify improvements
  const improvements: string[] = [];
  const successStories: string[] = [];

  if (monthTrades.length > 0) {
    const monthWins = monthTrades.filter((t) => t.outcome === "win").length;
    const monthWinRate = round2((monthWins / monthTrades.length) * 100);
    const prevWinRate = prevTrades.length > 0
      ? round2((prevTrades.filter((t) => t.outcome === "win").length / prevTrades.length) * 100)
      : 0;

    // Win rate change
    if (prevTrades.length > 0 && monthWinRate > prevWinRate + 5) {
      successStories.push(
        `Win rate improved from ${prevWinRate}% to ${monthWinRate}% this month (+${round2(monthWinRate - prevWinRate)}%).`
      );
    }

    // Holding period comparison
    const monthAvgHold = monthTrades.reduce((s, t) => s + t.holding_days, 0) / monthTrades.length;
    const prevAvgHold = prevTrades.length > 0
      ? prevTrades.reduce((s, t) => s + t.holding_days, 0) / prevTrades.length
      : 0;

    if (prevAvgHold > 0 && monthAvgHold > prevAvgHold * 1.2) {
      successStories.push(
        `You held positions ${round2(((monthAvgHold - prevAvgHold) / prevAvgHold) * 100)}% longer this month (${round2(monthAvgHold)} vs ${round2(prevAvgHold)} days). Patience pays.`
      );
    }

    // Trade frequency
    if (prevTrades.length > 0 && monthTrades.length < prevTrades.length * 0.7) {
      successStories.push(
        `Reduced trading frequency from ${prevTrades.length} to ${monthTrades.length} trades. Less overtrading.`
      );
    }

    // P&L stories
    const monthPnL = monthTrades.reduce((s, t) => s + t.pnl, 0);
    const bestTrade = monthTrades.reduce((best, t) => t.pnl > best.pnl ? t : best, monthTrades[0]);
    if (bestTrade.pnl > 0) {
      successStories.push(
        `Best trade: ${bestTrade.ticker} +${bestTrade.return_pct}% (₹${round2(bestTrade.pnl)} profit, held ${bestTrade.holding_days} days).`
      );
    }
  }

  // Improvements needed (from detected patterns)
  for (const p of analysis.patterns) {
    if (!p.detected) continue;
    switch (p.name) {
      case "Overtrading":
        improvements.push(`Reduce trades to under 10/month. Current: ${analysis.tradesPerMonth}/month.`);
        break;
      case "FOMO Buying":
        improvements.push(`Avoid FOMO entries. Add to watchlist first, wait 24 hours before buying.`);
        break;
      case "Panic Selling":
        improvements.push(`Set stop-losses at entry. Only sell at predetermined levels, not on fear.`);
        break;
      case "Loss Aversion":
        improvements.push(`Cut losers faster. If you wouldn't buy it today, sell it. Don't hope for recovery.`);
        break;
      case "Disposition Effect":
        improvements.push(`Let winners run longer. Use trailing stops instead of fixed profit targets.`);
        break;
      case "Revenge Trading":
        improvements.push(`Impose a 2-week cooling period after a loss before re-entering the same stock.`);
        break;
    }
  }

  if (improvements.length === 0) {
    improvements.push("No major patterns detected — maintain current discipline.");
  }

  // Key metrics
  const keyMetrics: { label: string; value: string; change?: string }[] = [
    { label: "Trades This Month", value: String(monthTrades.length) },
    {
      label: "Win Rate",
      value: monthTrades.length > 0
        ? `${round2((monthTrades.filter((t) => t.outcome === "win").length / monthTrades.length) * 100)}%`
        : "N/A",
    },
    { label: "Overall Score", value: `${scores.overall_score}/100` },
    { label: "Discipline", value: `${scores.discipline_score}/100` },
  ];

  // Summary
  let summary: string;
  if (monthTrades.length === 0) {
    summary = "No trades this month. Review your watchlist and wait for high-conviction setups.";
  } else {
    const monthPnL = monthTrades.reduce((s, t) => s + t.pnl, 0);
    summary = `${monthTrades.length} trades this month. Net P&L: ₹${round2(monthPnL)}. ` +
      `Score: ${scores.overall_score}/100. ` +
      (improvements.length > 0 ? `Focus area: ${improvements[0]}` : "Keep it up.");
  }

  return {
    month: monthStr,
    scoreTrend,
    improvements: improvements.slice(0, 3),
    successStories: successStories.slice(0, 3),
    keyMetrics,
    summary,
  };
}

// ── 4. Similar Trades Outcome ───────────────────────────────────────────────

export async function getSimilarTradesOutcome(
  ticker: string,
  action: "buy" | "sell"
): Promise<SimilarTradesResult> {
  await ensureTables();
  const upperTicker = ticker.toUpperCase();

  // Find trades on same ticker
  const sameTicker = await getTradeHistory(upperTicker, 50);

  // Find trades on similar sectors/patterns (all trades as fallback)
  const allTrades = await getTradeHistory(undefined, 200);

  // Combine: prioritize same ticker, then all trades
  let relevantTrades: TradeRecord[];
  if (sameTicker.length >= 3) {
    relevantTrades = sameTicker;
  } else {
    relevantTrades = allTrades;
  }

  if (relevantTrades.length === 0) {
    return {
      ticker: upperTicker,
      action,
      successRate: 50,
      avgReturn: 0,
      totalSimilar: 0,
      exampleTrades: [],
    };
  }

  const wins = relevantTrades.filter((t) => t.outcome === "win").length;
  const successRate = round2((wins / relevantTrades.length) * 100);
  const avgReturn = round2(
    relevantTrades.reduce((s, t) => s + t.return_pct, 0) / relevantTrades.length
  );

  const exampleTrades = relevantTrades.slice(0, 5).map((t) => ({
    ticker: t.ticker,
    entryDate: t.entry_date,
    exitDate: t.exit_date,
    returnPct: t.return_pct,
    outcome: t.outcome,
    reason: t.reason,
  }));

  return {
    ticker: upperTicker,
    action,
    successRate,
    avgReturn,
    totalSimilar: relevantTrades.length,
    exampleTrades,
  };
}
