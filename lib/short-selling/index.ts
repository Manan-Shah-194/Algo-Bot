import { getUniverse } from "../universe";
import { getProvider } from "../data-providers";
import { computeAllIndicators, type AllIndicators } from "../indicators";
import { cached } from "../cache";
import type { Quote } from "../data-providers/types";

/* ── Types ──────────────────────────────────────────────────────────────── */

export interface ShortSignal {
  signal: string;
  type: "bearish" | "neutral";
  detail: string;
  weight: number;
}

export interface ShortCandidate {
  ticker: string;
  ltp: number;
  change_pct: number;
  short_score: number;
  urgency: "FLASH_SHORT" | "SHORT_CANDIDATE" | "WATCH_FOR_SHORT" | "NOT_RECOMMENDED";
  signals: ShortSignal[];
  key_levels: {
    resistance: number | null;
    support: number | null;
    stop_loss: number | null;
    target: number | null;
  };
  risk_reward: number | null;
  volume_ratio: number | null;
  summary: string;
}

/* ── Helpers ─────────────────────────────────────────────────────────── */

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function urgencyFromScore(
  score: number,
): ShortCandidate["urgency"] {
  if (score >= 75) return "FLASH_SHORT";
  if (score >= 55) return "SHORT_CANDIDATE";
  if (score >= 40) return "WATCH_FOR_SHORT";
  return "NOT_RECOMMENDED";
}

/* ── Scoring engine ──────────────────────────────────────────────────── */

function scoreStock(
  quote: Quote,
  ind: AllIndicators,
): ShortCandidate {
  const signals: ShortSignal[] = [];
  let rawScore = 0;

  const price = ind.price;
  const changePct = quote.change_pct;

  // 1. Price drop today
  if (changePct <= -5) {
    signals.push({ signal: "Massive drop", type: "bearish", detail: `${changePct.toFixed(2)}% today`, weight: 20 });
    rawScore += 20;
  } else if (changePct <= -3) {
    signals.push({ signal: "Large drop", type: "bearish", detail: `${changePct.toFixed(2)}% today`, weight: 14 });
    rawScore += 14;
  } else if (changePct <= -1.5) {
    signals.push({ signal: "Moderate drop", type: "bearish", detail: `${changePct.toFixed(2)}% today`, weight: 8 });
    rawScore += 8;
  } else if (changePct < 0) {
    signals.push({ signal: "Minor decline", type: "neutral", detail: `${changePct.toFixed(2)}% today`, weight: 3 });
    rawScore += 3;
  }

  // 2. Below key moving averages
  if (ind.sma20 != null && price < ind.sma20) {
    signals.push({ signal: "Below 20 DMA", type: "bearish", detail: `Price ${price.toFixed(2)} < 20DMA ${ind.sma20.toFixed(2)}`, weight: 8 });
    rawScore += 8;
  }
  if (ind.sma50 != null && price < ind.sma50) {
    signals.push({ signal: "Below 50 DMA", type: "bearish", detail: `Price ${price.toFixed(2)} < 50DMA ${ind.sma50.toFixed(2)}`, weight: 10 });
    rawScore += 10;
  }
  if (ind.sma200 != null && price < ind.sma200) {
    signals.push({ signal: "Below 200 DMA", type: "bearish", detail: `Price ${price.toFixed(2)} < 200DMA ${ind.sma200.toFixed(2)}`, weight: 12 });
    rawScore += 12;
  }

  // 3. RSI
  if (ind.rsi14 != null) {
    if (ind.rsi14 > 70) {
      signals.push({ signal: "RSI overbought reversal risk", type: "bearish", detail: `RSI ${ind.rsi14.toFixed(1)} — potential reversal`, weight: 10 });
      rawScore += 10;
    } else if (ind.rsi14 < 30) {
      signals.push({ signal: "RSI deeply oversold momentum", type: "bearish", detail: `RSI ${ind.rsi14.toFixed(1)} — strong bearish momentum`, weight: 6 });
      rawScore += 6;
    } else if (ind.rsi14 < 40) {
      signals.push({ signal: "RSI weak", type: "bearish", detail: `RSI ${ind.rsi14.toFixed(1)}`, weight: 4 });
      rawScore += 4;
    }
  }

  // 4. MACD bearish
  if (ind.macd != null) {
    if (ind.macd.histogram < 0) {
      const declining = !ind.macd.histogramRising;
      const w = declining ? 10 : 6;
      signals.push({
        signal: "MACD bearish",
        type: "bearish",
        detail: `Histogram ${ind.macd.histogram.toFixed(2)}${declining ? " (declining)" : ""}`,
        weight: w,
      });
      rawScore += w;
    }
    if (ind.macd.crossover === "bearish") {
      signals.push({ signal: "MACD bearish crossover", type: "bearish", detail: "Signal crossed above MACD line", weight: 8 });
      rawScore += 8;
    }
  }

  // 5. Volume surge on down day
  const volRatio = ind.volumeRatio;
  if (volRatio != null && changePct < 0) {
    if (volRatio > 2) {
      signals.push({ signal: "Volume surge", type: "bearish", detail: `${volRatio.toFixed(1)}x avg volume on down day`, weight: 12 });
      rawScore += 12;
    } else if (volRatio > 1.3) {
      signals.push({ signal: "Above-avg volume", type: "bearish", detail: `${volRatio.toFixed(1)}x avg volume on down day`, weight: 6 });
      rawScore += 6;
    }
  }

  // 6. Death cross
  if (ind.deathCross) {
    signals.push({ signal: "Death cross", type: "bearish", detail: "50 DMA crossed below 200 DMA", weight: 10 });
    rawScore += 10;
  }

  // 7. Negative momentum
  if (ind.momentum1m != null && ind.momentum1m < -5) {
    signals.push({ signal: "Negative 1M momentum", type: "bearish", detail: `${ind.momentum1m.toFixed(1)}%`, weight: 6 });
    rawScore += 6;
  }
  if (ind.momentum3m != null && ind.momentum3m < -10) {
    signals.push({ signal: "Negative 3M momentum", type: "bearish", detail: `${ind.momentum3m.toFixed(1)}%`, weight: 6 });
    rawScore += 6;
  }

  // 8. 52-week position — near 52w low
  const yearHigh = quote.week52_high;
  const yearLow = quote.week52_low;
  if (yearHigh > 0 && yearLow > 0) {
    const range = yearHigh - yearLow;
    if (range > 0) {
      const position = (price - yearLow) / range; // 0 = at low, 1 = at high
      if (position < 0.15) {
        signals.push({ signal: "Near 52-week low", type: "bearish", detail: `${(position * 100).toFixed(0)}% from bottom of range`, weight: 8 });
        rawScore += 8;
      } else if (position < 0.3) {
        signals.push({ signal: "In lower range", type: "bearish", detail: `${(position * 100).toFixed(0)}% of 52w range`, weight: 4 });
        rawScore += 4;
      }
    }
  }

  // 9. Breakdown pattern
  if (ind.supportResistance?.isBreakdown) {
    signals.push({ signal: "Breakdown below support", type: "bearish", detail: "Price broke below 20-day support", weight: 10 });
    rawScore += 10;
  }

  // 10. Bollinger Bands — below lower band
  if (ind.bollingerBands != null && price < ind.bollingerBands.lower) {
    signals.push({ signal: "Below lower Bollinger Band", type: "bearish", detail: `Price ${price.toFixed(2)} < BB lower ${ind.bollingerBands.lower.toFixed(2)}`, weight: 6 });
    rawScore += 6;
  }

  // 11. SMA slopes declining
  if (ind.sma50Slope != null && ind.sma50Slope < -0.5) {
    signals.push({ signal: "50 DMA declining", type: "bearish", detail: `Slope: ${ind.sma50Slope.toFixed(2)}%`, weight: 5 });
    rawScore += 5;
  }

  const shortScore = clamp(rawScore, 0, 100);
  const urgency = urgencyFromScore(shortScore);

  // Key levels
  const resistance = ind.sma20 ?? ind.sma50 ?? null;
  const support = ind.supportResistance?.nearestSupport ?? null;
  const stopLoss = resistance != null ? +(resistance * 1.02).toFixed(2) : null;

  // Target: next support or percentage-based
  let target: number | null = null;
  if (support != null && support < price) {
    target = +support.toFixed(2);
  } else if (ind.supportResistance?.low50 != null && ind.supportResistance.low50 < price) {
    target = +ind.supportResistance.low50.toFixed(2);
  }

  // Risk:Reward
  let riskReward: number | null = null;
  if (stopLoss != null && target != null && stopLoss > price && price > target) {
    const risk = stopLoss - price;
    const reward = price - target;
    riskReward = +(reward / risk).toFixed(2);
  }

  // Summary
  const bearishCount = signals.filter(s => s.type === "bearish").length;
  const summaryParts: string[] = [];
  if (changePct <= -3) summaryParts.push(`Sharp ${changePct.toFixed(1)}% drop`);
  else if (changePct < 0) summaryParts.push(`Down ${changePct.toFixed(1)}%`);
  if (volRatio != null && volRatio > 1.5) summaryParts.push(`${volRatio.toFixed(1)}x volume`);
  if (ind.deathCross) summaryParts.push("death cross");
  if (ind.supportResistance?.isBreakdown) summaryParts.push("breakdown");
  summaryParts.push(`${bearishCount} bearish signals`);
  const summary = summaryParts.join(", ") + `. Score: ${shortScore}/100.`;

  return {
    ticker: quote.ticker || quote.symbol,
    ltp: quote.ltp,
    change_pct: changePct,
    short_score: shortScore,
    urgency,
    signals,
    key_levels: {
      resistance: resistance != null ? +resistance.toFixed(2) : null,
      support: support != null ? +support.toFixed(2) : null,
      stop_loss: stopLoss,
      target,
    },
    risk_reward: riskReward,
    volume_ratio: volRatio ?? null,
    summary,
  };
}

/* ── Main scanner ────────────────────────────────────────────────────── */

const SCAN_TTL = 15 * 60 * 1000; // 15 minutes
const BATCH_SIZE = 10;

async function runScan(): Promise<ShortCandidate[]> {
  const symbols = await getUniverse("all");
  const provider = getProvider();
  const candidates: ShortCandidate[] = [];

  // Process in batches of BATCH_SIZE
  for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
    const batch = symbols.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (symbol) => {
        const [quote, bars] = await Promise.all([
          provider.getQuote(symbol),
          provider.getHistoryOHLCV(symbol),
        ]);
        const ind = computeAllIndicators(bars);
        if (!ind) return null;
        return scoreStock(quote, ind);
      }),
    );

    for (const result of results) {
      if (result.status === "fulfilled" && result.value && result.value.short_score >= 40) {
        candidates.push(result.value);
      }
    }
  }

  candidates.sort((a, b) => b.short_score - a.short_score);
  return candidates;
}

export async function scanShortCandidates(): Promise<ShortCandidate[]> {
  return cached("short_selling_scan", SCAN_TTL, runScan);
}
