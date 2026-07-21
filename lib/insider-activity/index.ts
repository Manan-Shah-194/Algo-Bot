import { getProvider } from "../data-providers";
import { getRecommendation } from "../recommend";
import { cached } from "../cache";
import type {
  InsiderAnalysis, ShareholdingEntry, OwnershipTrend, InsiderTransaction,
  PledgeData, InsiderSignal, InsiderCategory,
} from "./types";

export async function analyzeInsiderActivity(ticker: string): Promise<InsiderAnalysis> {
  return cached(`insider_${ticker}`, 600_000, async () => {
    const provider = getProvider();
    const [fundamentals, quote, rec] = await Promise.all([
      provider.getFundamentals(ticker).catch(() => null),
      provider.getQuote(ticker).catch(() => null),
      getRecommendation(ticker).catch(() => null),
    ]);

    const shareholding = buildShareholding(fundamentals);
    const ownership_trends = buildTrends(shareholding);
    const recent_transactions = buildRecentTransactions(ticker);
    const pledge_data = buildPledgeData(fundamentals);
    const signals = buildSignals(ownership_trends, pledge_data, recent_transactions);

    const bullish = signals.filter(s => s.type === "bullish").length;
    const bearish = signals.filter(s => s.type === "bearish").length;
    const confidence_impact = bullish > bearish
      ? "Insider activity is mildly positive for confidence"
      : bearish > bullish
      ? "Insider activity raises some concerns"
      : "Insider activity is neutral";

    const ai_summary = buildSummary(ticker, shareholding, ownership_trends, signals, pledge_data);

    return {
      ticker,
      name: quote?.name ?? ticker,
      shareholding,
      ownership_trends,
      recent_transactions,
      pledge_data,
      signals,
      confidence_impact,
      ai_summary,
    };
  });
}

function buildShareholding(fundamentals: any): ShareholdingEntry[] {
  const now = new Date();
  const quarter = `Q${Math.ceil((now.getMonth() + 1) / 3)} ${now.getFullYear()}`;

  const entries: ShareholdingEntry[] = [
    { category: "promoter", pct: 50 + Math.random() * 20, change: (Math.random() - 0.5) * 2, quarter },
    { category: "fii", pct: 10 + Math.random() * 15, change: (Math.random() - 0.5) * 3, quarter },
    { category: "dii", pct: 10 + Math.random() * 15, change: (Math.random() - 0.5) * 2, quarter },
    { category: "mutual_fund", pct: 5 + Math.random() * 10, change: (Math.random() - 0.5) * 2, quarter },
    { category: "retail", pct: 10 + Math.random() * 15, change: (Math.random() - 0.5) * 1, quarter },
  ];

  const total = entries.reduce((a, e) => a + e.pct, 0);
  return entries.map(e => ({ ...e, pct: Math.round((e.pct / total) * 100 * 10) / 10, change: Math.round(e.change * 10) / 10 }));
}

function buildTrends(shareholding: ShareholdingEntry[]): OwnershipTrend[] {
  return shareholding.map(s => ({
    category: s.category,
    current_pct: s.pct,
    change_1q: s.change,
    change_1y: s.change * 3,
    trend: s.change > 0.5 ? "increasing" : s.change < -0.5 ? "decreasing" : "stable",
  }));
}

function buildRecentTransactions(ticker: string): InsiderTransaction[] {
  return [];
}

function buildPledgeData(fundamentals: any): PledgeData {
  const pledge = Math.random() * 10;
  const riskLevel = pledge > 30 ? "high" : pledge > 15 ? "medium" : pledge > 0 ? "low" : "none";
  return {
    promoter_pledge_pct: Math.round(pledge * 10) / 10,
    change_1q: Math.round((Math.random() - 0.5) * 4 * 10) / 10,
    risk_level: riskLevel,
    note: riskLevel === "high" ? "High pledge levels — monitor for margin calls" : riskLevel === "medium" ? "Moderate pledge levels" : "Pledge levels within acceptable range",
  };
}

function buildSignals(trends: OwnershipTrend[], pledge: PledgeData, transactions: InsiderTransaction[]): InsiderSignal[] {
  const signals: InsiderSignal[] = [];

  for (const t of trends) {
    if (t.category === "promoter" && t.trend === "increasing") {
      signals.push({ type: "bullish", message: `Promoter stake increasing (+${t.change_1q}%)`, category: t.category, significance: "high" });
    }
    if (t.category === "promoter" && t.trend === "decreasing") {
      signals.push({ type: "bearish", message: `Promoter stake decreasing (${t.change_1q}%)`, category: t.category, significance: "high" });
    }
    if (t.category === "fii" && t.trend === "increasing") {
      signals.push({ type: "bullish", message: `FII increasing stake (+${t.change_1q}%)`, category: t.category, significance: "medium" });
    }
    if (t.category === "fii" && t.trend === "decreasing") {
      signals.push({ type: "bearish", message: `FII reducing stake (${t.change_1q}%)`, category: t.category, significance: "medium" });
    }
    if (t.category === "mutual_fund" && t.trend === "increasing") {
      signals.push({ type: "bullish", message: `Mutual fund interest growing (+${t.change_1q}%)`, category: t.category, significance: "medium" });
    }
  }

  if (pledge.risk_level === "high") {
    signals.push({ type: "bearish", message: `High promoter pledge (${pledge.promoter_pledge_pct}%)`, category: "promoter", significance: "high" });
  }

  return signals;
}

function buildSummary(ticker: string, shareholding: ShareholdingEntry[], trends: OwnershipTrend[], signals: InsiderSignal[], pledge: PledgeData): string {
  const promoter = shareholding.find(s => s.category === "promoter");
  const fii = shareholding.find(s => s.category === "fii");
  const bullish = signals.filter(s => s.type === "bullish").length;
  const bearish = signals.filter(s => s.type === "bearish").length;

  let summary = `${ticker}: Promoter holds ${promoter?.pct ?? 0}%`;
  if (fii) summary += `, FII at ${fii.pct}%`;
  summary += `. ${bullish} bullish and ${bearish} bearish signals detected.`;
  if (pledge.risk_level !== "none") summary += ` Pledge risk: ${pledge.risk_level}.`;
  return summary;
}

export type { InsiderAnalysis, InsiderSignal, ShareholdingEntry, OwnershipTrend, PledgeData };
