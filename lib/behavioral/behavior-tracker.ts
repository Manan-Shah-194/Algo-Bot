import { all, run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";

// ── Types ───────────────────────────────────────────────────────────────────

export interface TradeInput {
  ticker: string;
  entry_price: number;
  exit_price: number;
  entry_date: string;
  exit_date: string;
  quantity?: number;
  reason: string;
}

export interface TradeRecord {
  id: number;
  ticker: string;
  entry_price: number;
  exit_price: number;
  entry_date: string;
  exit_date: string;
  quantity: number;
  reason: string;
  pnl: number;
  return_pct: number;
  holding_days: number;
  outcome: "win" | "loss" | "breakeven";
  created_at: string;
}

export interface HoldingDistribution {
  "1-7d": number;
  "7-30d": number;
  "30-90d": number;
  "90d+": number;
}

export interface DetectedPattern {
  name: string;
  detected: boolean;
  description: string;
  severity: "none" | "mild" | "moderate" | "severe";
  evidence: string;
}

export interface BehaviorAnalysis {
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  avgWinReturn: number;
  avgLossReturn: number;
  avgHoldingDays: number;
  holdingDistribution: HoldingDistribution;
  profitFactor: number;
  largestWin: number;
  largestLoss: number;
  currentStreak: { type: "win" | "loss" | "none"; count: number };
  tradesPerMonth: number;
  patterns: DetectedPattern[];
  topReasons: { reason: string; count: number; winRate: number }[];
}

export interface BehaviorScores {
  discipline_score: number;
  fomo_score: number;
  patience_score: number;
  loss_aversion_score: number;
  overall_score: number;
}

export interface BehaviorReport {
  analysis: BehaviorAnalysis;
  scores: BehaviorScores;
  summary: string;
  generatedAt: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(b).getTime() - new Date(a).getTime()) / 86400000
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ── 1. Track Trade ──────────────────────────────────────────────────────────

export async function trackTrade(trade: TradeInput): Promise<{ ok: boolean; id?: number; error?: string }> {
  await ensureTables();

  const holdingDays = daysBetween(trade.entry_date, trade.exit_date);
  if (holdingDays < 0) {
    return { ok: false, error: "Exit date cannot be before entry date" };
  }

  const qty = trade.quantity ?? 1;
  const pnl = round2((trade.exit_price - trade.entry_price) * qty);
  const returnPct = trade.entry_price > 0
    ? round2(((trade.exit_price - trade.entry_price) / trade.entry_price) * 100)
    : 0;

  const outcome: "win" | "loss" | "breakeven" =
    pnl > 0 ? "win" : pnl < 0 ? "loss" : "breakeven";

  const rs = await run(
    `INSERT INTO behavior_trades
     (ticker, entry_price, exit_price, entry_date, exit_date, quantity, reason, pnl, return_pct, holding_days, outcome)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      trade.ticker.toUpperCase(),
      trade.entry_price,
      trade.exit_price,
      trade.entry_date,
      trade.exit_date,
      qty,
      trade.reason.trim(),
      pnl,
      returnPct,
      holdingDays,
      outcome,
    ]
  );

  return { ok: true, id: Number(rs.lastInsertRowid ?? 0) };
}

// ── 2. Analyze Behavior ─────────────────────────────────────────────────────

export async function analyzeBehavior(): Promise<BehaviorAnalysis> {
  await ensureTables();

  const trades = await all<TradeRecord>(
    "SELECT * FROM behavior_trades ORDER BY exit_date ASC, id ASC"
  );

  if (trades.length === 0) {
    return emptyAnalysis();
  }

  const wins = trades.filter((t) => t.outcome === "win");
  const losses = trades.filter((t) => t.outcome === "loss");
  const breakevens = trades.filter((t) => t.outcome === "breakeven");

  const winRate = round2((wins.length / trades.length) * 100);

  const avgWinReturn = wins.length > 0
    ? round2(wins.reduce((s, t) => s + t.return_pct, 0) / wins.length)
    : 0;
  const avgLossReturn = losses.length > 0
    ? round2(losses.reduce((s, t) => s + t.return_pct, 0) / losses.length)
    : 0;

  const avgHoldingDays = round2(
    trades.reduce((s, t) => s + t.holding_days, 0) / trades.length
  );

  // Holding distribution
  const holdingDistribution: HoldingDistribution = {
    "1-7d": trades.filter((t) => t.holding_days >= 1 && t.holding_days <= 7).length,
    "7-30d": trades.filter((t) => t.holding_days > 7 && t.holding_days <= 30).length,
    "30-90d": trades.filter((t) => t.holding_days > 30 && t.holding_days <= 90).length,
    "90d+": trades.filter((t) => t.holding_days > 90).length,
  };

  // Profit factor
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const profitFactor = grossLoss > 0 ? round2(grossProfit / grossLoss) : grossProfit > 0 ? Infinity : 0;

  const largestWin = wins.length > 0 ? Math.max(...wins.map((t) => t.return_pct)) : 0;
  const largestLoss = losses.length > 0 ? Math.min(...losses.map((t) => t.return_pct)) : 0;

  // Current streak
  let streakType: "win" | "loss" | "none" = "none";
  let streakCount = 0;
  for (let i = trades.length - 1; i >= 0; i--) {
    if (trades[i].outcome === "breakeven") continue;
    if (streakType === "none") {
      streakType = trades[i].outcome as "win" | "loss";
      streakCount = 1;
    } else if (trades[i].outcome === streakType) {
      streakCount++;
    } else {
      break;
    }
  }

  // Trades per month
  const firstDate = new Date(trades[0].exit_date);
  const lastDate = new Date(trades[trades.length - 1].exit_date);
  const monthsSpan = Math.max(1,
    (lastDate.getTime() - firstDate.getTime()) / (30 * 86400000)
  );
  const tradesPerMonth = round2(trades.length / monthsSpan);

  // Pattern detection
  const patterns = detectPatterns(trades, tradesPerMonth, avgHoldingDays, losses);

  // Top reasons
  const reasonMap = new Map<string, { count: number; wins: number }>();
  for (const t of trades) {
    const r = t.reason || "Unspecified";
    const entry = reasonMap.get(r) || { count: 0, wins: 0 };
    entry.count++;
    if (t.outcome === "win") entry.wins++;
    reasonMap.set(r, entry);
  }
  const topReasons = [...reasonMap.entries()]
    .map(([reason, { count, wins }]) => ({
      reason,
      count,
      winRate: round2((wins / count) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    breakevens: breakevens.length,
    winRate,
    avgWinReturn,
    avgLossReturn,
    avgHoldingDays,
    holdingDistribution,
    profitFactor,
    largestWin,
    largestLoss,
    currentStreak: { type: streakType, count: streakCount },
    tradesPerMonth,
    patterns,
    topReasons,
  };
}

// ── Pattern Detection ───────────────────────────────────────────────────────

function detectPatterns(
  trades: TradeRecord[],
  tradesPerMonth: number,
  avgHoldingDays: number,
  losses: TradeRecord[]
): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];

  // Overtrading: > 10 trades/month
  const overtradingSeverity =
    tradesPerMonth > 20 ? "severe" :
    tradesPerMonth > 15 ? "moderate" :
    tradesPerMonth > 10 ? "mild" : "none";
  patterns.push({
    name: "Overtrading",
    detected: tradesPerMonth > 10,
    description: "Excessive trading frequency reduces returns through fees and emotional decisions",
    severity: overtradingSeverity,
    evidence: `${tradesPerMonth} trades/month (threshold: 10)`,
  });

  // FOMO buying: entries after large positive moves
  // Approximate: if reason contains FOMO-like keywords or entry on high return_pct days
  const fomoKeywords = ["fomo", "breakout", "momentum", "rally", "fear of missing"];
  const fomoTrades = trades.filter((t) =>
    fomoKeywords.some((k) => t.reason.toLowerCase().includes(k))
  );
  const fomoRate = trades.length > 0 ? (fomoTrades.length / trades.length) * 100 : 0;
  const fomoWinRate = fomoTrades.length > 0
    ? (fomoTrades.filter((t) => t.outcome === "win").length / fomoTrades.length) * 100
    : 0;
  const fomoSeverity =
    fomoRate > 30 ? "severe" :
    fomoRate > 20 ? "moderate" :
    fomoRate > 10 ? "mild" : "none";
  patterns.push({
    name: "FOMO Buying",
    detected: fomoRate > 10,
    description: "Buying into momentum/breakouts driven by fear of missing out — often leads to buying at peaks",
    severity: fomoSeverity,
    evidence: `${round2(fomoRate)}% of trades FOMO-driven (${fomoTrades.length}/${trades.length}), win rate ${round2(fomoWinRate)}%`,
  });

  // Panic selling: exits with panic-like reasons or very short holding + loss
  const panicKeywords = ["panic", "fear", "crash", "stop loss", "cut loss", "scared"];
  const panicTrades = trades.filter((t) =>
    (panicKeywords.some((k) => t.reason.toLowerCase().includes(k))) ||
    (t.outcome === "loss" && t.holding_days <= 3 && t.return_pct < -3)
  );
  const panicRate = trades.length > 0 ? (panicTrades.length / trades.length) * 100 : 0;
  const panicSeverity =
    panicRate > 25 ? "severe" :
    panicRate > 15 ? "moderate" :
    panicRate > 8 ? "mild" : "none";
  patterns.push({
    name: "Panic Selling",
    detected: panicRate > 8,
    description: "Selling at losses within days due to fear — crystallizes temporary drawdowns into real losses",
    severity: panicSeverity,
    evidence: `${round2(panicRate)}% of trades panic-driven (${panicTrades.length}/${trades.length})`,
  });

  // Loss aversion: holding losers too long (avg holding for losses > 60 days)
  const avgLossHolding = losses.length > 0
    ? losses.reduce((s, t) => s + t.holding_days, 0) / losses.length
    : 0;
  const lossAversionSeverity =
    avgLossHolding > 120 ? "severe" :
    avgLossHolding > 90 ? "moderate" :
    avgLossHolding > 60 ? "mild" : "none";
  patterns.push({
    name: "Loss Aversion",
    detected: avgLossHolding > 60,
    description: "Holding losing positions too long hoping they'll recover — ties up capital and compounds losses",
    severity: lossAversionSeverity,
    evidence: `Avg losing trade held ${round2(avgLossHolding)} days (threshold: 60)`,
  });

  // Disposition effect: selling winners too early, holding losers too long
  const winTrades = trades.filter((t) => t.outcome === "win");
  const avgWinHolding = winTrades.length > 0
    ? winTrades.reduce((s, t) => s + t.holding_days, 0) / winTrades.length
    : 0;
  const dispositionDetected = avgWinHolding > 0 && avgLossHolding > 0 && avgLossHolding > avgWinHolding * 1.5;
  patterns.push({
    name: "Disposition Effect",
    detected: dispositionDetected,
    description: "Cutting winners short while letting losers run — the opposite of what maximizes returns",
    severity: dispositionDetected && avgLossHolding > avgWinHolding * 2 ? "severe" :
              dispositionDetected ? "moderate" : "none",
    evidence: `Avg winner held ${round2(avgWinHolding)}d vs avg loser held ${round2(avgLossHolding)}d`,
  });

  // Revenge trading: multiple trades on same ticker after a loss within 7 days
  let revengeTrades = 0;
  const sortedByDate = [...trades].sort((a, b) => a.exit_date.localeCompare(b.exit_date));
  for (let i = 1; i < sortedByDate.length; i++) {
    const prev = sortedByDate[i - 1];
    const curr = sortedByDate[i];
    if (
      prev.outcome === "loss" &&
      prev.ticker === curr.ticker &&
      daysBetween(prev.exit_date, curr.entry_date) <= 7
    ) {
      revengeTrades++;
    }
  }
  const revengeRate = trades.length > 1 ? (revengeTrades / (trades.length - 1)) * 100 : 0;
  patterns.push({
    name: "Revenge Trading",
    detected: revengeRate > 10,
    description: "Re-entering the same stock shortly after a loss to 'make it back' — emotional, not strategic",
    severity: revengeRate > 25 ? "severe" : revengeRate > 15 ? "moderate" : revengeRate > 10 ? "mild" : "none",
    evidence: `${revengeTrades} revenge trade(s) (${round2(revengeRate)}% of sequential trades)`,
  });

  return patterns;
}

// ── 3. Calculate Behavior Score ─────────────────────────────────────────────

export function calculateBehaviorScore(analysis: BehaviorAnalysis): BehaviorScores {
  let discipline = 50;
  let fomo = 100;
  let patience = 50;
  let lossAversion = 100;

  // Discipline: based on win rate and consistency
  if (analysis.winRate > 55) discipline += 15;
  else if (analysis.winRate > 50) discipline += 8;
  else if (analysis.winRate < 40) discipline -= 15;
  if (analysis.profitFactor > 1.5) discipline += 10;
  else if (analysis.profitFactor < 0.8) discipline -= 10;

  // Overtrading penalty
  const overtrading = analysis.patterns.find((p) => p.name === "Overtrading");
  if (overtrading?.detected) {
    discipline -= overtrading.severity === "severe" ? 20 : overtrading.severity === "moderate" ? 15 : 10;
  }

  // Revenge trading penalty
  const revenge = analysis.patterns.find((p) => p.name === "Revenge Trading");
  if (revenge?.detected) {
    discipline -= revenge.severity === "severe" ? 15 : 10;
  }

  // FOMO score (100 = no FOMO, lower = more FOMO)
  const fomoPattern = analysis.patterns.find((p) => p.name === "FOMO Buying");
  if (fomoPattern?.detected) {
    fomo -= fomoPattern.severity === "severe" ? 40 : fomoPattern.severity === "moderate" ? 25 : 15;
  }

  // Panic selling also reduces FOMO score (emotional trading)
  const panic = analysis.patterns.find((p) => p.name === "Panic Selling");
  if (panic?.detected) {
    fomo -= panic.severity === "severe" ? 30 : panic.severity === "moderate" ? 20 : 10;
  }

  // Patience: based on holding period
  if (analysis.avgHoldingDays > 90) patience += 25;
  else if (analysis.avgHoldingDays > 30) patience += 15;
  else if (analysis.avgHoldingDays > 14) patience += 5;
  else if (analysis.avgHoldingDays < 7) patience -= 15;

  // Bonus for long-term trades
  const longTermPct = (analysis.holdingDistribution["90d+"] / Math.max(1, analysis.totalTrades)) * 100;
  if (longTermPct > 40) patience += 10;

  // Loss aversion (100 = healthy, lower = avoidant)
  const la = analysis.patterns.find((p) => p.name === "Loss Aversion");
  if (la?.detected) {
    lossAversion -= la.severity === "severe" ? 35 : la.severity === "moderate" ? 25 : 15;
  }

  const disposition = analysis.patterns.find((p) => p.name === "Disposition Effect");
  if (disposition?.detected) {
    lossAversion -= disposition.severity === "severe" ? 25 : 15;
  }

  // Clamp all scores 0-100
  discipline = Math.max(0, Math.min(100, discipline));
  fomo = Math.max(0, Math.min(100, fomo));
  patience = Math.max(0, Math.min(100, patience));
  lossAversion = Math.max(0, Math.min(100, lossAversion));

  const overall = round2(
    discipline * 0.3 + fomo * 0.25 + patience * 0.25 + lossAversion * 0.2
  );

  return {
    discipline_score: discipline,
    fomo_score: fomo,
    patience_score: patience,
    loss_aversion_score: lossAversion,
    overall_score: Math.max(0, Math.min(100, overall)),
  };
}

// ── 4. Full Report + Persist ────────────────────────────────────────────────

export async function getBehaviorAnalysis(): Promise<BehaviorReport> {
  const analysis = await analyzeBehavior();
  const scores = calculateBehaviorScore(analysis);

  const today = new Date().toISOString().slice(0, 10);

  // Persist scores
  await run(
    `INSERT INTO behavior_scores
     (date, total_trades, win_rate, discipline_score, fomo_score, patience_score, loss_aversion_score, overall_score, patterns)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       total_trades = excluded.total_trades, win_rate = excluded.win_rate,
       discipline_score = excluded.discipline_score, fomo_score = excluded.fomo_score,
       patience_score = excluded.patience_score, loss_aversion_score = excluded.loss_aversion_score,
       overall_score = excluded.overall_score, patterns = excluded.patterns`,
    [
      today,
      analysis.totalTrades,
      analysis.winRate,
      scores.discipline_score,
      scores.fomo_score,
      scores.patience_score,
      scores.loss_aversion_score,
      scores.overall_score,
      JSON.stringify(analysis.patterns.filter((p) => p.detected).map((p) => p.name)),
    ]
  );

  // Generate summary
  const detectedPatterns = analysis.patterns.filter((p) => p.detected);
  let summary: string;
  if (analysis.totalTrades === 0) {
    summary = "No trades recorded yet. Start logging trades to get behavior insights.";
  } else if (scores.overall_score >= 75) {
    summary = `Strong discipline (score: ${scores.overall_score}/100). ${analysis.winRate}% win rate across ${analysis.totalTrades} trades. ` +
      (detectedPatterns.length > 0
        ? `Watch for: ${detectedPatterns.map((p) => p.name).join(", ")}.`
        : "No concerning patterns detected.");
  } else if (scores.overall_score >= 50) {
    summary = `Moderate discipline (score: ${scores.overall_score}/100). ` +
      `Areas to improve: ${detectedPatterns.map((p) => p.name).join(", ") || "consistency"}. ` +
      `Win rate: ${analysis.winRate}%, avg hold: ${analysis.avgHoldingDays} days.`;
  } else {
    summary = `Needs improvement (score: ${scores.overall_score}/100). ` +
      `Key issues: ${detectedPatterns.map((p) => p.name).join(", ")}. ` +
      `Win rate: ${analysis.winRate}%, ${analysis.tradesPerMonth} trades/month.`;
  }

  return {
    analysis,
    scores,
    summary,
    generatedAt: new Date().toISOString(),
  };
}

// ── Utilities ───────────────────────────────────────────────────────────────

export async function getTradeHistory(
  ticker?: string,
  limit = 100
): Promise<TradeRecord[]> {
  await ensureTables();
  if (ticker) {
    return all<TradeRecord>(
      "SELECT * FROM behavior_trades WHERE ticker = ? ORDER BY exit_date DESC LIMIT ?",
      [ticker.toUpperCase(), limit]
    );
  }
  return all<TradeRecord>(
    "SELECT * FROM behavior_trades ORDER BY exit_date DESC LIMIT ?",
    [limit]
  );
}

export async function getScoreHistory(limit = 30): Promise<{
  date: string;
  overall_score: number;
  discipline_score: number;
  fomo_score: number;
  patience_score: number;
  loss_aversion_score: number;
}[]> {
  await ensureTables();
  return all(
    "SELECT date, overall_score, discipline_score, fomo_score, patience_score, loss_aversion_score FROM behavior_scores ORDER BY date DESC LIMIT ?",
    [limit]
  );
}

function emptyAnalysis(): BehaviorAnalysis {
  return {
    totalTrades: 0,
    wins: 0,
    losses: 0,
    breakevens: 0,
    winRate: 0,
    avgWinReturn: 0,
    avgLossReturn: 0,
    avgHoldingDays: 0,
    holdingDistribution: { "1-7d": 0, "7-30d": 0, "30-90d": 0, "90d+": 0 },
    profitFactor: 0,
    largestWin: 0,
    largestLoss: 0,
    currentStreak: { type: "none", count: 0 },
    tradesPerMonth: 0,
    patterns: [],
    topReasons: [],
  };
}
