import { getProvider } from "../data-providers";
import { getRecommendation } from "../recommend";
import { cached } from "../cache";
import type {
  EarningsReport, QuarterlyResult, EarningsSurprise,
  EarningsTrend, EarningsSignal, EarningsQuality, EarningsImpact,
} from "./types";

export type { EarningsReport, EarningsQuality, EarningsTrend, EarningsSignal } from "./types";

const EARNINGS_TTL = 60 * 60 * 1000;

export async function generateEarningsReport(ticker: string): Promise<EarningsReport> {
  return cached(`earnings_${ticker}`, EARNINGS_TTL, async () => {
    const provider = getProvider();
    const [financials, fundamentals, rec] = await Promise.all([
      provider.getFinancials(ticker).catch(() => null),
      provider.getFundamentals(ticker).catch(() => null),
      getRecommendation(ticker).catch(() => null),
    ]);

    const quarters = buildQuarterlyHistory(financials);
    const latest = quarters[0] ?? null;
    const surprises = detectSurprises(latest, fundamentals);
    const trends = analyzeTrends(quarters);
    const positiveSignals: EarningsSignal[] = [];
    const negativeSignals: EarningsSignal[] = [];
    classifySignals(latest, quarters, trends, positiveSignals, negativeSignals);
    const quality = assessQuality(quarters, trends, positiveSignals, negativeSignals);
    const impact = assessImpact(quality, positiveSignals, negativeSignals, rec);
    const summary = buildSummary(ticker, latest, quality, positiveSignals, negativeSignals, impact);

    return {
      ticker,
      company_name: fundamentals?.name ?? ticker,
      latest_quarter: latest,
      quarterly_history: quarters,
      surprises,
      trends,
      quality,
      positive_signals: positiveSignals,
      negative_signals: negativeSignals,
      impact,
      summary,
      generated_at: new Date().toISOString(),
    };
  });
}

function buildQuarterlyHistory(financials: any): QuarterlyResult[] {
  if (!financials?.income?.rows) return [];
  const rows = financials.income.rows as any[];
  if (rows.length === 0) return [];

  const quarters: QuarterlyResult[] = [];
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const row = rows[i];
    const prev = rows[i + 1] ?? null;
    const yoyPrev = rows[i + 4] ?? null;

    const revenue = row.totalRevenue ?? row.revenue ?? null;
    const revPrev = prev ? (prev.totalRevenue ?? prev.revenue ?? null) : null;
    const revYoy = yoyPrev ? (yoyPrev.totalRevenue ?? yoyPrev.revenue ?? null) : null;
    const netIncome = row.netIncome ?? null;
    const niPrev = prev?.netIncome ?? null;
    const niYoy = yoyPrev?.netIncome ?? null;
    const eps = row.eps ?? row.dilutedEPS ?? null;
    const epsPrev = prev ? (prev.eps ?? prev.dilutedEPS ?? null) : null;
    const epsYoy = yoyPrev ? (yoyPrev.eps ?? yoyPrev.dilutedEPS ?? null) : null;

    const opMargin = revenue && row.operatingIncome ? row.operatingIncome / revenue : null;
    const profitMargin = revenue && netIncome ? netIncome / revenue : null;

    quarters.push({
      quarter: row.period ?? `Q${i + 1}`,
      period_end: row.endDate ?? row.date ?? new Date().toISOString(),
      revenue,
      revenue_prev_quarter: revPrev,
      revenue_prev_year: revYoy,
      net_income: netIncome,
      net_income_prev_quarter: niPrev,
      net_income_prev_year: niYoy,
      eps,
      eps_prev_quarter: epsPrev,
      eps_prev_year: epsYoy,
      operating_margin: opMargin != null ? Math.round(opMargin * 10000) / 100 : null,
      profit_margin: profitMargin != null ? Math.round(profitMargin * 10000) / 100 : null,
      revenue_growth_yoy: growthPct(revenue, revYoy),
      revenue_growth_qoq: growthPct(revenue, revPrev),
      profit_growth_yoy: growthPct(netIncome, niYoy),
      profit_growth_qoq: growthPct(netIncome, niPrev),
      eps_growth_yoy: growthPct(eps, epsYoy),
    });
  }
  return quarters;
}

function growthPct(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 10000) / 100;
}

function detectSurprises(latest: QuarterlyResult | null, fundamentals: any): EarningsSurprise[] {
  const surprises: EarningsSurprise[] = [];
  if (!latest) return surprises;

  if (latest.eps != null && fundamentals?.eps_forward != null) {
    const diff = latest.eps - fundamentals.eps_forward;
    const pct = fundamentals.eps_forward !== 0
      ? Math.round((diff / Math.abs(fundamentals.eps_forward)) * 10000) / 100
      : null;
    surprises.push({
      metric: "EPS",
      expected: fundamentals.eps_forward,
      actual: latest.eps,
      surprise_pct: pct,
      direction: pct == null ? "inline" : pct > 2 ? "beat" : pct < -2 ? "miss" : "inline",
    });
  }

  if (latest.revenue != null && latest.revenue_prev_year != null) {
    const growth = latest.revenue_growth_yoy;
    surprises.push({
      metric: "Revenue YoY",
      expected: null,
      actual: latest.revenue,
      surprise_pct: growth,
      direction: growth == null ? "inline" : growth > 10 ? "beat" : growth < -5 ? "miss" : "inline",
    });
  }

  return surprises;
}

function analyzeTrends(quarters: QuarterlyResult[]): EarningsTrend[] {
  const trends: EarningsTrend[] = [];
  if (quarters.length < 2) return trends;

  const metrics: { key: string; extract: (q: QuarterlyResult) => number | null }[] = [
    { key: "Revenue", extract: q => q.revenue },
    { key: "Net Income", extract: q => q.net_income },
    { key: "EPS", extract: q => q.eps },
    { key: "Operating Margin", extract: q => q.operating_margin },
    { key: "Profit Margin", extract: q => q.profit_margin },
  ];

  for (const m of metrics) {
    const values: { quarter: string; value: number }[] = [];
    for (const q of quarters) {
      const v = m.extract(q);
      if (v != null) values.push({ quarter: q.quarter, value: v });
    }
    if (values.length < 2) continue;

    const slope = linearSlope(values.map(v => v.value));
    const avgChange = values.length > 1
      ? (values[0]!.value - values[values.length - 1]!.value) / values.length
      : 0;
    const volatility = stdDev(values.map(v => v.value));
    const mean = values.reduce((s, v) => s + v.value, 0) / values.length;
    const cv = mean !== 0 ? volatility / Math.abs(mean) : 0;

    let direction: EarningsTrend["direction"];
    if (cv > 0.3) direction = "volatile";
    else if (slope > 0.01) direction = "improving";
    else if (slope < -0.01) direction = "declining";
    else direction = "stable";

    trends.push({ metric: m.key, values: values.slice(0, 6), direction, slope: Math.round(avgChange * 100) / 100 });
  }

  return trends;
}

function classifySignals(
  latest: QuarterlyResult | null,
  quarters: QuarterlyResult[],
  trends: EarningsTrend[],
  positive: EarningsSignal[],
  negative: EarningsSignal[],
) {
  if (!latest) return;

  if (latest.revenue_growth_yoy != null) {
    if (latest.revenue_growth_yoy > 15)
      positive.push({ type: "positive", category: "Revenue", message: `Strong revenue growth of ${latest.revenue_growth_yoy.toFixed(1)}% YoY`, severity: "high" });
    else if (latest.revenue_growth_yoy > 5)
      positive.push({ type: "positive", category: "Revenue", message: `Steady revenue growth of ${latest.revenue_growth_yoy.toFixed(1)}% YoY`, severity: "medium" });
    else if (latest.revenue_growth_yoy < -5)
      negative.push({ type: "negative", category: "Revenue", message: `Revenue declined ${latest.revenue_growth_yoy.toFixed(1)}% YoY`, severity: "high" });
  }

  if (latest.profit_growth_yoy != null) {
    if (latest.profit_growth_yoy > 20)
      positive.push({ type: "positive", category: "Profit", message: `Profit surged ${latest.profit_growth_yoy.toFixed(1)}% YoY`, severity: "high" });
    else if (latest.profit_growth_yoy < -10)
      negative.push({ type: "negative", category: "Profit", message: `Profit fell ${latest.profit_growth_yoy.toFixed(1)}% YoY`, severity: "high" });
  }

  if (latest.eps_growth_yoy != null) {
    if (latest.eps_growth_yoy > 15)
      positive.push({ type: "positive", category: "EPS", message: `EPS grew ${latest.eps_growth_yoy.toFixed(1)}% YoY`, severity: "medium" });
    else if (latest.eps_growth_yoy < -10)
      negative.push({ type: "negative", category: "EPS", message: `EPS declined ${latest.eps_growth_yoy.toFixed(1)}% YoY`, severity: "medium" });
  }

  if (latest.operating_margin != null) {
    if (latest.operating_margin > 20)
      positive.push({ type: "positive", category: "Margins", message: `Healthy operating margin of ${latest.operating_margin.toFixed(1)}%`, severity: "medium" });
    else if (latest.operating_margin < 5)
      negative.push({ type: "negative", category: "Margins", message: `Thin operating margin of ${latest.operating_margin.toFixed(1)}%`, severity: "medium" });
  }

  for (const t of trends) {
    if (t.direction === "improving" && (t.metric === "Revenue" || t.metric === "EPS"))
      positive.push({ type: "positive", category: "Trend", message: `${t.metric} showing improving trend`, severity: "medium" });
    if (t.direction === "declining" && (t.metric === "Net Income" || t.metric === "Profit Margin"))
      negative.push({ type: "negative", category: "Trend", message: `${t.metric} on declining trend`, severity: "medium" });
  }

  if (quarters.length >= 4) {
    const recentEps = quarters.slice(0, 4).filter(q => q.eps_growth_yoy != null && q.eps_growth_yoy > 0);
    if (recentEps.length === 4)
      positive.push({ type: "positive", category: "Consistency", message: "EPS growth positive for 4 consecutive quarters", severity: "high" });
  }
}

function assessQuality(
  quarters: QuarterlyResult[],
  trends: EarningsTrend[],
  positive: EarningsSignal[],
  negative: EarningsSignal[],
): EarningsQuality {
  let score = 50;
  const factors: string[] = [];

  const revTrend = trends.find(t => t.metric === "Revenue");
  const profitTrend = trends.find(t => t.metric === "Net Income");
  const marginTrend = trends.find(t => t.metric === "Profit Margin");

  let revenueQ = 50, profitQ = 50, consistency = 50, marginQ = 50;

  if (revTrend) {
    if (revTrend.direction === "improving") { revenueQ = 75; factors.push("Revenue trending up"); }
    else if (revTrend.direction === "declining") { revenueQ = 25; factors.push("Revenue declining"); }
    else if (revTrend.direction === "stable") { revenueQ = 60; factors.push("Stable revenue"); }
  }

  if (profitTrend) {
    if (profitTrend.direction === "improving") { profitQ = 75; factors.push("Profits improving"); }
    else if (profitTrend.direction === "declining") { profitQ = 25; factors.push("Profits declining"); }
  }

  if (marginTrend) {
    if (marginTrend.direction === "improving") { marginQ = 75; factors.push("Margin expansion"); }
    else if (marginTrend.direction === "declining") { marginQ = 30; factors.push("Margin compression"); }
  }

  if (quarters.length >= 3) {
    const growths = quarters.slice(0, 4).map(q => q.revenue_growth_yoy).filter((g): g is number => g != null);
    if (growths.length >= 3 && growths.every(g => g > 0)) { consistency = 80; factors.push("Consistent revenue growth"); }
    else if (growths.length >= 3 && growths.some(g => g > 0) && growths.some(g => g < 0)) { consistency = 40; factors.push("Inconsistent growth"); }
  }

  score = Math.round(revenueQ * 0.3 + profitQ * 0.3 + consistency * 0.2 + marginQ * 0.2);

  const highPos = positive.filter(s => s.severity === "high").length;
  const highNeg = negative.filter(s => s.severity === "high").length;
  score += highPos * 5 - highNeg * 5;
  score = Math.max(0, Math.min(100, score));

  const rating: EarningsQuality["rating"] =
    score >= 75 ? "EXCELLENT" : score >= 55 ? "GOOD" : score >= 35 ? "FAIR" : "POOR";

  return { score, rating, revenue_quality: revenueQ, profit_quality: profitQ, consistency, margin_trend: marginQ, factors };
}

function assessImpact(
  quality: EarningsQuality,
  positive: EarningsSignal[],
  negative: EarningsSignal[],
  rec: any,
): EarningsImpact {
  const takeaways: string[] = [];

  if (quality.score >= 65) takeaways.push("Strong earnings support current valuation");
  else if (quality.score < 35) takeaways.push("Weak earnings may pressure stock price");

  for (const s of positive.filter(s => s.severity === "high").slice(0, 2))
    takeaways.push(s.message);
  for (const s of negative.filter(s => s.severity === "high").slice(0, 2))
    takeaways.push(s.message);

  if (takeaways.length === 0) takeaways.push("Earnings are in line with expectations");

  let alignment: EarningsImpact["recommendation_alignment"] = "neutral";
  if (rec) {
    const isBuy = rec.call === "Buy";
    if (isBuy && quality.score >= 55) alignment = "supports";
    else if (isBuy && quality.score < 35) alignment = "contradicts";
    else if (rec.call === "Sell" && quality.score >= 65) alignment = "contradicts";
    else if (rec.call === "Sell" && quality.score < 40) alignment = "supports";
  }

  const impactSummary = alignment === "supports"
    ? "Earnings data supports the current recommendation"
    : alignment === "contradicts"
    ? "Earnings data diverges from the current recommendation — warrants review"
    : "Earnings data is neutral relative to the recommendation";

  return { recommendation_alignment: alignment, impact_summary: impactSummary, key_takeaways: takeaways };
}

function buildSummary(
  ticker: string,
  latest: QuarterlyResult | null,
  quality: EarningsQuality,
  positive: EarningsSignal[],
  negative: EarningsSignal[],
  impact: EarningsImpact,
): string {
  const parts: string[] = [];
  parts.push(`${ticker} earnings quality is ${quality.rating} (${quality.score}/100).`);

  if (latest?.revenue_growth_yoy != null)
    parts.push(`Revenue grew ${latest.revenue_growth_yoy.toFixed(1)}% YoY.`);
  if (latest?.profit_growth_yoy != null)
    parts.push(`Profit ${latest.profit_growth_yoy >= 0 ? "grew" : "fell"} ${Math.abs(latest.profit_growth_yoy).toFixed(1)}% YoY.`);

  if (positive.length > negative.length) parts.push("Overall earnings signals are positive.");
  else if (negative.length > positive.length) parts.push("Earnings show some concerning signals.");

  parts.push(impact.impact_summary);
  return parts.join(" ");
}

function linearSlope(values: number[]): number {
  if (values.length < 2) return 0;
  const n = values.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i; sumY += values[i]!; sumXY += i * values[i]!; sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}
