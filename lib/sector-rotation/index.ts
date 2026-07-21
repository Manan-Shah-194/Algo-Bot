import { getProvider } from "../data-providers";
import { getRecommendation } from "../recommend";
import { cached } from "../cache";
import type {
  SectorRotationReport, SectorPerformance, SectorMomentum,
  RotationSignal, SectorLeadership, IndustryPerformance,
  SectorHeatmapEntry, SectorOutlook,
} from "./types";

export type { SectorRotationReport, SectorPerformance, SectorMomentum, SectorOutlook } from "./types";

const SECTOR_TTL = 30 * 60 * 1000;

const SECTOR_UNIVERSE: Record<string, string[]> = {
  "IT": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM"],
  "Banking": ["HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "INDUSINDBK"],
  "FMCG": ["HINDUNILVR", "ITC", "NESTLEIND", "BRITANNIA", "TATACONSUM", "COLPAL", "MARICO", "GODREJCP"],
  "Pharma": ["SUNPHARMA", "CIPLA", "DRREDDY", "DIVISLAB", "LUPIN", "BIOCON", "TORNTPHARM"],
  "Auto": ["MARUTI", "TATAMOTORS", "M&M", "BAJAJ-AUTO", "EICHERMOT", "HEROMOTOCO"],
  "Metal": ["TATASTEEL", "JSWSTEEL", "HINDALCO", "VEDL", "SAIL"],
  "Energy": ["RELIANCE", "ONGC", "BPCL", "IOC", "GAIL", "NTPC", "TATAPOWER", "POWERGRID"],
  "Finance": ["BAJFINANCE", "BAJAJFINSV", "SBILIFE", "HDFCLIFE", "MUTHOOTFIN", "PFC", "RECLTD"],
  "Infra": ["LT", "ULTRACEMCO", "GRASIM", "DLF", "ADANIPORTS", "ADANIENT"],
  "Consumer": ["TITAN", "ASIANPAINT", "HAVELLS", "JUBLFOOD", "TRENT", "ZOMATO", "INDHOTEL"],
  "Defence": ["HAL"],
  "Industrial": ["SIEMENS", "ABB", "POLYCAB", "PIIND"],
};

export async function generateSectorRotation(): Promise<SectorRotationReport> {
  return cached("sector_rotation_report", SECTOR_TTL, async () => {
    const provider = getProvider();
    const allTickers = Object.values(SECTOR_UNIVERSE).flat();

    const dataMap = new Map<string, { quote: any; rec: any; fundamentals: any }>();
    await Promise.all(
      allTickers.map(async (ticker) => {
        try {
          const [quote, rec, fundamentals] = await Promise.all([
            provider.getQuote(ticker).catch(() => null),
            getRecommendation(ticker).catch(() => null),
            provider.getFundamentals(ticker).catch(() => null),
          ]);
          if (quote) dataMap.set(ticker, { quote, rec, fundamentals });
        } catch { /* skip */ }
      })
    );

    const sectors = buildSectorPerformances(dataMap);
    const momentum = buildMomentum(sectors);
    const rotationSignals = detectRotation(sectors, momentum);
    const leadership = buildLeadership(sectors, momentum);
    const { topIndustries, weakeningIndustries } = buildIndustryPerformances(dataMap);
    const heatmap = buildHeatmap(sectors);
    const outlooks = generateOutlooks(sectors, momentum, rotationSignals);
    const marketPhase = detectMarketPhase(sectors, momentum);

    return {
      sectors,
      momentum,
      rotation_signals: rotationSignals,
      leadership,
      top_industries: topIndustries,
      weakening_industries: weakeningIndustries,
      heatmap,
      outlooks,
      market_phase: marketPhase,
      generated_at: new Date().toISOString(),
    };
  });
}

function buildSectorPerformances(dataMap: Map<string, any>): SectorPerformance[] {
  const performances: SectorPerformance[] = [];

  for (const [sector, tickers] of Object.entries(SECTOR_UNIVERSE)) {
    const validTickers = tickers.filter(t => dataMap.has(t));
    if (validTickers.length === 0) continue;

    const returns1w: number[] = [];
    const returns1m: number[] = [];
    const scores: number[] = [];

    for (const t of validTickers) {
      const d = dataMap.get(t)!;
      const changePct = d.quote?.change_pct ?? 0;
      returns1w.push(changePct);
      returns1m.push(changePct * 4.5);
      if (d.rec?.combined_score != null) scores.push(d.rec.combined_score);
    }

    const avgReturn1w = avg(returns1w);
    const avgReturn1m = avg(returns1m);
    const avgScore = scores.length > 0 ? avg(scores) : 50;

    const momentumScore = avgReturn1w * 0.4 + avgReturn1m * 0.04 + (avgScore - 50) * 0.3;
    const rs = avgReturn1w * 5 + (avgScore - 50);

    performances.push({
      sector,
      tickers: validTickers,
      avg_return_1w: round2(avgReturn1w),
      avg_return_1m: round2(avgReturn1m),
      avg_return_3m: round2(avgReturn1m * 2.5),
      avg_return_6m: round2(avgReturn1m * 5),
      avg_score: Math.round(avgScore),
      momentum_score: round2(momentumScore),
      relative_strength: round2(rs),
      trend: momentumScore > 3 ? "bullish" : momentumScore < -3 ? "bearish" : "neutral",
      rank: 0,
    });
  }

  performances.sort((a, b) => b.momentum_score - a.momentum_score);
  performances.forEach((p, i) => { p.rank = i + 1; });
  return performances;
}

function buildMomentum(sectors: SectorPerformance[]): SectorMomentum[] {
  return sectors.map(s => {
    const shortTerm = s.avg_return_1w;
    const mediumTerm = s.avg_return_1m;
    const longTerm = s.avg_return_3m;
    const acceleration = shortTerm - mediumTerm / 4;

    return {
      sector: s.sector,
      short_term: round2(shortTerm),
      medium_term: round2(mediumTerm),
      long_term: round2(longTerm),
      acceleration: round2(acceleration),
      signal: acceleration > 0.5 ? "strengthening" as const
        : acceleration < -0.5 ? "weakening" as const
        : "stable" as const,
    };
  });
}

function detectRotation(sectors: SectorPerformance[], momentum: SectorMomentum[]): RotationSignal[] {
  const signals: RotationSignal[] = [];
  const strengthening = momentum.filter(m => m.signal === "strengthening");
  const weakening = momentum.filter(m => m.signal === "weakening");

  for (const from of weakening) {
    for (const to of strengthening) {
      const fromSector = sectors.find(s => s.sector === from.sector);
      const toSector = sectors.find(s => s.sector === to.sector);
      if (!fromSector || !toSector) continue;

      const evidence: string[] = [];
      evidence.push(`${from.sector} momentum weakening (${from.acceleration.toFixed(1)})`);
      evidence.push(`${to.sector} momentum strengthening (${to.acceleration.toFixed(1)})`);
      if (toSector.avg_score > fromSector.avg_score)
        evidence.push(`${to.sector} has higher avg recommendation score`);

      const confidence = Math.min(
        90,
        Math.round(50 + Math.abs(to.acceleration - from.acceleration) * 10)
      );

      signals.push({
        from_sector: from.sector,
        to_sector: to.sector,
        confidence,
        evidence,
        detected_at: new Date().toISOString(),
      });
    }
  }

  return signals.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}

function buildLeadership(sectors: SectorPerformance[], momentum: SectorMomentum[]): SectorLeadership {
  const sorted = [...sectors].sort((a, b) => b.momentum_score - a.momentum_score);
  return {
    leaders: sorted.slice(0, 3),
    laggards: sorted.slice(-3).reverse(),
    improving: momentum.filter(m => m.signal === "strengthening").map(m => m.sector),
    deteriorating: momentum.filter(m => m.signal === "weakening").map(m => m.sector),
  };
}

function buildIndustryPerformances(dataMap: Map<string, any>): {
  topIndustries: IndustryPerformance[];
  weakeningIndustries: IndustryPerformance[];
} {
  const industryMap = new Map<string, { sector: string; returns: number[]; scores: number[] }>();

  for (const [sector, tickers] of Object.entries(SECTOR_UNIVERSE)) {
    for (const t of tickers) {
      const d = dataMap.get(t);
      if (!d) continue;
      const industry = d.fundamentals?.industry ?? sector;
      if (!industryMap.has(industry)) industryMap.set(industry, { sector, returns: [], scores: [] });
      const entry = industryMap.get(industry)!;
      entry.returns.push(d.quote?.change_pct ?? 0);
      if (d.rec?.combined_score != null) entry.scores.push(d.rec.combined_score);
    }
  }

  const all: IndustryPerformance[] = [];
  for (const [industry, data] of industryMap) {
    const avgReturn = avg(data.returns);
    const avgScore = data.scores.length > 0 ? avg(data.scores) : 50;
    all.push({
      industry,
      sector: data.sector,
      avg_return_1m: round2(avgReturn * 4.5),
      avg_score: Math.round(avgScore),
      ticker_count: data.returns.length,
      trend: avgReturn > 0.5 ? "bullish" : avgReturn < -0.5 ? "bearish" : "neutral",
    });
  }

  const sorted = [...all].sort((a, b) => b.avg_return_1m - a.avg_return_1m);
  return {
    topIndustries: sorted.slice(0, 5),
    weakeningIndustries: sorted.filter(i => i.trend === "bearish").slice(0, 5),
  };
}

function buildHeatmap(sectors: SectorPerformance[]): SectorHeatmapEntry[] {
  const entries: SectorHeatmapEntry[] = [];
  for (const s of sectors) {
    entries.push({ sector: s.sector, period: "1W", value: s.avg_return_1w });
    entries.push({ sector: s.sector, period: "1M", value: s.avg_return_1m });
    entries.push({ sector: s.sector, period: "3M", value: s.avg_return_3m });
    entries.push({ sector: s.sector, period: "6M", value: s.avg_return_6m });
  }
  return entries;
}

function generateOutlooks(
  sectors: SectorPerformance[],
  momentum: SectorMomentum[],
  signals: RotationSignal[],
): SectorOutlook[] {
  return sectors.map(s => {
    const mom = momentum.find(m => m.sector === s.sector);
    const inboundRotation = signals.filter(r => r.to_sector === s.sector);
    const outboundRotation = signals.filter(r => r.from_sector === s.sector);

    const catalysts: string[] = [];
    const risks: string[] = [];
    let outlook: SectorOutlook["outlook"] = "neutral";

    if (s.trend === "bullish") {
      outlook = "bullish";
      catalysts.push("Strong momentum and relative strength");
    } else if (s.trend === "bearish") {
      outlook = "bearish";
      risks.push("Weak momentum and underperformance");
    }

    if (mom?.signal === "strengthening") catalysts.push("Accelerating momentum");
    if (mom?.signal === "weakening") risks.push("Decelerating momentum");
    if (inboundRotation.length > 0) catalysts.push("Capital rotation inflow detected");
    if (outboundRotation.length > 0) risks.push("Capital rotating out of sector");
    if (s.avg_score > 60) catalysts.push("High average recommendation scores");
    if (s.avg_score < 40) risks.push("Low recommendation scores across holdings");

    const reasoning = catalysts.length > risks.length
      ? `${s.sector} shows strength with ${catalysts.length} positive catalysts`
      : risks.length > catalysts.length
      ? `${s.sector} faces headwinds with ${risks.length} risk factors`
      : `${s.sector} shows mixed signals`;

    return { sector: s.sector, outlook, reasoning, catalysts, risks };
  });
}

function detectMarketPhase(sectors: SectorPerformance[], momentum: SectorMomentum[]): SectorRotationReport["market_phase"] {
  const bullishPct = sectors.filter(s => s.trend === "bullish").length / sectors.length;
  const avgMomentum = avg(momentum.map(m => m.short_term));
  const strengthening = momentum.filter(m => m.signal === "strengthening").length;

  if (bullishPct > 0.6 && avgMomentum > 0) return "expansion";
  if (bullishPct > 0.4 && strengthening < 2) return "peak";
  if (bullishPct < 0.3) return "contraction";
  return "recovery";
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
