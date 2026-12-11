import { cached } from "../cache";
import {
  getProvider,
  normalizeYahooFundamentals,
  normalizeFinancials,
  type Financials,
  type Fundamentals,
  type NormalizedFundamentals,
} from "../data-providers";
import {
  atrPercent,
  findSwingLows,
  maSlope,
  obvTrend,
  rsi,
  sma,
  type OHLCVBar,
} from "../indicators";
import {
  computeFundamentalIntelligence,
  scoreValuationQuality,
  type FundamentalIntelligence,
} from "../fundamentals";
import { computeRelativeStrength, fetchNiftyCloses } from "../relative-strength";
import {
  getTickerInstitutionalSignal,
  type TickerInstitutionalSignal,
} from "../insider-activity";
import { fetchTickerNews } from "../news";
import { scoreSentiment } from "../sentiment";
import { getUniverse, isValidStock, type UniverseSource } from "../universe";

export type LongTermStage =
  | "BREAKOUT_IGNITION"
  | "COMPOUNDER_UPTREND"
  | "TURNAROUND_WATCH"
  | "WAIT";

export type LongTermConviction =
  | "HIGH_CONVICTION"
  | "POTENTIAL_RADAR"
  | "WATCHLIST"
  | "AVOID";

export interface LongTermCandidate {
  ticker: string;
  name: string;
  sector: string | null;
  current_price: number;
  multibagger_score: number;
  conviction: LongTermConviction;
  stage: LongTermStage;
  horizon: string;
  pillars: {
    technical: number; // max 30
    institutional: number; // max 25
    fundamental: number; // max 30
    valuation: number; // max 15
  };
  institutional: {
    available: boolean;
    stance: TickerInstitutionalSignal["stance"] | "unavailable";
    latest_quarter: string | null;
    fii_curr_pct: number | null;
    fii_change_qoq: number | null;
    fii_rel_change_qoq: number | null;
    dii_curr_pct: number | null;
    dii_change_qoq: number | null;
    dii_rel_change_qoq: number | null;
    promoter_curr_pct: number | null;
    promoter_change_qoq: number | null;
    summary: string;
  };
  plan: {
    entry_low: number;
    entry_high: number;
    structural_stop: number;
    target_3_6m: number;
    target_6_12m: number;
    upside_3_6m_pct: number;
    upside_6_12m_pct: number;
    risk_pct: number;
    risk_reward: number;
  };
  metrics: {
    sma50: number | null;
    sma200: number | null;
    dist_52w_low_pct: number | null;
    dist_52w_high_pct: number | null;
    dist_200dma_pct: number | null;
    vol_ratio_10v50: number | null;
    up_down_vol_ratio: number | null;
    rsi14: number | null;
    rs_3m: number | null;
    rs_6m: number | null;
    pe: number | null;
    roe_pct: number | null;
    revenue_growth_pct: number | null;
    debt_to_equity: number | null;
    market_cap_cr: number | null;
  };
  catalysts: string[];
  warnings: string[];
  news_sentiment: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    count: number;
    topHeadline: string | null;
  } | null;
}

export interface LongTermAnalysisInput {
  ticker: string;
  name?: string;
  bars: OHLCVBar[];
  fundamentals?: Fundamentals | null;
  financials?: Financials | null;
  institutional?: TickerInstitutionalSignal | null;
  niftyCloses?: number[];
  rs3m?: number | null;
  rs6m?: number | null;
  newsSentiment?: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    count: number;
    topHeadline: string | null;
  } | null;
}

export interface LongTermScanResponse {
  universe: UniverseSource;
  scanned: number;
  total: number;
  offset: number;
  next_offset: number | null;
  results: LongTermCandidate[];
  failed: string[];
  generated_at: string;
}

function round(n: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function computeUpDownVolumeRatio(bars: OHLCVBar[], lookback = 40): number | null {
  const slice = bars.slice(-lookback);
  if (slice.length < 15) return null;
  let upVol = 0;
  let downVol = 0;
  for (let i = 1; i < slice.length; i++) {
    const prev = slice[i - 1]!;
    const curr = slice[i]!;
    if (curr.close > prev.close) upVol += Math.max(0, curr.volume);
    else if (curr.close < prev.close) downVol += Math.max(0, curr.volume);
  }
  if (downVol <= 0) return upVol > 0 ? 3.0 : null;
  return round(upVol / downVol, 2);
}

function detectEarningsTurnaround(fin: Financials | null | undefined): {
  isTurnaround: boolean;
  revAccelerating: boolean;
} {
  if (!fin?.income?.rows?.length) return { isTurnaround: false, revAccelerating: false };
  const findRow = (labelPart: string) =>
    fin.income.rows.find((r) => r.label.toLowerCase().includes(labelPart));
  const netRow = findRow("net income")?.values ?? [];
  const revRow = findRow("total revenue")?.values ?? [];

  const isTurnaround =
    typeof netRow[0] === "number" &&
    typeof netRow[1] === "number" &&
    netRow[0] > 0 &&
    netRow[1] <= 0;

  let revAccelerating = false;
  if (
    typeof revRow[0] === "number" &&
    typeof revRow[1] === "number" &&
    revRow[1] > 0
  ) {
    const yoy = ((revRow[0] - revRow[1]) / revRow[1]) * 100;
    if (yoy >= 18) revAccelerating = true;
  }
  return { isTurnaround, revAccelerating };
}

/**
 * Pure multi-factor Long-Term Multibagger & Structural Compounder Analyzer.
 * Blends Stage-2 base breakout structure (30), real NSE quarterly FII/DII ownership
 * trends (25), fundamental quality/turnaround (30), and valuation headroom (15).
 */
export function analyzeLongTermCandidate(input: LongTermAnalysisInput): LongTermCandidate {
  const { ticker, bars, fundamentals, financials, institutional, newsSentiment } = input;
  const closes = bars.map((b) => b.close);
  const lastBar = bars[bars.length - 1]!;
  const price = lastBar.close;

  const catalysts: string[] = [];
  const warnings: string[] = [];

  // ── 1. Structural Stage-2 & Volume Accumulation (0..30) ─────────────────
  const sma50 = sma(closes, 50);
  const sma200 = closes.length >= 200 ? sma(closes, 200) : null;
  const slope50 = maSlope(closes, 50, 10);
  const slope200 = closes.length >= 220 ? maSlope(closes, 200, 15) : null;
  const rsi14 = rsi(closes, 14);
  const obvDir = obvTrend(bars, 25);
  const atrPct = atrPercent(bars, 14) ?? 3.2;

  const yearSlice = bars.slice(-Math.min(252, bars.length));
  const high52w = fundamentals?.week52_high ?? Math.max(...yearSlice.map((b) => b.high));
  const low52w = fundamentals?.week52_low ?? Math.min(...yearSlice.map((b) => b.low));
  const dist52Low = low52w > 0 ? ((price - low52w) / low52w) * 100 : null;
  const dist52High = high52w > 0 ? ((price - high52w) / high52w) * 100 : null;
  const dist200 = sma200 && sma200 > 0 ? ((price - sma200) / sma200) * 100 : null;

  const recent10Vol =
    bars.slice(-10).reduce((s, b) => s + Math.max(0, b.volume), 0) / Math.max(1, Math.min(10, bars.length));
  const base50Vol =
    bars.slice(-50).reduce((s, b) => s + Math.max(0, b.volume), 0) / Math.max(1, Math.min(50, bars.length));
  const volRatio10v50 = base50Vol > 0 ? round(recent10Vol / base50Vol, 2) : null;
  const upDownVolRatio = computeUpDownVolumeRatio(bars, 40);

  let techScore = 8; // baseline
  if (sma200 != null) {
    if (price > sma200) {
      techScore += 6;
      if (dist200 !== null && dist200 <= 35) {
        techScore += 3;
        catalysts.push(`Early/mid Stage-2 uptrend (+${round(dist200, 1)}% above 200-DMA)`);
      } else if (dist200 !== null && dist200 > 110) {
        techScore -= 6;
        warnings.push(`Extended +${round(dist200, 0)}% above 200-DMA — higher pullback risk`);
      }
    } else if (dist200 !== null && dist200 < -8) {
      techScore -= 7;
      warnings.push(`Trading ${round(dist200, 1)}% below 200-DMA`);
    } else {
      techScore += 1; // coiling right underneath 200-DMA
    }
  } else if (sma50 != null && price > sma50) {
    techScore += 4;
  }

  if (sma50 != null && sma200 != null && sma50 > sma200) techScore += 4;
  if (slope50 !== null && slope50 > 0) techScore += 2;
  if (slope200 !== null && slope200 > 0) techScore += 2;

  if (volRatio10v50 !== null && volRatio10v50 >= 1.25) {
    techScore += 4;
    catalysts.push(`Volume expansion ${volRatio10v50}x (10D vs 50D avg)`);
  }
  if (upDownVolRatio !== null && upDownVolRatio >= 1.35) {
    techScore += 4;
    catalysts.push(`Accumulation footprint (up/down vol ratio ${upDownVolRatio}x)`);
  }
  if (obvDir === "rising") techScore += 2;

  if (dist52Low !== null && dist52Low >= 20 && dist52Low <= 160) techScore += 2;
  if (input.rs3m !== null && input.rs3m !== undefined && input.rs3m > 6) techScore += 2;
  if (input.rs6m !== null && input.rs6m !== undefined && input.rs6m > 12) techScore += 2;
  if (rsi14 !== null && rsi14 > 78) {
    techScore -= 3;
    warnings.push(`Weekly/Daily momentum stretched (RSI ${round(rsi14, 1)})`);
  }
  techScore = clamp(Math.round(techScore), 0, 30);

  // ── 2. Institutional FII / DII Quarterly Flows (0..25) ───────────────────
  let instScore = 12; // neutral default when XBRL unavailable
  if (institutional) {
    // Map institutional_score (0..100, neutral=50) -> 0..25
    const fiiQ = institutional.fii_change_qoq ?? 0;
    const diiQ = institutional.dii_change_qoq ?? 0;
    const fiiRel = institutional.fii_rel_change_qoq;
    const diiRel = institutional.dii_rel_change_qoq;
    const promQ = institutional.promoter_change_qoq;

    instScore = clamp(Math.round((institutional.institutional_score / 100) * 25), 0, 25);

    if (institutional.stance === "accumulating") {
      const fiiDesc = institutional.fii_change_qoq !== null
        ? `FII ${fiiQ >= 0 ? "+" : ""}${fiiQ.toFixed(2)}% stake${fiiRel !== null ? ` (${fiiRel >= 0 ? "+" : ""}${fiiRel.toFixed(1)}% QoQ)` : ""}`
        : null;
      const diiDesc = institutional.dii_change_qoq !== null
        ? `DII ${diiQ >= 0 ? "+" : ""}${diiQ.toFixed(2)}% stake${diiRel !== null ? ` (${diiRel >= 0 ? "+" : ""}${diiRel.toFixed(1)}% QoQ)` : ""}`
        : null;
      catalysts.push(
        `Institutional buying (${institutional.latest_quarter}): ${[fiiDesc, diiDesc].filter(Boolean).join(" · ")}`
      );
    } else if (institutional.stance === "distributing") {
      warnings.push(`Institutional selling (${institutional.latest_quarter}): ${institutional.summary}`);
    }

    if (promQ !== null && promQ >= 0.25) {
      instScore = clamp(instScore + 2, 0, 25);
      catalysts.push(`Promoter increased stake by +${promQ.toFixed(2)}%`);
    } else if (promQ !== null && promQ <= -3.0) {
      instScore = clamp(instScore - 4, 0, 25);
      warnings.push(`Promoter stake reduced by ${promQ.toFixed(2)}%`);
    }
  } else {
    warnings.push("NSE quarterly XBRL shareholding unavailable for this symbol");
  }

  // ── 3. Fundamental Quality & Turnaround Catalyst (0..30) ─────────────────
  const normFund: NormalizedFundamentals | null = fundamentals
    ? normalizeYahooFundamentals(fundamentals)
    : null;
  const normFin = financials ? normalizeFinancials(financials, "yahoo") : null;
  const fundIntel: FundamentalIntelligence = computeFundamentalIntelligence(normFund, normFin);
  const turnaround = detectEarningsTurnaround(financials);

  // Base from Fundamental Intelligence overall (0..100) -> 0..22
  let fundScore = (fundIntel.overall.score / 100) * 22;

  const revGrowthPct =
    fundamentals?.revenue_growth != null ? round(fundamentals.revenue_growth * 100, 1) : null;
  const roePct = fundamentals?.roe != null ? round(fundamentals.roe * 100, 1) : null;
  const dte = fundamentals?.debt_to_equity ?? null;

  if (turnaround.isTurnaround) {
    fundScore += 6;
    catalysts.push("Net profit turnaround (loss -> profitable FY)");
  }
  if (turnaround.revAccelerating || (revGrowthPct !== null && revGrowthPct >= 18)) {
    fundScore += 4;
    if (revGrowthPct !== null) catalysts.push(`Strong revenue growth (+${revGrowthPct}% YoY)`);
  }
  if (roePct !== null && roePct >= 16) {
    fundScore += 2;
    catalysts.push(`High capital efficiency (ROE ${roePct}%)`);
  } else if (roePct !== null && roePct < 5) {
    fundScore -= 2;
  }
  if (dte !== null && dte > 180 && !turnaround.isTurnaround) {
    fundScore -= 4;
    warnings.push(`Elevated leverage (Debt/Equity ${round(dte, 0)}%)`);
  }
  fundScore = clamp(Math.round(fundScore), 0, 30);

  // ── 4. Valuation Re-Rating Headroom (0..15) ──────────────────────────────
  const valSub = scoreValuationQuality(normFund);
  let valScore = (valSub.score / 100) * 12;
  if (
    fundamentals?.pe_trailing != null &&
    fundamentals?.pe_forward != null &&
    fundamentals.pe_forward > 0 &&
    fundamentals.pe_forward < fundamentals.pe_trailing * 0.85
  ) {
    valScore += 3;
    catalysts.push(
      `Forward earnings expansion (Trailing P/E ${round(fundamentals.pe_trailing, 1)} -> Forward ${round(fundamentals.pe_forward, 1)})`
    );
  } else if (fundamentals?.pe_trailing != null && fundamentals.pe_trailing > 90 && !turnaround.isTurnaround) {
    valScore -= 3;
    warnings.push(`Rich valuation multiple (P/E ${round(fundamentals.pe_trailing, 1)}x)`);
  }
  valScore = clamp(Math.round(valScore), 0, 15);

  // ── 5. News Sentiment Nudge (Optional, -4..+4) ──────────────────────────
  let newsDelta = 0;
  if (newsSentiment) {
    if (newsSentiment.avgScore >= 65) {
      newsDelta = 3;
      catalysts.push(`Positive news catalyst (${newsSentiment.avgScore}/100)`);
    } else if (newsSentiment.avgScore <= 35) {
      newsDelta = -4;
      warnings.push(`Negative news overhang (${newsSentiment.avgScore}/100)`);
    }
  }

  const totalScore = clamp(techScore + instScore + fundScore + valScore + newsDelta, 0, 100);

  // ── Stage & Conviction Classification ────────────────────────────────────
  const nearOrAbove200 =
    sma200 == null ? (sma50 != null && price > sma50) : price >= sma200 * 0.96;
  const aboveRisingTrend =
    (sma200 == null || price > sma200) &&
    (sma50 == null || price >= sma50 * 0.97) &&
    (dist200 === null || dist200 <= 70);
  const volumeIgniting =
    (volRatio10v50 !== null && volRatio10v50 >= 1.2) ||
    (upDownVolRatio !== null && upDownVolRatio >= 1.3);

  let stage: LongTermStage = "WAIT";
  if (aboveRisingTrend && volumeIgniting && instScore >= 12 && (rsi14 === null || (rsi14 >= 48 && rsi14 <= 80))) {
    stage = "BREAKOUT_IGNITION";
  } else if (nearOrAbove200 && fundScore >= 16 && instScore >= 12) {
    stage = "COMPOUNDER_UPTREND";
  } else if (
    (turnaround.isTurnaround || turnaround.revAccelerating || instScore >= 16) &&
    dist52Low !== null &&
    dist52Low >= 12 &&
    (dist200 === null || dist200 >= -15)
  ) {
    stage = "TURNAROUND_WATCH";
  }

  let conviction: LongTermConviction = "AVOID";
  if (totalScore >= 70 && stage !== "WAIT" && instScore >= 12) {
    conviction = "HIGH_CONVICTION";
  } else if (totalScore >= 56 && stage !== "WAIT") {
    conviction = "POTENTIAL_RADAR";
  } else if (totalScore >= 42) {
    conviction = "WATCHLIST";
  }

  // ── Structural 3–12 Month Accumulation Zone & Re-Rating Targets ──────────
  const swings = findSwingLows(bars.slice(-90), 5, 4);
  const recentSwingLow = swings.length > 0 ? Math.min(...swings.map((s) => s.price)) : null;
  const supportCandidates = [sma50, sma200, recentSwingLow].filter(
    (v): v is number => typeof v === "number" && v > 0 && v < price * 0.96
  );
  const nearestSupport = supportCandidates.length > 0 ? Math.max(...supportCandidates) : price * 0.88;

  const entryLow = round(Math.max(price * 0.94, sma50 ? Math.min(price * 0.97, sma50 * 1.01) : price * 0.95));
  const entryHigh = round(price * 1.02);

  // Structural stop: 8% to 18% below entryLow
  const rawStop = Math.min(nearestSupport * 0.97, entryLow * (1 - clamp(atrPct * 3.2, 8, 17) / 100));
  const structuralStop = round(Math.max(entryLow * 0.82, Math.min(entryLow * 0.92, rawStop)));
  const midEntry = (entryLow + entryHigh) / 2;
  const riskPct = round(((midEntry - structuralStop) / midEntry) * 100, 1);

  const volBoost = clamp(atrPct / 3, 0.85, 1.5);
  const convictionMult = totalScore >= 72 ? 1.2 : totalScore >= 60 ? 1.05 : 0.9;
  const upside3_6m = round(clamp(26 * volBoost * convictionMult, 20, 48), 1);
  const upside6_12m = round(clamp(55 * volBoost * convictionMult, 42, 105), 1);

  const target3_6m = round(midEntry * (1 + upside3_6m / 100));
  const target6_12m = round(midEntry * (1 + upside6_12m / 100));
  const riskReward = riskPct > 0 ? round(upside3_6m / riskPct, 2) : 2.0;

  return {
    ticker: ticker.toUpperCase(),
    name: input.name || fundamentals?.name || ticker.toUpperCase(),
    sector: fundamentals?.sector ?? null,
    current_price: round(price),
    multibagger_score: totalScore,
    conviction,
    stage,
    horizon: "3–12 Months",
    pillars: {
      technical: techScore,
      institutional: instScore,
      fundamental: fundScore,
      valuation: valScore,
    },
    institutional: {
      available: institutional !== null && institutional !== undefined,
      stance: institutional?.stance ?? "unavailable",
      latest_quarter: institutional?.latest_quarter ?? null,
      fii_curr_pct: institutional?.fii_curr_pct ?? null,
      fii_change_qoq: institutional?.fii_change_qoq ?? null,
      fii_rel_change_qoq: institutional?.fii_rel_change_qoq ?? null,
      dii_curr_pct: institutional?.dii_curr_pct ?? null,
      dii_change_qoq: institutional?.dii_change_qoq ?? null,
      dii_rel_change_qoq: institutional?.dii_rel_change_qoq ?? null,
      promoter_curr_pct: institutional?.promoter_curr_pct ?? null,
      promoter_change_qoq: institutional?.promoter_change_qoq ?? null,
      summary: institutional?.summary ?? "NSE XBRL shareholding filing unavailable",
    },
    plan: {
      entry_low: entryLow,
      entry_high: entryHigh,
      structural_stop: structuralStop,
      target_3_6m: target3_6m,
      target_6_12m: target6_12m,
      upside_3_6m_pct: upside3_6m,
      upside_6_12m_pct: upside6_12m,
      risk_pct: riskPct,
      risk_reward: riskReward,
    },
    metrics: {
      sma50: sma50 == null ? null : round(sma50),
      sma200: sma200 == null ? null : round(sma200),
      dist_52w_low_pct: dist52Low == null ? null : round(dist52Low, 1),
      dist_52w_high_pct: dist52High == null ? null : round(dist52High, 1),
      dist_200dma_pct: dist200 == null ? null : round(dist200, 1),
      vol_ratio_10v50: volRatio10v50,
      up_down_vol_ratio: upDownVolRatio,
      rsi14: rsi14 == null ? null : round(rsi14, 1),
      rs_3m: input.rs3m ?? null,
      rs_6m: input.rs6m ?? null,
      pe: fundamentals?.pe_trailing != null ? round(fundamentals.pe_trailing, 1) : null,
      roe_pct: roePct,
      revenue_growth_pct: revGrowthPct,
      debt_to_equity: dte != null ? round(dte, 1) : null,
      market_cap_cr:
        fundamentals?.market_cap != null ? round(fundamentals.market_cap / 1e7, 0) : null,
    },
    catalysts: catalysts.slice(0, 6),
    warnings: warnings.slice(0, 4),
    news_sentiment: newsSentiment ?? null,
  };
}

async function scanTickerInternal(
  ticker: string,
  niftyCloses: number[],
  withNews: boolean
): Promise<LongTermCandidate | null> {
  return cached(`long-term:v1:${withNews ? "full" : "scan"}:${ticker}`, 30 * 60 * 1000, async () => {
    const provider = getProvider();
    const [bars, fundamentals, financials, institutional] = await Promise.all([
      provider.getHistoryOHLCV(ticker, "2y").catch(() => [] as OHLCVBar[]),
      provider.getFundamentals(ticker).catch(() => null),
      provider.getFinancials(ticker).catch(() => null),
      getTickerInstitutionalSignal(ticker).catch(() => null),
    ]);

    if (bars.length < 90) return null;

    const closes = bars.map((b) => b.close);
    const rs = niftyCloses.length >= 66
      ? await computeRelativeStrength(closes, niftyCloses).catch(() => null)
      : null;

    let newsSentiment: LongTermAnalysisInput["newsSentiment"] = null;
    if (withNews) {
      try {
        const items = await Promise.race([
          fetchTickerNews(ticker),
          new Promise<[]>((resolve) => setTimeout(() => resolve([]), 3500)),
        ]);
        if (items.length > 0) {
          const sent = await Promise.race([
            scoreSentiment(items.slice(0, 8)),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
          ]);
          if (sent) {
            const avgScore = Math.round(sent.aggregate.avgScore);
            const label = sent.aggregate.label;
            newsSentiment = {
              label,
              avgScore,
              count: sent.headlines.length,
              topHeadline: sent.headlines[0]?.title ?? null,
            };
          }
        }
      } catch {
        newsSentiment = null;
      }
    }

    return analyzeLongTermCandidate({
      ticker,
      name: fundamentals?.name,
      bars,
      fundamentals,
      financials,
      institutional,
      niftyCloses,
      rs3m: rs?.relative3m ?? null,
      rs6m: rs?.relative6m ?? null,
      newsSentiment,
    });
  });
}

export async function scanLongTermTicker(ticker: string): Promise<LongTermCandidate | null> {
  const clean = ticker.trim().toUpperCase();
  if (!clean || !isValidStock(clean)) return null;
  const niftyCloses = await fetchNiftyCloses().catch(() => [] as number[]);
  return scanTickerInternal(clean, niftyCloses, true);
}

export async function scanLongTermUniverse(
  universe: UniverseSource = "midcap100",
  offset = 0,
  limit = 20,
  signal?: AbortSignal
): Promise<LongTermScanResponse> {
  const throwIfAborted = () => {
    if (signal?.aborted) throw new DOMException("Long-term scan aborted", "AbortError");
  };
  throwIfAborted();

  const [rawTickers, niftyCloses] = await Promise.all([
    getUniverse(universe),
    fetchNiftyCloses().catch(() => [] as number[]),
  ]);

  const allTickers = [...new Set(rawTickers.map((t) => t.trim().toUpperCase()).filter((t) => t && isValidStock(t)))];
  const safeOffset = Math.max(0, offset);
  const safeLimit = Math.max(1, Math.min(30, limit));
  const slice = allTickers.slice(safeOffset, safeOffset + safeLimit);
  const nextOffset = safeOffset + slice.length < allTickers.length ? safeOffset + slice.length : null;

  const results: LongTermCandidate[] = [];
  const failed: string[] = [];

  for (let i = 0; i < slice.length; i += 5) {
    throwIfAborted();
    const batch = slice.slice(i, i + 5);
    const settled = await Promise.allSettled(
      batch.map((sym) => scanTickerInternal(sym, niftyCloses, false))
    );
    settled.forEach((res, idx) => {
      const sym = batch[idx]!;
      if (res.status === "fulfilled" && res.value) {
        results.push(res.value);
      } else {
        failed.push(sym);
      }
    });
  }

  results.sort((a, b) => b.multibagger_score - a.multibagger_score);

  return {
    universe,
    scanned: slice.length,
    total: allTickers.length,
    offset: safeOffset,
    next_offset: nextOffset,
    results,
    failed,
    generated_at: new Date().toISOString(),
  };
}
