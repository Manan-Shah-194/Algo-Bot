import { generateResponse, type LLMMessage } from "../chatbot/llm";
import {
  scanNextDayPicks,
  type NextDayScanResult,
  type StockSignal,
  type NewsSentimentSummary,
  type ScanScope,
} from "./scanner";
import { getLastTradingDate, getTargetDate, isTradingDateISO } from "./nse-data";
import {
  gradePendingPredictions,
  savePredictions,
  getAccuracyStats,
  getLockedReport,
  getLatestLockedReport,
  saveLockedReport,
  getPredictionsForDate,
  currentISTClock,
  isFinalizedAfter7PM,
  type AccuracyStats,
  type PredictionStatus,
  type SavePredictionInput,
} from "./tracker";
import type { MarketRegime } from "../regime";
import type { SectorPrediction } from "./sectors";
import { cached, clearCache } from "../cache";

const AI_PICK_TTL = 20 * 60 * 1000; // 20 min

export interface AINextDayPick {
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: "high" | "medium" | "low";
  entry_price: number;
  entry_zone?: string;
  stop_loss_price?: number;
  target_price?: number;
  support?: number | null;
  resistance?: number | null;
  expected_move_pct: { low: number; mid: number; high: number };
  entry_strategy: string;
  stop_loss_pct: number;
  target_pct: number;
  risk_reward: number;
  reasoning: string;
  key_factors: string[];
  news_sentiment?: NewsSentimentSummary;
  chart_patterns?: string[];
  indicators?: {
    rsi14: number | null;
    volume_surge: number;
    atr_pct: number | null;
  };
  live_status?: PredictionStatus;
  live_price?: number | null;
  live_return_pct?: number | null;
  day_high?: number | null;
  day_low?: number | null;
}

export interface AINextDayReport {
  scan_time: string;
  market_date: string;
  target_date: string;
  data_from_date: string;
  data_source?: "nse" | "yahoo_fallback";
  scope?: ScanScope;
  locked?: boolean;
  locked_at?: string;
  pending_next_scan_note?: string;
  market_outlook: string;
  market_breadth: { advances: number; declines: number; unchanged: number };
  market_regime: MarketRegime | null;
  top_sectors?: SectorPrediction[];
  fii_dii_summary: string;
  total_scanned: number;
  top_bullish: AINextDayPick[];
  top_bearish: AINextDayPick[];
  raw_bullish_count: number;
  raw_bearish_count: number;
  disclaimer: string;
  model_source?: "gemini" | "groq" | "deterministic";
  validation_note?: string;
  diagnostics?: NextDayScanResult["diagnostics"];
  accuracy?: AccuracyStats;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildScanSummary(scan: NextDayScanResult, fiiDii: { fii_net: number; dii_net: number } | null): string {
  const lines: string[] = [];

  lines.push(`Market Date: ${scan.market_date}`);
  lines.push(`Total Stocks Scanned: ${scan.total_scanned}`);
  lines.push(`Market Breadth: ${scan.market_breadth.advances} advances, ${scan.market_breadth.declines} declines, ${scan.market_breadth.unchanged} unchanged`);
  const advDecRatio = scan.market_breadth.declines > 0 ? (scan.market_breadth.advances / scan.market_breadth.declines).toFixed(2) : "∞";
  lines.push(`Advance/Decline Ratio: ${advDecRatio}`);
  if (scan.market_regime) {
    lines.push(`NIFTY Market Regime: ${scan.market_regime.regime} (${scan.market_regime.confidence}% confidence, trend ${scan.market_regime.trend_direction}, vol ${scan.market_regime.volatility_state})`);
  }

  if (scan.top_sectors.length > 0) {
    lines.push("\n--- TOP SECTORS FOR TOMORROW ---");
    for (const sec of scan.top_sectors.slice(0, 6)) {
      lines.push(
        `${sec.sector}: ${sec.direction.toUpperCase()} (Momentum ${sec.momentum_score}, Activity ${sec.activity_score}, Avg ${sec.avg_change_pct >= 0 ? "+" : ""}${sec.avg_change_pct}%, Breadth ${sec.advancing}/${sec.stock_count}) — ${sec.expected_move_bias}`
      );
    }
  }

  if (fiiDii) {
    lines.push(`\nFII/FPI Net: ₹${fiiDii.fii_net.toFixed(0)} Cr (${fiiDii.fii_net >= 0 ? "BUYING" : "SELLING"})`);
    lines.push(`DII Net: ₹${fiiDii.dii_net.toFixed(0)} Cr (${fiiDii.dii_net >= 0 ? "BUYING" : "SELLING"})`);
  }

  function formatPick(s: StockSignal): string {
    const snap = s.technicalSnapshot;
    const news = s.newsSentiment;
    const parts = [
      `${s.symbol}: Close ₹${s.close} (Day Range ₹${s.low.toFixed(2)}–₹${s.high.toFixed(2)}, ${s.changePct >= 0 ? "+" : ""}${s.changePct.toFixed(1)}%)`,
      `Score: ${s.totalScore}`,
      `Close Strength: ${s.closeStrength}/100`,
      s.deliveryPct !== null ? `Delivery: ${s.deliveryPct.toFixed(0)}%` : null,
      `20D Volume Surge: ${s.volumeSurge.toFixed(1)}x`,
      snap?.rsi14 != null ? `RSI14: ${snap.rsi14}` : null,
      snap?.atrPct != null ? `ATR: ${snap.atrPct}% (₹${snap.atrRupees})` : null,
      snap?.support != null ? `Support: ₹${snap.support}` : null,
      snap?.resistance != null ? `Resistance: ₹${snap.resistance}` : null,
      snap ? `Chart Levels: SL ₹${snap.suggestedSlPrice} (${snap.suggestedSlPct}%), Target ₹${snap.suggestedTargetPrice} (${snap.suggestedTargetPct}%)` : null,
      snap?.macdSignal && snap.macdSignal !== "neutral" ? `MACD: ${snap.macdSignal}` : null,
      snap?.isBreakout ? "Breakout: YES" : null,
      snap?.isBreakdown ? "Breakdown: YES" : null,
      snap?.patterns.length ? `Patterns: ${snap.patterns.join(", ")}` : null,
      news && news.count > 0 ? `News: ${news.label} (${news.avgScore}/100 across ${news.count} articles${news.topHeadlines[0] ? `, e.g. "${news.topHeadlines[0].title.slice(0, 70)}"` : ""})` : null,
      `Historical: ${s.factors.historical.signal}`,
      s.bulkDeals.length > 0 ? `Bulk deals: ${s.bulkDeals.map(d => `${d.type} by ${d.client}`).join(", ")}` : null,
      s.blockDeals.length > 0 ? `Block deals: ${s.blockDeals.map(d => `${d.type} by ${d.client}`).join(", ")}` : null,
      `Reasons: ${s.reasons.join("; ")}`,
    ].filter(Boolean);
    return parts.join(" | ");
  }

  if (scan.bullish_picks.length > 0) {
    lines.push(`\n--- TOP BULLISH CANDIDATES (${scan.bullish_picks.length}) ---`);
    for (const p of scan.bullish_picks.slice(0, 15)) lines.push(formatPick(p));
  }

  if (scan.bearish_picks.length > 0) {
    lines.push(`\n--- TOP BEARISH CANDIDATES (${scan.bearish_picks.length}) ---`);
    for (const p of scan.bearish_picks.slice(0, 15)) lines.push(formatPick(p));
  }

  return lines.join("\n");
}

const SYSTEM_PROMPT = `You are an expert Indian stock market analyst specializing in next-day momentum predictions using technicals, chart patterns, news catalysts, and NSE end-of-day institutional data.

You analyze:
1. News sentiment & catalysts (positive/negative headlines — avoid recommending stocks with conflicting strong negative/positive news unless explicitly hedged).
2. Chart & graph patterns (breakouts, breakdowns, Cup & Handle, Flags, Triangles, Double Top/Bottom, RSI, MACD, Support/Resistance levels, ATR volatility).
3. NSE closing strength, 20-day volume surge, delivery percentage, bulk/block deals, FII/DII flows, and NIFTY market regime.

You MUST respond in valid JSON (no markdown, no code fences) with this exact structure:
{
  "market_outlook": "<1-2 sentence market outlook for tomorrow based on regime, breadth, FII/DII, and news flow>",
  "fii_dii_summary": "<1 sentence on FII/DII impact>",
  "top_bullish": [
    {
      "symbol": "SYMBOL",
      "conviction": "high" | "medium" | "low",
      "expected_move_pct": {"low": <number>, "mid": <number>, "high": <number>},
      "entry_strategy": "<specific entry plan referencing exact ₹ prices, support/resistance, and gap rules>",
      "stop_loss_pct": <number in realistic 1-day range 1.0 to 2.4 anchored to chart SL/ATR>,
      "target_pct": <number in realistic 1-day range 1.8 to 4.8 anchored to resistance/ATR>,
      "risk_reward": <number, e.g. 2.1>,
      "reasoning": "<2-3 sentences citing news, chart pattern/indicators, support/resistance, and volume/delivery>",
      "key_factors": ["factor1", "factor2", "factor3"]
    }
  ],
  "top_bearish": [same structure as bullish]
}

Rules:
1. Pick max 5 bullish and 5 bearish — QUALITY over quantity. Skip if nothing is convincing.
2. High conviction = 3+ aligned dimensions (news catalyst + chart/momentum + volume/delivery). Medium = 2 dimensions. Low = 1 dimension.
3. Anchor stop_loss_pct (1.0%–2.4%) and target_pct (1.8%–4.8%) to each stock's supplied Chart Levels (Support/Resistance & ATR) for realistic 1-day BTST swings — vary them per stock and keep R:R >= 1.5:1.
4. Penalize or skip bullish candidates with strong negative news, >+6% daily spike, or overbought RSI > 74, and skip bearish candidates with strong positive news, <-6% crash, or oversold RSI < 26.
5. Select symbols ONLY from the candidate lists supplied in the user message. Never invent a symbol.
6. This is for BTST (Buy Today Sell Tomorrow) or next-day intraday plays.`;

function enrichPickWithSignal(pick: AINextDayPick, candidate: StockSignal): AINextDayPick {
  const snap = candidate.technicalSnapshot;
  const price = candidate.close;
  const band = snap?.atrRupees ? Math.min(price * 0.008, snap.atrRupees * 0.25) : price * 0.004;
  const entryLow = round2(price - band);
  const entryHigh = round2(price + band);

  const slPct = pick.stop_loss_pct;
  const tgtPct = pick.target_pct;
  const slPrice = candidate.direction === "bullish"
    ? round2(price * (1 - slPct / 100))
    : round2(price * (1 + slPct / 100));
  const tgtPrice = candidate.direction === "bullish"
    ? round2(price * (1 + tgtPct / 100))
    : round2(price * (1 - tgtPct / 100));

  return {
    ...pick,
    entry_price: round2(price),
    entry_zone: `₹${entryLow.toLocaleString("en-IN")} – ₹${entryHigh.toLocaleString("en-IN")}`,
    stop_loss_price: slPrice,
    target_price: tgtPrice,
    support: snap?.support ?? null,
    resistance: snap?.resistance ?? null,
    news_sentiment: candidate.newsSentiment,
    chart_patterns: snap?.patterns ?? [],
    indicators: {
      rsi14: snap?.rsi14 ?? null,
      volume_surge: candidate.volumeSurge,
      atr_pct: snap?.atrPct ?? null,
    },
  };
}

async function persistAndLoadAccuracy(report: AINextDayReport): Promise<AccuracyStats> {
  const modelSource = report.model_source || "deterministic";
  const toSave: SavePredictionInput[] = [...report.top_bullish, ...report.top_bearish].map(p => ({
    target_date: report.target_date,
    data_from_date: report.data_from_date,
    symbol: p.symbol,
    direction: p.direction,
    conviction: p.conviction,
    entry_price: p.entry_price,
    stop_loss_pct: p.stop_loss_pct,
    target_pct: p.target_pct,
    expected_mid_pct: p.expected_move_pct.mid,
    confidence: p.conviction === "high" ? 80 : p.conviction === "medium" ? 60 : 40,
    model_source: modelSource,
    factors: {
      key_factors: p.key_factors,
      news: p.news_sentiment?.label ?? null,
      patterns: p.chart_patterns ?? [],
      stop_loss_price: p.stop_loss_price ?? null,
      target_price: p.target_price ?? null,
    },
  }));

  await savePredictions(toSave, report.target_date);
  return getAccuracyStats();
}

async function attachLiveStatusAndAccuracy(report: AINextDayReport): Promise<AINextDayReport> {
  const [preds, accuracy] = await Promise.all([
    getPredictionsForDate(report.target_date),
    getAccuracyStats(),
  ]);

  const predMap = new Map(preds.map(p => [`${p.symbol}:${p.direction}`, p]));
  const attach = (pick: AINextDayPick): AINextDayPick => {
    const p = predMap.get(`${pick.symbol.toUpperCase()}:${pick.direction}`);
    if (!p) return pick;
    return {
      ...pick,
      live_status: p.status,
      live_price: p.actual_close,
      live_return_pct: p.actual_return_pct,
      day_high: p.actual_high,
      day_low: p.actual_low,
    };
  };

  return {
    ...report,
    top_bullish: report.top_bullish.map(attach),
    top_bearish: report.top_bearish.map(attach),
    accuracy,
  };
}

export async function getLockedAINextDayPicks(scope: ScanScope = "all_nse"): Promise<{
  locked: boolean;
  report: AINextDayReport | null;
  accuracy: AccuracyStats;
}> {
  const targetDate = getTargetDate();
  const { iso: today, hours, minutes } = currentISTClock();
  const totalMinutes = hours * 60 + minutes;
  const inPostCloseWaitWindow = totalMinutes >= 15 * 60 + 35 && totalMinutes < 19 * 60;
  const isPost7PMTradingDay = totalMinutes >= 19 * 60 && isTradingDateISO(today);

  let existing = await getLockedReport(targetDate, scope);
  let pendingNote: string | undefined;

  if (existing && isPost7PMTradingDay && !isFinalizedAfter7PM(existing.locked_at, today)) {
    pendingNote =
      "Refreshing tonight's 7:00 PM IST All-NSE (2,000+ stocks) EOD Bhavcopy picks in the background — refresh in ~60 seconds (or open Tomorrow's Picks).";
    void generateAINextDayPicks(scope, { force: true, lock: true }).catch(() => {});
  } else if (!existing && inPostCloseWaitWindow) {
    existing = await getLatestLockedReport(scope);
    if (existing) {
      pendingNote =
        "Today's picks stay locked until the 7:00 PM IST All-NSE (2,000+ stocks) auto-scan completes. Check back post 7:00 PM IST for final NSE Bhavcopy picks (or click Force Re-scan to preview early).";
    }
  } else if (!existing && isPost7PMTradingDay) {
    void generateAINextDayPicks(scope, { force: true, lock: true }).catch(() => {});
    existing = await getLatestLockedReport(scope);
    if (existing) {
      pendingNote =
        "Running tonight's 7:00 PM IST All-NSE (2,000+ stocks) EOD Bhavcopy scan in the background — refresh shortly.";
    }
  }

  if (!existing) {
    return {
      locked: false,
      report: null,
      accuracy: await getAccuracyStats(),
    };
  }
  await gradePendingPredictions();
  const report = await attachLiveStatusAndAccuracy({
    ...existing.report,
    locked: existing.locked && (!isPost7PMTradingDay || isFinalizedAfter7PM(existing.locked_at, today)),
    locked_at: existing.locked_at,
    ...(pendingNote ? { pending_next_scan_note: pendingNote } : {}),
  });
  return {
    locked: Boolean(report.locked),
    report,
    accuracy: report.accuracy ?? (await getAccuracyStats()),
  };
}

export async function generateAINextDayPicks(
  scope: ScanScope = "all_nse",
  options?: { force?: boolean; lock?: boolean }
): Promise<AINextDayReport> {
  const dataDate = getLastTradingDate();
  const targetDate = getTargetDate();
  const force = Boolean(options?.force);
  const { iso: today, hours, minutes } = currentISTClock();
  const totalMinutes = hours * 60 + minutes;
  const inPostCloseWaitWindow = totalMinutes >= 15 * 60 + 35 && totalMinutes < 19 * 60;
  const isPost7PMTradingDay = totalMinutes >= 19 * 60 && isTradingDateISO(today);

  // Refresh live intraday / EOD status on existing predictions
  await gradePendingPredictions();

  // If a finalized locked report already exists for this target_date + scope, keep it constant.
  // Any preview generated before 7:00 PM IST on the same day is superseded once 7:00 PM IST passes.
  if (!force) {
    const existing = await getLockedReport(targetDate, scope);
    if (existing) {
      const stalePre7PM = isPost7PMTradingDay && !isFinalizedAfter7PM(existing.locked_at, today);
      if (!stalePre7PM) {
        return attachLiveStatusAndAccuracy({
          ...existing.report,
          locked: existing.locked,
          locked_at: existing.locked_at,
        });
      }
      clearCache(`next_day_scan:v9:${scope}:`);
      clearCache(`ai_next_day_picks:v9:${scope}:`);
    }

    // Between 15:35 IST and 19:00 IST, keep the latest locked report visible until 7 PM IST auto-scan runs
    if (inPostCloseWaitWindow) {
      const latest = await getLatestLockedReport(scope);
      if (latest) {
        return attachLiveStatusAndAccuracy({
          ...latest.report,
          locked: latest.locked,
          locked_at: latest.locked_at,
          pending_next_scan_note:
            "Today's picks stay locked until the 7:00 PM IST All-NSE (2,000+ stocks) auto-scan completes. NSE Bhavcopy & EOD data update around 6:30–7:00 PM IST — check post 7:00 PM (or click Force Re-scan for an early preview).",
        });
      }
    }
  } else {
    clearCache(`next_day_scan:v9:${scope}:`);
    clearCache(`ai_next_day_picks:v9:${scope}:`);
  }

  const report = await cached<AINextDayReport>(`ai_next_day_picks:v9:${scope}:${dataDate}:${targetDate}`, AI_PICK_TTL, async () => {
    const scan = await scanNextDayPicks(scope);
    const fiiDii = scan.fii_dii ? { fii_net: scan.fii_dii.fii_net, dii_net: scan.fii_dii.dii_net } : null;

    if (scan.total_scanned === 0) {
      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        data_source: scan.data_source,
        scope,
        market_outlook: "Market data could not be fetched right now. Try refreshing in a few minutes.",
        market_breadth: scan.market_breadth,
        market_regime: scan.market_regime,
        top_sectors: scan.top_sectors,
        fii_dii_summary: "FII/DII data not available.",
        total_scanned: 0,
        top_bullish: [],
        top_bearish: [],
        raw_bullish_count: 0,
        raw_bearish_count: 0,
        disclaimer: "This is AI-generated analysis for educational purposes only. Not investment advice.",
        model_source: "deterministic",
        validation_note: "No eligible NSE equity/ETF candidates were available.",
        diagnostics: scan.diagnostics,
      };
    }

    const summary = buildScanSummary(scan, fiiDii);

    const messages: LLMMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Analyze today's NSE closing data, news, and chart patterns and give me your top picks for tomorrow:\n\n${summary}` },
    ];

    try {
      const response = await generateResponse(messages, {
        temperature: 0.2,
        max_tokens: 3000,
        response_mime_type: "application/json",
      });
      const cleaned = response.content.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
      const parsed = JSON.parse(cleaned);

      const bullishCandidates = new Map(scan.bullish_picks.map(p => [p.symbol, p]));
      const bearishCandidates = new Map(scan.bearish_picks.map(p => [p.symbol, p]));
      const mapPick = (p: any, dir: "bullish" | "bearish"): AINextDayPick | null => {
        const symbol = String(p?.symbol || "").trim().toUpperCase();
        const candidate = (dir === "bullish" ? bullishCandidates : bearishCandidates).get(symbol);
        if (!candidate) return null;
        const snap = candidate.technicalSnapshot;
        const rawStop = Number(p.stop_loss_pct);
        const rawTarget = Number(p.target_pct);
        const stop = Number.isFinite(rawStop) && rawStop > 0 ? Math.min(2.5, Math.max(0.8, rawStop)) : (snap?.suggestedSlPct ?? 1.8);
        const target = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.min(5.0, Math.max(1.5, rawTarget)) : (snap?.suggestedTargetPct ?? 3.2);
        const expected = p.expected_move_pct || {};
        const low = Number(expected.low);
        const mid = Number(expected.mid);
        const high = Number(expected.high);
        if (![low, mid, high].every(Number.isFinite) || target / stop < 1.5) return null;
        const sign = dir === "bearish" ? -1 : 1;
        return enrichPickWithSignal({
          symbol,
          direction: dir,
          conviction: p.conviction === "high" || p.conviction === "medium" ? p.conviction : "low",
          entry_price: candidate.close,
          expected_move_pct: {
            low: Math.min(Math.abs(low), stop) * sign,
            mid: Math.min(Math.abs(mid), target * 0.7) * sign,
            high: Math.min(Math.abs(high), target) * sign,
          },
          entry_strategy: String(p.entry_strategy || `Watch ₹${candidate.close.toFixed(2)} open; avoid chasing gaps >1%.`).slice(0, 260),
          stop_loss_pct: Math.round(stop * 10) / 10,
          target_pct: Math.round(target * 10) / 10,
          risk_reward: Math.round((target / stop) * 10) / 10,
          reasoning: String(p.reasoning || candidate.reasons.join(". ")).slice(0, 600),
          key_factors: Array.isArray(p.key_factors) ? p.key_factors.map(String).slice(0, 4) : candidate.reasons.slice(0, 4),
        }, candidate);
      };

      const bullish = (parsed.top_bullish || []).map((p: any) => mapPick(p, "bullish")).filter(Boolean).slice(0, 5) as AINextDayPick[];
      const bearish = (parsed.top_bearish || []).map((p: any) => mapPick(p, "bearish")).filter(Boolean).slice(0, 5) as AINextDayPick[];
      if (bullish.length === 0 && bearish.length === 0 && (scan.bullish_picks.length > 0 || scan.bearish_picks.length > 0)) {
        throw new Error("AI output did not pass candidate and risk validation");
      }

      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        data_source: scan.data_source,
        scope,
        market_outlook: parsed.market_outlook || "Market outlook not available.",
        market_breadth: scan.market_breadth,
        market_regime: scan.market_regime,
        top_sectors: scan.top_sectors,
        fii_dii_summary: parsed.fii_dii_summary || "FII/DII data not available.",
        total_scanned: scan.total_scanned,
        top_bullish: bullish,
        top_bearish: bearish,
        raw_bullish_count: scan.bullish_picks.length,
        raw_bearish_count: scan.bearish_picks.length,
        disclaimer: "This is AI-generated analysis for educational purposes only. Not investment advice. Always do your own research.",
        model_source: response.provider === "groq" ? "groq" : "gemini",
        validation_note: "AI picks combined NSE data, 20D volume, chart patterns, support/resistance levels, market regime, and news sentiment (min 1.5:1 R:R).",
        diagnostics: scan.diagnostics,
      };
    } catch (error) {
      console.warn("Next-day AI output unavailable or failed validation; using deterministic validated candidates:", (error as Error).message);
      const mapSignal = (s: StockSignal): AINextDayPick => {
        const snap = s.technicalSnapshot;
        const sl = snap?.suggestedSlPct ?? 2;
        const tgt = snap?.suggestedTargetPct ?? 3.5;
        const slPrice = snap?.suggestedSlPrice ?? round2(s.close * (s.direction === "bullish" ? 1 - sl / 100 : 1 + sl / 100));
        const tgtPrice = snap?.suggestedTargetPrice ?? round2(s.close * (s.direction === "bullish" ? 1 + tgt / 100 : 1 - tgt / 100));

        const strategy = s.direction === "bullish"
          ? `Look for entry near ₹${s.close.toFixed(2)} (hold above ₹${(snap?.support ?? s.low).toFixed(2)} support); avoid gap-ups above ₹${round2(s.close * 1.015).toFixed(2)}. SL ₹${slPrice.toFixed(2)}, Target ₹${tgtPrice.toFixed(2)}.`
          : `Short on bounce below ₹${(snap?.resistance ?? s.high).toFixed(2)} resistance or breakdown below ₹${s.low.toFixed(2)}; avoid chasing gap-downs below ₹${round2(s.close * 0.985).toFixed(2)}. SL ₹${slPrice.toFixed(2)}, Target ₹${tgtPrice.toFixed(2)}.`;

        return enrichPickWithSignal({
          symbol: s.symbol,
          direction: s.direction,
          conviction: s.confidence >= 70 ? "high" : s.confidence >= 45 ? "medium" : "low",
          entry_price: s.close,
          expected_move_pct: {
            low: Math.round(sl * 0.45 * 10) / 10 * (s.direction === "bearish" ? -1 : 1),
            mid: Math.round(tgt * 0.65 * 10) / 10 * (s.direction === "bearish" ? -1 : 1),
            high: tgt * (s.direction === "bearish" ? -1 : 1),
          },
          entry_strategy: strategy,
          stop_loss_pct: sl,
          target_pct: tgt,
          risk_reward: Math.round((tgt / sl) * 10) / 10,
          reasoning: s.reasons.join(". "),
          key_factors: s.reasons.slice(0, 4),
        }, s);
      };

      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        data_source: scan.data_source,
        scope,
        market_outlook: `${scan.market_breadth.advances > scan.market_breadth.declines ? "Positive" : "Negative"} breadth (${scan.market_breadth.advances}A/${scan.market_breadth.declines}D)${scan.market_regime ? ` · NIFTY Regime: ${scan.market_regime.regime}` : ""}. ${scan.bullish_picks.length} bullish and ${scan.bearish_picks.length} bearish signals detected.`,
        market_breadth: scan.market_breadth,
        market_regime: scan.market_regime,
        top_sectors: scan.top_sectors,
        fii_dii_summary: fiiDii ? `FII net ₹${fiiDii.fii_net.toFixed(0)} Cr, DII net ₹${fiiDii.dii_net.toFixed(0)} Cr` : "Not available",
        total_scanned: scan.total_scanned,
        top_bullish: scan.bullish_picks.slice(0, 5).map(mapSignal),
        top_bearish: scan.bearish_picks.slice(0, 5).map(mapSignal),
        raw_bullish_count: scan.bullish_picks.length,
        raw_bearish_count: scan.bearish_picks.length,
        disclaimer: "This is algorithm-generated analysis (AI unavailable). Not investment advice.",
        model_source: "deterministic",
        validation_note: "Deterministic multi-factor candidates anchored to swing support/resistance, ATR, 20D volume, chart patterns, news, and regime.",
        diagnostics: scan.diagnostics,
      };
    }
  });

  await persistAndLoadAccuracy(report);
  const locked = options?.lock ?? !inPostCloseWaitWindow;
  if (report.total_scanned > 0) {
    await saveLockedReport(report, scope, locked);
    await gradePendingPredictions();
  }

  return attachLiveStatusAndAccuracy({
    ...report,
    locked,
    locked_at: new Date().toISOString(),
  });
}
