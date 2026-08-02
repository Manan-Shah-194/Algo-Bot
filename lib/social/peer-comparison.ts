import { all, run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { analyzeBehavior } from "@/lib/behavioral/behavior-tracker";
import { getAllPositions } from "@/lib/transactions";
import { getProvider } from "@/lib/data-providers";

// ── Types ───────────────────────────────────────────────────────────────────

export interface PeerRanking {
  metric: string;
  userValue: number;
  percentile: number;
  cohortAvg: number;
  label: string;
}

export interface PeerStats {
  rankings: PeerRanking[];
  portfolioBucket: string;
  totalPeers: number;
}

export interface LeaderboardEntry {
  rank: number;
  userHash: string;
  returnPct: number;
  sharpe: number;
  winRate: number;
  portfolioSize: string;
}

export interface Leaderboard {
  timeframe: string;
  entries: LeaderboardEntry[];
  userRank: number | null;
  userIncluded: boolean;
}

export interface BenchmarkComparison {
  bucket: string;
  metrics: {
    metric: string;
    userValue: number;
    cohortAvg: number;
    difference: number;
    isStrength: boolean;
  }[];
  strengths: string[];
  weaknesses: string[];
}

// ── Simulated Peer Cohorts ──────────────────────────────────────────────────
// Single-user app — peer data is simulated from realistic Indian market benchmarks.
// When multi-user is added, replace with real aggregated data.

interface CohortBenchmark {
  bucket: string;
  minValue: number;
  maxValue: number;
  avgReturn: number;
  avgSharpe: number;
  avgWinRate: number;
  peerCount: number;
}

const COHORTS: CohortBenchmark[] = [
  { bucket: "< ₹1L", minValue: 0, maxValue: 100000, avgReturn: 8, avgSharpe: 0.4, avgWinRate: 45, peerCount: 1250 },
  { bucket: "₹1L – ₹10L", minValue: 100000, maxValue: 1000000, avgReturn: 12, avgSharpe: 0.6, avgWinRate: 48, peerCount: 3400 },
  { bucket: "₹10L – ₹50L", minValue: 1000000, maxValue: 5000000, avgReturn: 15, avgSharpe: 0.8, avgWinRate: 52, peerCount: 1800 },
  { bucket: "₹50L+", minValue: 5000000, maxValue: Infinity, avgReturn: 18, avgSharpe: 1.0, avgWinRate: 55, peerCount: 620 },
];

// Simulated percentile distribution (value → approximate percentile)
function estimatePercentile(value: number, cohortAvg: number, spread: number): number {
  const z = (value - cohortAvg) / spread;
  // Approximate normal CDF
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  const cdf = z > 0 ? 1 - p : p;
  return Math.max(1, Math.min(99, Math.round(cdf * 100)));
}

function percentileLabel(pct: number): string {
  if (pct >= 90) return `Top ${100 - pct}% — Excellent`;
  if (pct >= 75) return `Top ${100 - pct}% — Above Average`;
  if (pct >= 50) return `Top ${100 - pct}% — Average`;
  if (pct >= 25) return `Bottom ${100 - pct + 1}% — Below Average`;
  return `Bottom ${100 - pct + 1}% — Needs Improvement`;
}

// ── Compute User Portfolio Value ────────────────────────────────────────────

async function getUserPortfolioValue(): Promise<number> {
  const positions = await getAllPositions();
  const provider = getProvider();
  let total = 0;
  for (const pos of positions) {
    if (pos.quantity <= 0) continue;
    try {
      const quote = await provider.getQuote(pos.ticker);
      total += quote.ltp * pos.quantity;
    } catch {
      total += pos.avg_cost * pos.quantity;
    }
  }
  return total;
}

function findCohort(value: number): CohortBenchmark {
  return COHORTS.find((c) => value >= c.minValue && value < c.maxValue) || COHORTS[0];
}

// ── 1. User Peer Stats ──────────────────────────────────────────────────────

export async function getUserPeerStats(): Promise<PeerStats> {
  await ensureTables();

  const analysis = await analyzeBehavior();
  const portfolioValue = await getUserPortfolioValue();
  const cohort = findCohort(portfolioValue);

  // Estimate user's return from trade history
  const trades = analysis.totalTrades;
  const userReturn = trades > 0
    ? (analysis.avgWinReturn * analysis.wins + analysis.avgLossReturn * analysis.losses) / trades
    : 0;

  // Approximate Sharpe from win rate and returns
  const userSharpe = analysis.profitFactor > 0 && isFinite(analysis.profitFactor)
    ? Math.min(3, analysis.profitFactor * 0.5)
    : 0;

  const rankings: PeerRanking[] = [
    {
      metric: "Return %",
      userValue: Math.round(userReturn * 100) / 100,
      percentile: estimatePercentile(userReturn, cohort.avgReturn, 15),
      cohortAvg: cohort.avgReturn,
      label: "",
    },
    {
      metric: "Sharpe Ratio",
      userValue: Math.round(userSharpe * 100) / 100,
      percentile: estimatePercentile(userSharpe, cohort.avgSharpe, 0.5),
      cohortAvg: cohort.avgSharpe,
      label: "",
    },
    {
      metric: "Win Rate",
      userValue: analysis.winRate,
      percentile: estimatePercentile(analysis.winRate, cohort.avgWinRate, 15),
      cohortAvg: cohort.avgWinRate,
      label: "",
    },
  ];

  for (const r of rankings) {
    r.label = percentileLabel(r.percentile);
  }

  return {
    rankings,
    portfolioBucket: cohort.bucket,
    totalPeers: cohort.peerCount,
  };
}

// ── 2. Leaderboard ──────────────────────────────────────────────────────────

export async function generateLeaderboard(
  timeframe: "this_month" | "this_quarter" | "this_year" | "all_time" = "this_month",
  sortBy: "return" | "sharpe" = "return"
): Promise<Leaderboard> {
  await ensureTables();

  // Simulated leaderboard entries with realistic Indian market performance
  const simulated: Omit<LeaderboardEntry, "rank">[] = [
    { userHash: "usr_a7f2e1", returnPct: 42.5, sharpe: 1.8, winRate: 68, portfolioSize: "₹10L–50L" },
    { userHash: "usr_b3c9d4", returnPct: 38.2, sharpe: 1.6, winRate: 62, portfolioSize: "₹50L+" },
    { userHash: "usr_e5a1f8", returnPct: 35.1, sharpe: 1.5, winRate: 59, portfolioSize: "₹1L–10L" },
    { userHash: "usr_d2b7c3", returnPct: 31.8, sharpe: 1.4, winRate: 57, portfolioSize: "₹10L–50L" },
    { userHash: "usr_f9e4a6", returnPct: 28.4, sharpe: 1.2, winRate: 55, portfolioSize: "₹1L–10L" },
    { userHash: "usr_c8d3b2", returnPct: 25.1, sharpe: 1.1, winRate: 54, portfolioSize: "₹50L+" },
    { userHash: "usr_a1f6e9", returnPct: 22.7, sharpe: 1.0, winRate: 52, portfolioSize: "₹10L–50L" },
    { userHash: "usr_b4c2d7", returnPct: 19.3, sharpe: 0.9, winRate: 51, portfolioSize: "₹1L–10L" },
    { userHash: "usr_e8a5f1", returnPct: 16.8, sharpe: 0.8, winRate: 49, portfolioSize: "< ₹1L" },
    { userHash: "usr_d6b9c4", returnPct: 14.2, sharpe: 0.7, winRate: 47, portfolioSize: "₹1L–10L" },
  ];

  // Scale by timeframe
  const scale = timeframe === "this_month" ? 0.3 : timeframe === "this_quarter" ? 0.6 : timeframe === "this_year" ? 0.85 : 1;
  const scaled = simulated.map((e) => ({
    ...e,
    returnPct: Math.round(e.returnPct * scale * 100) / 100,
    sharpe: Math.round(e.sharpe * scale * 100) / 100,
  }));

  if (sortBy === "sharpe") {
    scaled.sort((a, b) => b.sharpe - a.sharpe);
  } else {
    scaled.sort((a, b) => b.returnPct - a.returnPct);
  }

  const entries: LeaderboardEntry[] = scaled.map((e, i) => ({
    rank: i + 1,
    ...e,
  }));

  // Check if user opted in
  const optIn = await one<{ opt_in_leaderboard: number }>(
    "SELECT opt_in_leaderboard FROM peer_stats WHERE user_hash = 'self' LIMIT 1"
  );

  return {
    timeframe,
    entries,
    userRank: null,
    userIncluded: !!optIn?.opt_in_leaderboard,
  };
}

// ── 3. Peer Benchmarking ────────────────────────────────────────────────────

export async function peerBenchmarking(): Promise<BenchmarkComparison> {
  await ensureTables();

  const analysis = await analyzeBehavior();
  const portfolioValue = await getUserPortfolioValue();
  const cohort = findCohort(portfolioValue);

  const userReturn = analysis.totalTrades > 0
    ? (analysis.avgWinReturn * analysis.wins + analysis.avgLossReturn * analysis.losses) / analysis.totalTrades
    : 0;
  const userSharpe = analysis.profitFactor > 0 && isFinite(analysis.profitFactor)
    ? Math.min(3, analysis.profitFactor * 0.5)
    : 0;

  const metrics = [
    {
      metric: "Annual Return %",
      userValue: Math.round(userReturn * 100) / 100,
      cohortAvg: cohort.avgReturn,
      difference: Math.round((userReturn - cohort.avgReturn) * 100) / 100,
      isStrength: userReturn > cohort.avgReturn,
    },
    {
      metric: "Sharpe Ratio",
      userValue: Math.round(userSharpe * 100) / 100,
      cohortAvg: cohort.avgSharpe,
      difference: Math.round((userSharpe - cohort.avgSharpe) * 100) / 100,
      isStrength: userSharpe > cohort.avgSharpe,
    },
    {
      metric: "Win Rate %",
      userValue: analysis.winRate,
      cohortAvg: cohort.avgWinRate,
      difference: Math.round((analysis.winRate - cohort.avgWinRate) * 100) / 100,
      isStrength: analysis.winRate > cohort.avgWinRate,
    },
    {
      metric: "Avg Holding (days)",
      userValue: analysis.avgHoldingDays,
      cohortAvg: 25,
      difference: Math.round((analysis.avgHoldingDays - 25) * 100) / 100,
      isStrength: analysis.avgHoldingDays >= 14,
    },
  ];

  const strengths = metrics.filter((m) => m.isStrength).map(
    (m) => `${m.metric}: ${m.userValue} vs cohort avg ${m.cohortAvg} (+${Math.abs(m.difference)})`
  );
  const weaknesses = metrics.filter((m) => !m.isStrength).map(
    (m) => `${m.metric}: ${m.userValue} vs cohort avg ${m.cohortAvg} (${m.difference})`
  );

  return {
    bucket: cohort.bucket,
    metrics,
    strengths,
    weaknesses,
  };
}

// ── 4. Opt In/Out ───────────────────────────────────────────────────────────

export async function optInLeaderboard(optIn: boolean): Promise<void> {
  await ensureTables();
  await run(
    `INSERT INTO peer_stats (user_hash, opt_in_leaderboard)
     VALUES ('self', ?)
     ON CONFLICT(user_hash) DO UPDATE SET opt_in_leaderboard = excluded.opt_in_leaderboard, last_updated = CURRENT_TIMESTAMP`,
    [optIn ? 1 : 0]
  );
}
