import { cached } from "../cache";
import { all } from "../db";
import { getProvider } from "../data-providers";
import type { Candle } from "../data-providers/types";
import { bollingerBands, macd, rsi, sma, type OHLCVBar } from "../indicators";
import { fetchTickerNews } from "../news";
import {
  fetchAllNSEEquityList,
  fetchLiveMarketMovers,
  getLastTradingDate,
  isPureEquitySymbol,
  isTradingDateISO,
  type LiveMoverEntry,
} from "../next-day-picks/nse-data";
import { candleDateIST } from "../next-day-picks/tracker";
import { detectMarketRegime, type MarketRegime } from "../regime";
import { scoreSentiment, type SentimentResult } from "../sentiment";
import { isFnoEligible } from "../short-selling/fno";
import { getUniverse, type UniverseSource } from "../universe";

export type OngoingUniverse =
  | "live_movers"
  | "all_nse_bse"
  | "bse_sensex"
  | "bse100"
  | "all_bse"
  | "nifty50"
  | "midcap100"
  | "smallcap100"
  | "fno"
  | "watchlist"
  | "holdings";

export type MomentumBucket = "running_now" | "about_to_breakout" | "bearish_momentum" | "watch";
export type ExhaustionState = "fresh" | "extended";

export interface OngoingLiveQuoteInput {
  symbol: string;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  changePct: number;
  turnoverRs?: number;
  week1VolRatio?: number;
  sources?: string[];
}

export interface OngoingMomentumSignal {
  symbol: string;
  bucket: MomentumBucket;
  exhaustion: ExhaustionState;
  direction: "bullish" | "bearish" | "neutral";
  momentum_score: number; // 0-100
  current_price: number;
  prev_close: number;
  change_pct: number;
  open: number;
  day_high: number;
  day_low: number;
  vwap: number;
  dist_from_vwap_pct: number;
  day_range_pos_pct: number; // 0 = at low, 100 = at high
  orb_high: number | null;
  orb_low: number | null;
  orb_breakout: "above" | "below" | "inside";
  pace_rvol: number; // Time-of-day adjusted relative volume vs 20D average
  raw_vol_ratio: number;
  turnover_cr: number;
  dist_to_20d_high_pct: number | null;
  rsi14: number | null;
  atr_pct: number | null;
  bb_width: number | null;
  rising_intraday_lows: boolean;
  is_fno: boolean;
  trigger_price: number | null;
  entry_low: number;
  entry_high: number;
  stop_loss: number;
  target: number;
  risk_reward: number;
  action_label: string;
  reasons: string[];
  warnings: string[];
  news_sentiment: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    count: number;
    topHeadline: string | null;
  } | null;
  sources: string[];
}

export interface IntradaySessionInfo {
  is_live_market: boolean;
  is_trading_day: boolean;
  elapsed_fraction: number;
  today_ist: string;
  session_label: string;
}

export interface OngoingMomentumReport {
  scan_time: string;
  universe: OngoingUniverse;
  data_source: "nse_live" | "yahoo_live";
  session: IntradaySessionInfo;
  market_regime: MarketRegime | null;
  total_candidates: number;
  deep_analyzed: number;
  running_now: OngoingMomentumSignal[];
  about_to_breakout: OngoingMomentumSignal[];
  bearish_momentum: OngoingMomentumSignal[];
}

const LIVE_CACHE_TTL = 90 * 1000;
const DAILY_HISTORY_TTL = 10 * 60 * 1000;
const INTRADAY_TTL = 60 * 1000;
const MIN_MOVER_TURNOVER_RS = 15_000_000; // ₹1.5 Cr active liquidity floor for broad live market scan

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function average(nums: number[]): number {
  return nums.length ? nums.reduce((s, v) => s + v, 0) / nums.length : 0;
}

function computeATR14(bars: OHLCVBar[]): number | null {
  if (bars.length < 15) return null;
  const recent = bars.slice(-14);
  const trs = recent.map((b, i) => {
    const prevClose = bars[bars.length - 14 + i - 1]?.close ?? b.close;
    return Math.max(b.high - b.low, Math.abs(b.high - prevClose), Math.abs(b.low - prevClose));
  });
  return average(trs);
}

/**
 * Computes live NSE session progress in IST (09:15 to 15:30 = 375 minutes).
 * Used to adjust relative volume pace cleanly in morning/midday scans.
 */
export function getIntradaySessionState(now: Date = new Date()): IntradaySessionInfo {
  const istMs = now.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const todayIST = ist.toISOString().slice(0, 10);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const tradingDay = isTradingDateISO(todayIST);
  const openMins = 9 * 60 + 15;
  const closeMins = 15 * 60 + 30;

  if (!tradingDay) {
    return {
      is_live_market: false,
      is_trading_day: false,
      elapsed_fraction: 1,
      today_ist: todayIST,
      session_label: "Market Closed — showing latest trading session",
    };
  }
  if (mins < openMins) {
    return {
      is_live_market: false,
      is_trading_day: true,
      elapsed_fraction: 1,
      today_ist: todayIST,
      session_label: "Pre-Open — using latest completed session",
    };
  }
  if (mins <= closeMins) {
    const elapsed = clamp((mins - openMins) / (closeMins - openMins), 0.12, 1);
    const pct = Math.round(elapsed * 100);
    return {
      is_live_market: true,
      is_trading_day: true,
      elapsed_fraction: elapsed,
      today_ist: todayIST,
      session_label: `Live NSE Market · ${pct}% session elapsed`,
    };
  }
  return {
    is_live_market: false,
    is_trading_day: true,
    elapsed_fraction: 1,
    today_ist: todayIST,
    session_label: "Post-Close — today's final session momentum",
  };
}

export function computeIntradayMetrics(
  intradayBars: Candle[],
  todayIST: string,
  fallback: { open: number; high: number; low: number; close: number; volume: number }
): {
  vwap: number;
  orbHigh: number | null;
  orbLow: number | null;
  sessionHigh: number;
  sessionLow: number;
  sessionVolume: number;
  risingLows: boolean;
  sessionBarsCount: number;
} {
  let sessionBars = intradayBars.filter(b => candleDateIST(b.time) === todayIST);
  if (sessionBars.length === 0 && intradayBars.length > 0) {
    const latestDate = candleDateIST(intradayBars[intradayBars.length - 1]!.time);
    sessionBars = intradayBars.filter(b => candleDateIST(b.time) === latestDate);
  }

  let tpv = 0;
  let totalBarVol = 0;
  let tpSum = 0;
  let barHigh = 0;
  let barLow = Infinity;

  for (const b of sessionBars) {
    const typical = (b.high + b.low + b.close) / 3;
    tpSum += typical;
    if (b.volume > 0) {
      tpv += typical * b.volume;
      totalBarVol += b.volume;
    }
    if (b.high > barHigh) barHigh = b.high;
    if (b.low < barLow && b.low > 0) barLow = b.low;
  }

  const fallbackTypical = (fallback.high + fallback.low + fallback.close) / 3 || fallback.close;
  const vwap = totalBarVol > 0
    ? tpv / totalBarVol
    : sessionBars.length > 0
      ? tpSum / sessionBars.length
      : fallbackTypical;

  const orbSlice = sessionBars.slice(0, 2); // First ~30 mins on 15m chart
  const orbHigh = orbSlice.length >= 1 ? Math.max(...orbSlice.map(b => b.high)) : null;
  const orbLow = orbSlice.length >= 1 ? Math.min(...orbSlice.map(b => b.low)) : null;

  const recent = sessionBars.slice(-3);
  const risingLows =
    recent.length >= 3 &&
    recent[1]!.low >= recent[0]!.low * 0.996 &&
    recent[2]!.low >= recent[1]!.low * 0.996 &&
    recent[2]!.close >= vwap * 0.997;

  return {
    vwap: round2(vwap),
    orbHigh: orbHigh != null ? round2(orbHigh) : null,
    orbLow: orbLow != null ? round2(orbLow) : null,
    sessionHigh: Math.max(fallback.high || 0, barHigh || 0) || fallback.close,
    sessionLow: Math.min(fallback.low > 0 ? fallback.low : Infinity, barLow > 0 ? barLow : Infinity),
    sessionVolume: Math.max(fallback.volume || 0, totalBarVol || 0),
    risingLows,
    sessionBarsCount: sessionBars.length,
  };
}

export interface AnalyzeOngoingInput {
  live: OngoingLiveQuoteInput;
  dailyBars: Candle[];
  intradayBars: Candle[];
  session: IntradaySessionInfo;
  minPrice?: number;
  regime?: MarketRegime | null;
  sentiment?: SentimentResult | null;
}

/**
 * Pure dual-timeframe momentum classifier separating:
 * - `about_to_breakout`: coiled price near 20D/intraday resistance with early volume pace
 * - `running_now`: active high-strength move above VWAP & ORB (marked fresh vs extended)
 * - `bearish_momentum`: high-volume selling pressure below VWAP & support
 */
export function analyzeOngoingMomentumCandles(input: AnalyzeOngoingInput): OngoingMomentumSignal | null {
  const { live, dailyBars, intradayBars, session, minPrice = 2, regime = null, sentiment = null } = input;
  const price = live.price;
  if (!isPureEquitySymbol(live.symbol)) return null;
  if (!Number.isFinite(price) || price < minPrice) return null;
  if (dailyBars.length < 30) return null;

  // Exclude an unclosed/duplicate today's daily bar when computing prior 20D average volume & 20D high
  const completedDaily = dailyBars.filter(b => candleDateIST(b.time) !== session.today_ist);
  const baselineBars = completedDaily.length >= 25 ? completedDaily : dailyBars.slice(0, -1);
  if (baselineBars.length < 20) return null;

  const baselineCloses = baselineBars.map(b => b.close);
  const baselineVols = baselineBars.slice(-20).map(b => b.volume).filter(v => Number.isFinite(v) && v > 0);
  const avg20Vol = Math.max(average(baselineVols), 1);
  const prev20High = Math.max(...baselineBars.slice(-20).map(b => b.high));
  const prev20Low = Math.min(...baselineBars.slice(-20).map(b => b.low));

  const dailyWithToday: OHLCVBar[] = [
    ...baselineBars,
    {
      time: Math.floor(Date.now() / 1000),
      open: live.open || price,
      high: Math.max(live.high || price, price),
      low: Math.min(live.low || price, price),
      close: price,
      volume: live.volume || 0,
    },
  ];
  const closes = dailyWithToday.map(b => b.close);
  const sma20 = sma(closes, 20);
  const sma50 = sma(closes, 50);
  const rsi14 = rsi(closes, 14);
  const atrVal = computeATR14(dailyWithToday);
  const atrPct = atrVal ? round2((atrVal / price) * 100) : null;
  const macdVal = macd(closes);
  const bands = bollingerBands(closes, 20, 2);

  const intra = computeIntradayMetrics(intradayBars, session.today_ist, {
    open: live.open || price,
    high: live.high || price,
    low: live.low || price,
    close: price,
    volume: live.volume || 0,
  });

  const dayHigh = Math.max(intra.sessionHigh, price);
  const dayLow = Math.min(intra.sessionLow === Infinity ? price : intra.sessionLow, price);
  const daySpan = Math.max(dayHigh - dayLow, price * 0.002);
  const dayRangePos = clamp(((price - dayLow) / daySpan) * 100, 0, 100);

  const todayVol = Math.max(live.volume, intra.sessionVolume);
  const rawVolRatio = todayVol / avg20Vol;
  let paceRvol = rawVolRatio / Math.max(session.elapsed_fraction, 0.12);
  if (live.week1VolRatio && live.week1VolRatio > 0) {
    paceRvol = Math.max(paceRvol, live.week1VolRatio);
  }
  paceRvol = round2(paceRvol);

  const turnoverRs = live.turnoverRs && live.turnoverRs > 0 ? live.turnoverRs : todayVol * price;
  const turnoverCr = round2(turnoverRs / 10_000_000);
  const changePct = round2(live.changePct);
  const distFromVwapPct = round2(((price - intra.vwap) / Math.max(intra.vwap, 0.01)) * 100);
  const distTo20DHighPct = round2(((prev20High - price) / price) * 100);

  const orbBreakout: "above" | "below" | "inside" =
    intra.orbHigh != null && price > intra.orbHigh * 1.001
      ? "above"
      : intra.orbLow != null && price < intra.orbLow * 0.999
        ? "below"
        : "inside";

  const reasons: string[] = [];
  const warnings: string[] = [];

  const sentLabel = sentiment?.aggregate.label ?? null;
  const sentAvg = sentiment?.aggregate.avgScore ?? 50;
  const newsSummary = sentiment && sentiment.headlines.length > 0
    ? {
        label: sentiment.aggregate.label,
        avgScore: sentiment.aggregate.avgScore,
        count: sentiment.headlines.length,
        topHeadline: sentiment.headlines[0]?.title ?? null,
      }
    : null;

  const isBearish = changePct <= -1.8 && price <= intra.vwap * 1.003 && dayRangePos <= 36;
  const aboveVwap = price >= intra.vwap * 0.997;
  const near20High = distTo20DHighPct >= -0.4 && distTo20DHighPct <= 3.0;
  const pressingDayHigh = ((dayHigh - price) / price) * 100 <= 0.75;
  const bbSqueeze = bands != null && bands.width < 13;

  const isCoiledBreakout =
    !isBearish &&
    changePct >= 0.2 &&
    changePct <= 3.6 &&
    aboveVwap &&
    dayRangePos >= 58 &&
    (near20High || (pressingDayHigh && (orbBreakout === "above" || bbSqueeze))) &&
    (paceRvol >= 1.35 || (paceRvol >= 1.15 && intra.risingLows && bbSqueeze)) &&
    (sma20 == null || price >= sma20 * 0.992);

  const isRunningNow =
    !isBearish &&
    !isCoiledBreakout &&
    changePct >= 1.8 &&
    aboveVwap &&
    dayRangePos >= 64 &&
    paceRvol >= 1.35 &&
    (orbBreakout === "above" || price >= prev20High || dayRangePos >= 78);

  const bearishConfirmed =
    isBearish &&
    paceRvol >= 1.25 &&
    (orbBreakout === "below" || price < prev20Low || (sma20 != null && price < sma20));

  let bucket: MomentumBucket = "watch";
  if (isCoiledBreakout) bucket = "about_to_breakout";
  else if (isRunningNow) bucket = "running_now";
  else if (bearishConfirmed) bucket = "bearish_momentum";

  const isOverheatedUp = changePct > 8.5 || (rsi14 != null && rsi14 > 80) || distFromVwapPct > 4.2;
  const isOverheatedDown = changePct < -8.0 || (rsi14 != null && rsi14 < 22) || distFromVwapPct < -4.2;
  const exhaustion: ExhaustionState =
    bucket === "bearish_momentum"
      ? (isOverheatedDown ? "extended" : "fresh")
      : (isOverheatedUp ? "extended" : "fresh");

  // Score calculation (0-100)
  let score = 20;
  if (paceRvol >= 3) score += 26;
  else if (paceRvol >= 2) score += 20;
  else if (paceRvol >= 1.4) score += 14;
  else if (paceRvol < 0.8) score -= 10;

  if (bucket !== "bearish_momentum") {
    if (aboveVwap) { score += 14; reasons.push(`Holding +${distFromVwapPct.toFixed(1)}% above VWAP (₹${intra.vwap})`); }
    if (dayRangePos >= 75) { score += 14; reasons.push(`Buyers holding near day high (${Math.round(dayRangePos)}% of range)`); }
    if (orbBreakout === "above") { score += 10; reasons.push(`Broke 30m ORB High (₹${intra.orbHigh})`); }
    if (near20High && bucket === "about_to_breakout") {
      score += 14;
      reasons.push(`Coiled ${distTo20DHighPct >= 0 ? `${distTo20DHighPct.toFixed(1)}% below` : "at"} 20D breakout high (₹${round2(prev20High)})`);
    } else if (price > prev20High) {
      score += 12;
      reasons.push(`Cleared 20D high (₹${round2(prev20High)})`);
    }
    if (intra.risingLows) { score += 6; reasons.push("Higher intraday 15m lows forming"); }
    if (bbSqueeze) { score += 6; reasons.push(`Bollinger volatility squeeze (${bands!.width.toFixed(1)}%)`); }
    if (macdVal && macdVal.histogram > 0) score += 5;
    if (paceRvol >= 1.4) reasons.push(`Time-adjusted volume surge ${paceRvol.toFixed(1)}x pace`);

    if (exhaustion === "extended") {
      score -= 12;
      warnings.push(`Extended move (+${changePct.toFixed(1)}%, RSI ${rsi14 != null ? rsi14.toFixed(0) : "—"}) — avoid FOMO entry; wait pullback toward VWAP ₹${intra.vwap}`);
    }
    if (sentLabel === "negative" && sentAvg <= 35) {
      score -= 15;
      warnings.push(`Negative news headwind (${sentAvg}/100)`);
      if (sentAvg <= 28 && bucket === "about_to_breakout") bucket = "watch";
    } else if (sentLabel === "positive" && sentAvg >= 65) {
      score += 8;
      reasons.push(`Positive news flow (${sentAvg}/100)`);
    }
  } else {
    if (price < intra.vwap) { score += 14; reasons.push(`Trading ${Math.abs(distFromVwapPct).toFixed(1)}% below VWAP (₹${intra.vwap})`); }
    if (dayRangePos <= 25) { score += 14; reasons.push(`Pinned near day low (${Math.round(dayRangePos)}% of range)`); }
    if (orbBreakout === "below") { score += 12; reasons.push(`Broke below 30m ORB Low (₹${intra.orbLow})`); }
    if (sma20 != null && price < sma20) { score += 8; reasons.push("Broken below 20-DMA"); }
    if (paceRvol >= 1.4) reasons.push(`Heavy selling pace ${paceRvol.toFixed(1)}x 20D avg`);
    if (exhaustion === "extended") {
      score -= 12;
      warnings.push(`Already down ${changePct.toFixed(1)}% — short-covering bounce risk`);
    }
    if (!isFnoEligible(live.symbol)) {
      warnings.push("Cash stock (Non-F&O): Intraday MIS short / Holding exit warning only");
    }
    if (sentLabel === "positive" && sentAvg >= 68) {
      score -= 15;
      warnings.push("Positive news headline — short squeeze risk");
    } else if (sentLabel === "negative" && sentAvg <= 35) {
      score += 8;
      reasons.push(`Negative news catalyst (${sentAvg}/100)`);
    }
  }

  if (regime) {
    if (bucket !== "bearish_momentum" && (regime.regime === "STRONG_BULL" || regime.regime === "BULL")) score += 4;
    if (bucket === "bearish_momentum" && (regime.regime === "STRONG_BEAR" || regime.regime === "BEAR")) score += 4;
  }
  score = clamp(Math.round(score), 0, 100);

  // Dynamic VWAP / ATR anchored Entry, Stop-Loss, and Target
  const unitRisk = Math.max(atrVal ? atrVal * 0.75 : price * 0.015, price * 0.01);
  let triggerPrice: number | null = null;
  let entryLow: number;
  let entryHigh: number;
  let stopLoss: number;
  let target: number;

  if (bucket === "bearish_momentum") {
    entryLow = round2(Math.min(price, intra.vwap));
    entryHigh = round2(price * 1.004);
    stopLoss = round2(Math.max(intra.vwap * 1.006, dayHigh > price && dayHigh - price <= unitRisk * 1.6 ? dayHigh : price + unitRisk));
    const risk = Math.max(price * 0.008, stopLoss - price);
    target = round2(Math.max(0.05, price - risk * 2.0));
  } else if (bucket === "about_to_breakout") {
    const rawTrigger = Math.max(dayHigh, prev20High > price && distTo20DHighPct <= 2.5 ? prev20High : dayHigh) * 1.0015;
    triggerPrice = round2(rawTrigger);
    entryLow = round2(rawTrigger);
    entryHigh = round2(rawTrigger * 1.008);
    const vwapStop = Math.min(intra.vwap * 0.994, dayLow > 0 ? dayLow * 0.996 : rawTrigger - unitRisk);
    const boundedRisk = Math.min(Math.max(rawTrigger - vwapStop, unitRisk * 0.8), rawTrigger * 0.04);
    stopLoss = round2(Math.max(0.05, rawTrigger - boundedRisk));
    const risk = Math.max(rawTrigger * 0.008, rawTrigger - stopLoss);
    target = round2(rawTrigger + risk * 2.1);
  } else {
    entryLow = round2(exhaustion === "extended" ? Math.min(price, intra.vwap * 1.005) : Math.max(intra.vwap, price * 0.994));
    entryHigh = round2(exhaustion === "extended" ? intra.vwap * 1.012 : price * 1.004);
    const rawStop = Math.min(intra.vwap * 0.993, price - unitRisk);
    const boundedRisk = Math.min(Math.max(price - rawStop, unitRisk * 0.75), price * 0.045);
    stopLoss = round2(Math.max(0.05, price - boundedRisk));
    const refEntry = exhaustion === "extended" ? entryHigh : price;
    const risk = Math.max(refEntry * 0.008, refEntry - stopLoss);
    target = round2(refEntry + risk * 2.0);
  }

  const refEntryForRR = triggerPrice ?? (bucket === "bearish_momentum" ? price : exhaustion === "extended" ? entryHigh : price);
  const riskAmt = Math.abs(refEntryForRR - stopLoss);
  const rewardAmt = Math.abs(target - refEntryForRR);
  const rr = riskAmt > 0 ? round2(rewardAmt / riskAmt) : 0;

  let actionLabel = "Watch Only";
  if (bucket === "about_to_breakout") actionLabel = `Buy Above ₹${triggerPrice}`;
  else if (bucket === "running_now") {
    actionLabel = exhaustion === "extended" ? `Wait Pullback ~₹${intra.vwap}` : "Active Momentum Long";
  } else if (bucket === "bearish_momentum") {
    actionLabel = exhaustion === "extended"
      ? "Oversold Drop — Tight Trail"
      : isFnoEligible(live.symbol) ? "Intraday / F&O Breakdown" : "Exit Warning / Intraday Short";
  }

  return {
    symbol: live.symbol.toUpperCase(),
    bucket,
    exhaustion,
    direction: bucket === "bearish_momentum" ? "bearish" : bucket === "watch" ? "neutral" : "bullish",
    momentum_score: score,
    current_price: round2(price),
    prev_close: round2(live.prevClose || baselineCloses[baselineCloses.length - 1]!),
    change_pct: changePct,
    open: round2(live.open || price),
    day_high: round2(dayHigh),
    day_low: round2(dayLow),
    vwap: intra.vwap,
    dist_from_vwap_pct: distFromVwapPct,
    day_range_pos_pct: Math.round(dayRangePos),
    orb_high: intra.orbHigh,
    orb_low: intra.orbLow,
    orb_breakout: orbBreakout,
    pace_rvol: paceRvol,
    raw_vol_ratio: round2(rawVolRatio),
    turnover_cr: turnoverCr,
    dist_to_20d_high_pct: distTo20DHighPct,
    rsi14: rsi14 != null ? round2(rsi14) : null,
    atr_pct: atrPct,
    bb_width: bands ? round2(bands.width) : null,
    rising_intraday_lows: intra.risingLows,
    is_fno: isFnoEligible(live.symbol),
    trigger_price: triggerPrice,
    entry_low: entryLow,
    entry_high: entryHigh,
    stop_loss: stopLoss,
    target,
    risk_reward: rr,
    action_label: actionLabel,
    reasons,
    warnings,
    news_sentiment: newsSummary,
    sources: live.sources || [],
  };
}

async function buildYahooLiveCandidates(universe: OngoingUniverse, minPrice: number, userId?: string): Promise<OngoingLiveQuoteInput[]> {
  let symbols: string[] = [];
  if (universe === "live_movers") {
    const [n50, mid, wl, hl] = await Promise.all([
      getUniverse("nifty50").catch(() => []),
      getUniverse("midcap100").catch(() => []),
      getUniverse("watchlist").catch(() => []),
      getUniverse("holdings").catch(() => []),
    ]);
    symbols = Array.from(new Set([...wl, ...hl, ...n50, ...mid])).slice(0, 80);
  } else if (universe === "watchlist" && userId) {
    const rows = await all<{ symbol: string }>(
      "SELECT DISTINCT symbol FROM fin_watchlist WHERE kind = 'stock' AND user_id = ?",
      [userId]
    ).catch(() => []);
    symbols = rows.map(r => r.symbol.toUpperCase());
  } else if (universe === "holdings" && userId) {
    const rows = await all<{ ticker: string }>(
      "SELECT DISTINCT ticker FROM holdings WHERE quantity > 0 AND user_id = ?",
      [userId]
    ).catch(() => []);
    symbols = rows.map(r => r.ticker.toUpperCase());
  } else if (universe === "all_nse_bse") {
    symbols = await getUniverse("all_bse").catch(() => []);
  } else {
    symbols = await getUniverse(universe as UniverseSource).catch(() => []);
  }

  const provider = getProvider();
  const out: OngoingLiveQuoteInput[] = [];
  const batchSize = symbols.length > 120 ? 25 : 15;
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(sym => cached(`om-q:${sym}`, INTRADAY_TTL, () => provider.getQuote(sym)))
    );
    for (const s of settled) {
      if (s.status !== "fulfilled" || !s.value) continue;
      const q = s.value;
      if (!q.ltp || q.ltp < minPrice) continue;
      const upperSym = q.symbol.toUpperCase();
      const preservedSymbol = upperSym.endsWith(".BO") ? upperSym : upperSym.replace(/\.NS$/i, "");
      if (!isPureEquitySymbol(preservedSymbol)) continue;
      out.push({
        symbol: preservedSymbol,
        price: q.ltp,
        prevClose: q.prev_close || q.ltp,
        open: q.open || q.ltp,
        high: q.day_high || q.ltp,
        low: q.day_low || q.ltp,
        volume: q.volume || 0,
        changePct: q.change_pct || 0,
        turnoverRs: (q.volume || 0) * q.ltp,
        sources: [preservedSymbol.endsWith(".BO") ? "bse_yahoo" : "yahoo_quote"],
      });
    }
  }
  return out;
}

/**
 * Live market Ongoing Momentum scanner: scans real-time NSE movers + 15m intraday VWAP/ORB
 * + 6mo daily structure + news without mixing any Tomorrow's Picks predictions.
 */
export async function scanOngoingMomentum(options?: {
  universe?: OngoingUniverse;
  minPrice?: number;
  forceRefresh?: boolean;
  userId?: string;
}): Promise<OngoingMomentumReport> {
  const universe = options?.universe ?? "live_movers";
  const minPrice = options?.minPrice ?? 2;
  const forceRefresh = Boolean(options?.forceRefresh);
  const userId = options?.userId;
  const userScope = universe === "watchlist" || universe === "holdings" ? (userId || "all") : "public";
  const cacheKey = `ongoing_momentum_v2:${universe}:${minPrice}:${userScope}`;

  const runScan = async (): Promise<OngoingMomentumReport> => {
    const session = getIntradaySessionState();
    const provider = getProvider();
    const regimePromise = detectMarketRegime().catch(() => null);
    const equityList = await fetchAllNSEEquityList().catch(() => [] as string[]);
    const equitySet = equityList.length > 500 ? new Set(equityList.map(s => s.toUpperCase())) : null;

    let dataSource: "nse_live" | "yahoo_live" = "yahoo_live";
    let rawQuotes: OngoingLiveQuoteInput[] = [];

    if (universe === "live_movers" || universe === "all_nse_bse") {
      const [nseLive, bseQuotes] = await Promise.all([
        fetchLiveMarketMovers(forceRefresh).catch(() => null),
        universe === "all_nse_bse"
          ? buildYahooLiveCandidates("bse100", minPrice, userId).catch(() => [] as OngoingLiveQuoteInput[])
          : Promise.resolve([] as OngoingLiveQuoteInput[]),
      ]);
      if (nseLive && nseLive.entries.length > 0) {
        dataSource = "nse_live";
        rawQuotes = nseLive.entries
          .filter((e: LiveMoverEntry) => {
            if (!isPureEquitySymbol(e.symbol)) return false;
            if (equitySet && !equitySet.has(e.symbol.toUpperCase())) return false;
            if (e.close < minPrice) return false;
            const estTurnover = e.value > 0 ? e.value : e.volume * e.close;
            return estTurnover >= MIN_MOVER_TURNOVER_RS || (e.week1VolRatio ?? 0) >= 2.5;
          })
          .map((e: LiveMoverEntry) => ({
            symbol: e.symbol,
            price: e.close,
            prevClose: e.prevClose,
            open: e.open,
            high: e.high,
            low: e.low,
            volume: e.volume,
            changePct: e.changePct,
            turnoverRs: e.value > 0 ? e.value : e.volume * e.close,
            week1VolRatio: e.week1VolRatio,
            sources: e.sources,
          }));
      }
      if (bseQuotes.length > 0) {
        rawQuotes = [...rawQuotes, ...bseQuotes];
      }
    }

    if (rawQuotes.length === 0) {
      dataSource = "yahoo_live";
      rawQuotes = await buildYahooLiveCandidates(universe, minPrice, userId);
    }

    // Prioritize top candidates across: mild coiled gainers + volume surge + active gainers + active losers
    const scoredCandidates = [...rawQuotes]
      .sort((a, b) => {
        const aVolBoost = a.sources?.includes("volume_gainer") ? 30 : 0;
        const bVolBoost = b.sources?.includes("volume_gainer") ? 30 : 0;
        const aMove = Math.abs(a.changePct) >= 0.4 && Math.abs(a.changePct) <= 9 ? 20 : 8;
        const bMove = Math.abs(b.changePct) >= 0.4 && Math.abs(b.changePct) <= 9 ? 20 : 8;
        const aLiq = Math.log10(Math.max(a.turnoverRs || 1e6, 1e6));
        const bLiq = Math.log10(Math.max(b.turnoverRs || 1e6, 1e6));
        return (bVolBoost + bMove + bLiq) - (aVolBoost + aMove + aLiq);
      })
      .slice(0, 55);

    const regime = await regimePromise;
    const dataDate = getLastTradingDate();
    const analyzed: OngoingMomentumSignal[] = [];

    for (let i = 0; i < scoredCandidates.length; i += 8) {
      const batch = scoredCandidates.slice(i, i + 8);
      const settled = await Promise.allSettled(
        batch.map(async (q) => {
          const [dailyBars, intradayBars] = await Promise.all([
            cached(`om-daily:${dataDate}:${q.symbol}`, DAILY_HISTORY_TTL, () => provider.getOHLC(q.symbol, "6mo")).catch(() => []),
            cached(`om-intra:${q.symbol}`, INTRADAY_TTL, () => provider.getOHLC(q.symbol, "5d")).catch(() => []),
          ]);
          return analyzeOngoingMomentumCandles({
            live: q,
            dailyBars,
            intradayBars,
            session,
            minPrice,
            regime,
            sentiment: null,
          });
        })
      );
      for (const s of settled) {
        if (s.status === "fulfilled" && s.value) analyzed.push(s.value);
      }
    }

    // Fast news enrichment on top actionable candidates (max 12)
    const topActionable = analyzed
      .filter(s => s.bucket !== "watch")
      .sort((a, b) => b.momentum_score - a.momentum_score)
      .slice(0, 12);

    const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
      Promise.race([p, new Promise<T>(r => setTimeout(() => r(fallback), ms))]);

    const newsMap = new Map<string, SentimentResult | null>();
    await Promise.allSettled(
      topActionable.map(async (sig) => {
        const items = await withTimeout(fetchTickerNews(sig.symbol), 4000, []);
        const sent = items.length > 0 ? await withTimeout(scoreSentiment(items.slice(0, 8)), 4500, null) : null;
        newsMap.set(sig.symbol, sent);
      })
    );

    const enriched = analyzed.map((sig) => {
      const sent = newsMap.get(sig.symbol);
      if (!sent) return sig;
      const avg = sent.aggregate.avgScore;
      const lbl = sent.aggregate.label;
      let bonus = 0;
      const nextReasons = [...sig.reasons];
      const nextWarnings = [...sig.warnings];
      if (sig.direction === "bullish") {
        if (lbl === "positive" && avg >= 65) {
          bonus = 8;
          nextReasons.push(`Positive news catalyst (${avg}/100)`);
        } else if (lbl === "negative" && avg <= 35) {
          bonus = -14;
          nextWarnings.push(`Negative news headwind (${avg}/100)`);
        }
      } else if (sig.direction === "bearish") {
        if (lbl === "negative" && avg <= 35) {
          bonus = 8;
          nextReasons.push(`Negative news catalyst (${avg}/100)`);
        } else if (lbl === "positive" && avg >= 68) {
          bonus = -14;
          nextWarnings.push(`Positive news headline — short squeeze risk`);
        }
      }
      return {
        ...sig,
        momentum_score: clamp(sig.momentum_score + bonus, 0, 100),
        reasons: nextReasons,
        warnings: nextWarnings,
        news_sentiment: {
          label: lbl,
          avgScore: avg,
          count: sent.headlines.length,
          topHeadline: sent.headlines[0]?.title ?? null,
        },
      };
    });

    const runningNow = enriched
      .filter(s => s.bucket === "running_now")
      .sort((a, b) => {
        // Fresh momentum ahead of already-extended spikes of similar score
        const aRank = a.momentum_score + (a.exhaustion === "fresh" ? 10 : 0);
        const bRank = b.momentum_score + (b.exhaustion === "fresh" ? 10 : 0);
        return bRank - aRank;
      })
      .slice(0, 15);

    const aboutToBreakout = enriched
      .filter(s => s.bucket === "about_to_breakout")
      .sort((a, b) => b.momentum_score - a.momentum_score)
      .slice(0, 15);

    const bearishMomentum = enriched
      .filter(s => s.bucket === "bearish_momentum")
      .sort((a, b) => (b.momentum_score + (b.is_fno ? 8 : 0)) - (a.momentum_score + (a.is_fno ? 8 : 0)))
      .slice(0, 15);

    return {
      scan_time: new Date().toISOString(),
      universe,
      data_source: dataSource,
      session,
      market_regime: regime,
      total_candidates: rawQuotes.length,
      deep_analyzed: analyzed.length,
      running_now: runningNow,
      about_to_breakout: aboutToBreakout,
      bearish_momentum: bearishMomentum,
    };
  };

  if (forceRefresh) return runScan();
  return cached(cacheKey, LIVE_CACHE_TTL, runScan);
}
