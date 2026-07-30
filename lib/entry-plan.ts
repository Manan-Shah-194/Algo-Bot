import { fetchHistoryOHLCV } from "./markets";
import {
  computeAllIndicators,
  type AllIndicators,
  type OHLCVBar,
} from "./indicators";

// ── Types ──────────────────────────────────────────────────────────────

export type EntryReadiness =
  | "BUY_NOW"
  | "SCALE_IN"
  | "WAIT_FOR_PULLBACK"
  | "WAIT_FOR_CONFIRMATION"
  | "AVOID";

export interface EntrySignal {
  signal: string;
  type: "bullish" | "bearish" | "neutral";
  weight: number; // -10 to +10 (positive = supports entry)
  detail: string;
}

export interface EntryZone {
  label: string;
  price: number;
  type: "ideal_entry" | "aggressive_entry" | "conservative_entry" | "avoid_above";
  note: string;
}

export interface PositionGuide {
  label: string;
  allocation_pct: number;
  trigger: string;
}

export interface AccumulationMilestone {
  pct_from_ltp: number;
  label: string;
  price: number;
  action: string;
}

export interface EntryPlan {
  ticker: string;
  ltp: number;
  readiness: EntryReadiness;
  readiness_score: number; // 0 (avoid) to 100 (strong buy)
  summary: string;

  signals: EntrySignal[];
  entry_zones: EntryZone[];
  position_guide: PositionGuide[];
  accumulation_plan: AccumulationMilestone[];

  // Key computed values
  ideal_entry: number | null;
  stop_loss: number | null;
  first_target: number | null;
  risk_reward_ratio: number | null;
  atr: number | null;
  position_risk_pct: number | null; // % risk per share from ideal entry to stop
}

// ── Signal Detection (inverted polarity from exit plan) ───────────────

function detectEntrySignals(
  ind: AllIndicators,
  bars: OHLCVBar[]
): EntrySignal[] {
  const signals: EntrySignal[] = [];
  const price = ind.price;
  const closes = bars.map((b) => b.close);

  // 1. RSI — oversold is entry opportunity, overbought is caution
  if (ind.rsi14 != null) {
    if (ind.rsi14 <= 30) {
      signals.push({
        signal: "RSI Oversold — Entry Zone",
        type: "bullish",
        weight: 8,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — deeply oversold, high probability of bounce. Strong entry signal`,
      });
    } else if (ind.rsi14 <= 40) {
      signals.push({
        signal: "RSI Near Oversold",
        type: "bullish",
        weight: 5,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — approaching oversold. Good timing for entry`,
      });
    } else if (ind.rsi14 >= 50 && ind.rsi14 < 65) {
      signals.push({
        signal: "RSI Healthy Momentum",
        type: "bullish",
        weight: 3,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — healthy momentum supports entry`,
      });
    } else if (ind.rsi14 >= 70 && ind.rsi14 < 80) {
      signals.push({
        signal: "RSI Overbought — Wait",
        type: "bearish",
        weight: -5,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — overbought, wait for a pullback before entering`,
      });
    } else if (ind.rsi14 >= 80) {
      signals.push({
        signal: "RSI Extremely Overbought — Avoid",
        type: "bearish",
        weight: -8,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — extremely overbought, high risk of reversal. Avoid entry`,
      });
    }
  }

  // 2. MACD — bullish crossover is entry trigger
  if (ind.macd) {
    if (ind.macd.crossover === "bullish") {
      signals.push({
        signal: "MACD Bullish Crossover",
        type: "bullish",
        weight: 7,
        detail: "MACD just crossed above signal line — strong momentum shift, ideal entry trigger",
      });
    } else if (ind.macd.crossover === "bearish") {
      signals.push({
        signal: "MACD Bearish Crossover — Avoid",
        type: "bearish",
        weight: -6,
        detail: "MACD crossed below signal — momentum turning negative, wait for reversal",
      });
    } else if (ind.macd.histogram > 0 && ind.macd.histogram > ind.macd.signal * 0.1) {
      signals.push({
        signal: "MACD Positive Momentum",
        type: "bullish",
        weight: 3,
        detail: `MACD histogram positive (${ind.macd.histogram.toFixed(2)}) — momentum supports entry`,
      });
    } else if (ind.macd.histogram < 0) {
      signals.push({
        signal: "MACD Negative Momentum",
        type: "bearish",
        weight: -3,
        detail: `MACD histogram negative — momentum not yet supportive`,
      });
    }
  }

  // 3. Moving Average Position — above MAs is strength, proximity is entry zone
  if (ind.sma20 != null) {
    const dist20 = ((price - ind.sma20) / ind.sma20) * 100;
    if (dist20 >= 0 && dist20 <= 2) {
      signals.push({
        signal: "At 20 DMA — Pullback Entry",
        type: "bullish",
        weight: 6,
        detail: `Price within 2% of 20 DMA (₹${ind.sma20.toFixed(0)}) — ideal pullback entry in uptrend`,
      });
    } else if (dist20 > 8) {
      signals.push({
        signal: "Extended Above 20 DMA",
        type: "bearish",
        weight: -4,
        detail: `Price ${dist20.toFixed(1)}% above 20 DMA — extended, wait for pullback`,
      });
    } else if (dist20 < -5) {
      signals.push({
        signal: "Below 20 DMA — Short-term Weak",
        type: "bearish",
        weight: -3,
        detail: `Price ${Math.abs(dist20).toFixed(1)}% below 20 DMA — short-term trend broken`,
      });
    }
  }

  if (ind.sma50 != null) {
    const dist50 = ((price - ind.sma50) / ind.sma50) * 100;
    if (dist50 >= 0 && dist50 <= 3) {
      signals.push({
        signal: "At 50 DMA — Medium-term Entry",
        type: "bullish",
        weight: 7,
        detail: `Price near 50 DMA (₹${ind.sma50.toFixed(0)}) — strong support zone for medium-term entry`,
      });
    } else if (dist50 < -5) {
      signals.push({
        signal: "Below 50 DMA — Trend Weakening",
        type: "bearish",
        weight: -5,
        detail: `Price ${Math.abs(dist50).toFixed(1)}% below 50 DMA — medium-term structure broken`,
      });
    }
  }

  if (ind.sma200 != null) {
    const dist200 = ((price - ind.sma200) / ind.sma200) * 100;
    if (price > ind.sma200) {
      signals.push({
        signal: "Above 200 DMA — Long-term Uptrend",
        type: "bullish",
        weight: 4,
        detail: `Price above 200 DMA (₹${ind.sma200.toFixed(0)}) — long-term trend supports entry`,
      });
    }
    if (dist200 >= -2 && dist200 <= 2) {
      signals.push({
        signal: "At 200 DMA — Value Entry",
        type: "bullish",
        weight: 8,
        detail: `Price near 200 DMA — this is typically a high-probability long-term entry zone`,
      });
    } else if (dist200 < -10) {
      signals.push({
        signal: "Deep Below 200 DMA — Caution",
        type: "bearish",
        weight: -7,
        detail: `Price ${Math.abs(dist200).toFixed(1)}% below 200 DMA — severe weakness, only for contrarians`,
      });
    }
  }

  // 4. Golden Cross / Death Cross
  if (ind.goldenCross) {
    signals.push({
      signal: "Golden Cross — Major Bullish",
      type: "bullish",
      weight: 7,
      detail: "50 DMA crossed above 200 DMA — major bullish signal, strong entry confirmation",
    });
  }
  if (ind.deathCross) {
    signals.push({
      signal: "Death Cross — Avoid Entry",
      type: "bearish",
      weight: -8,
      detail: "50 DMA crossed below 200 DMA — major bearish signal, avoid new entries",
    });
  }

  // 5. Volume Confirmation
  if (ind.volumeRatio != null && ind.obvTrend) {
    if (ind.obvTrend === "rising" && ind.volumeRatio > 1.2) {
      signals.push({
        signal: "Volume Accumulation",
        type: "bullish",
        weight: 6,
        detail: `OBV rising with volume ratio ${ind.volumeRatio.toFixed(2)}x — institutional accumulation detected`,
      });
    } else if (ind.obvTrend === "rising") {
      signals.push({
        signal: "OBV Rising",
        type: "bullish",
        weight: 3,
        detail: "On-Balance Volume trending up — buying pressure supports entry",
      });
    } else if (ind.obvTrend === "falling" && ind.volumeRatio < 0.7) {
      signals.push({
        signal: "Volume Distribution — Caution",
        type: "bearish",
        weight: -5,
        detail: "OBV falling on low volume — distribution pattern, smart money may be exiting",
      });
    }
  }

  // 6. Bollinger Band Position
  if (ind.bollingerBands) {
    const bb = ind.bollingerBands;
    if (price <= bb.lower) {
      signals.push({
        signal: "At Lower Bollinger Band — Entry Zone",
        type: "bullish",
        weight: 6,
        detail: `Price at/below lower BB (₹${bb.lower.toFixed(0)}) — statistically likely to bounce`,
      });
    } else if (price >= bb.upper) {
      signals.push({
        signal: "At Upper Bollinger Band — Extended",
        type: "bearish",
        weight: -5,
        detail: `Price at upper BB (₹${bb.upper.toFixed(0)}) — extended, likely to pull back`,
      });
    }
    const bbWidth = (bb.upper - bb.lower) / bb.middle;
    if (bbWidth < 0.06) {
      signals.push({
        signal: "Bollinger Squeeze — Breakout Imminent",
        type: "bullish",
        weight: 5,
        detail: "Bands tightly compressed — volatility expansion and breakout likely soon",
      });
    }
  }

  // 7. Volatility Condition
  if (ind.volState === "contraction") {
    signals.push({
      signal: "Volatility Compressed — Setup Forming",
      type: "bullish",
      weight: 4,
      detail: "Low volatility compression — potential for explosive move, good entry window",
    });
  } else if (ind.volState === "expansion") {
    signals.push({
      signal: "Volatility Expanding — Wide Stops",
      type: "neutral",
      weight: -2,
      detail: "High volatility — larger position sizing risk, use wider stops",
    });
  }

  // 8. Support/Resistance
  if (ind.supportResistance) {
    const sr = ind.supportResistance;
    if (sr.isBreakout) {
      signals.push({
        signal: "Resistance Breakout — Enter on Retest",
        type: "bullish",
        weight: 8,
        detail: "Price broke above resistance — enter now or on retest of breakout level",
      });
    }
    if (sr.isBreakdown) {
      signals.push({
        signal: "Support Breakdown — Avoid",
        type: "bearish",
        weight: -8,
        detail: "Support level broken — do not enter until new support is established",
      });
    }
    if (sr.nearestSupport != null && !sr.isBreakdown) {
      const distToSupport = ((price - sr.nearestSupport) / sr.nearestSupport) * 100;
      if (distToSupport <= 3 && distToSupport >= 0) {
        signals.push({
          signal: "Near Support — Favorable R:R",
          type: "bullish",
          weight: 5,
          detail: `Price within 3% of support (₹${sr.nearestSupport.toFixed(0)}) — tight stop possible, favorable risk:reward`,
        });
      }
    }
  }

  // 9. Bullish RSI Divergence (price making lower low, RSI making higher low)
  if (closes.length >= 40 && ind.rsi14 != null) {
    const recent20 = closes.slice(-20);
    const prev20 = closes.slice(-40, -20);
    if (prev20.length >= 20) {
      const recentLow = Math.min(...recent20);
      const prevLow = Math.min(...prev20);
      if (recentLow < prevLow && ind.rsi14 > 40) {
        signals.push({
          signal: "Bullish RSI Divergence",
          type: "bullish",
          weight: 6,
          detail: "Price making lower lows but RSI recovering — momentum building for reversal",
        });
      }
    }
  }

  // 10. Recent price action — pullback depth
  if (closes.length >= 60) {
    const high52w = Math.max(...closes);
    const drawdown = ((price - high52w) / high52w) * 100;
    if (drawdown <= -20 && drawdown > -35) {
      signals.push({
        signal: "20-35% Pullback — Value Zone",
        type: "bullish",
        weight: 5,
        detail: `Stock pulled back ${Math.abs(drawdown).toFixed(0)}% from 52-week high — potential value entry`,
      });
    } else if (drawdown <= -35) {
      signals.push({
        signal: "Deep Drawdown (>35%) — High Risk",
        type: "bearish",
        weight: -4,
        detail: `Down ${Math.abs(drawdown).toFixed(0)}% from high — fundamental thesis must be very strong`,
      });
    } else if (drawdown > -5) {
      signals.push({
        signal: "Near 52-Week High — Momentum",
        type: "neutral",
        weight: 2,
        detail: `Within 5% of 52-week high — strong momentum but limited immediate upside`,
      });
    }
  }

  return signals;
}

// ── Entry Zone Computation ───────────────────────────────────────────

function computeEntryZones(
  ind: AllIndicators,
  bars: OHLCVBar[]
): EntryZone[] {
  const price = ind.price;
  const zones: EntryZone[] = [];
  const atrVal = ind.atr14;

  // Aggressive entry: current price (for breakout/momentum plays)
  zones.push({
    label: "Market Entry (Aggressive)",
    price: Math.round(price * 100) / 100,
    type: "aggressive_entry",
    note: "Enter at current market price — for confirmed breakouts or strong momentum",
  });

  // Ideal entry: pullback to 20 DMA or support
  if (ind.sma20 != null && price > ind.sma20) {
    zones.push({
      label: "20 DMA Pullback",
      price: Math.round(ind.sma20 * 100) / 100,
      type: "ideal_entry",
      note: "Wait for pullback to 20 DMA — best short-term entry with tight stop",
    });
  }

  // Conservative entry: 50 DMA or lower BB
  if (ind.sma50 != null && price > ind.sma50) {
    zones.push({
      label: "50 DMA Pullback",
      price: Math.round(ind.sma50 * 100) / 100,
      type: "conservative_entry",
      note: "Wait for deeper pullback to 50 DMA — ideal for medium-term positions",
    });
  }

  // Support-based entry
  if (ind.supportResistance?.nearestSupport != null) {
    const support = ind.supportResistance.nearestSupport;
    if (support < price) {
      zones.push({
        label: "Support Level Entry",
        price: Math.round(support * 100) / 100,
        type: "ideal_entry",
        note: "Enter at/near support — tight stop below, favorable risk:reward",
      });
    }
  }

  // Lower Bollinger Band
  if (ind.bollingerBands && price > ind.bollingerBands.lower) {
    zones.push({
      label: "Lower BB Entry",
      price: Math.round(ind.bollingerBands.lower * 100) / 100,
      type: "conservative_entry",
      note: "Enter at lower Bollinger Band — mean reversion play with high probability",
    });
  }

  // 200 DMA value entry
  if (ind.sma200 != null && price > ind.sma200) {
    zones.push({
      label: "200 DMA Value Entry",
      price: Math.round(ind.sma200 * 100) / 100,
      type: "conservative_entry",
      note: "Long-term value entry zone — major support for quality stocks",
    });
  }

  // Avoid-above level: if too extended
  if (ind.bollingerBands && price < ind.bollingerBands.upper) {
    zones.push({
      label: "Avoid Above (Upper BB)",
      price: Math.round(ind.bollingerBands.upper * 100) / 100,
      type: "avoid_above",
      note: "Avoid entering above upper Bollinger Band — statistically likely to revert",
    });
  }

  // ATR-based entry zone (current price minus 1x ATR)
  if (atrVal != null) {
    const pullbackEntry = price - atrVal;
    zones.push({
      label: "1-ATR Pullback Entry",
      price: Math.round(pullbackEntry * 100) / 100,
      type: "ideal_entry",
      note: `Normal volatility pullback entry. ATR = ₹${atrVal.toFixed(2)}`,
    });
  }

  return zones.sort((a, b) => b.price - a.price);
}

// ── Position Sizing Guide ────────────────────────────────────────────

function computePositionGuide(
  readiness: EntryReadiness,
  readinessScore: number
): PositionGuide[] {
  switch (readiness) {
    case "BUY_NOW":
      return [
        { label: "Full Position", allocation_pct: 100, trigger: "All entry signals aligned — deploy full intended allocation" },
        { label: "Core (70%) + Reserve (30%)", allocation_pct: 70, trigger: "Buy 70% now, keep 30% for a potential dip" },
      ];
    case "SCALE_IN":
      return [
        { label: "Initial Position (40%)", allocation_pct: 40, trigger: "Start with 40% at current levels" },
        { label: "Add on Pullback (30%)", allocation_pct: 30, trigger: "Add 30% on pullback to nearest support or 20 DMA" },
        { label: "Final Tranche (30%)", allocation_pct: 30, trigger: "Add remaining 30% on confirmation of trend resumption" },
      ];
    case "WAIT_FOR_PULLBACK":
      return [
        { label: "No Entry Yet", allocation_pct: 0, trigger: "Price is extended — wait for pullback to support or moving average" },
        { label: "Scale In (50% + 50%)", allocation_pct: 50, trigger: "Enter 50% when pullback reaches entry zone, 50% on bounce confirmation" },
      ];
    case "WAIT_FOR_CONFIRMATION":
      return [
        { label: "No Entry Yet", allocation_pct: 0, trigger: "Signals are mixed — wait for confirmation" },
        { label: "Small Pilot (25%)", allocation_pct: 25, trigger: "Consider a small 25% pilot if one key signal confirms" },
      ];
    case "AVOID":
      return [
        { label: "No Entry", allocation_pct: 0, trigger: "Technical structure is negative — do not enter" },
        { label: "Watchlist Only", allocation_pct: 0, trigger: "Add to watchlist and monitor for structure improvement" },
      ];
  }
}

// ── Accumulation Milestones ──────────────────────────────────────────

function computeAccumulationPlan(price: number): AccumulationMilestone[] {
  const milestones = [
    { pct: 0, label: "Current Price", action: "Enter if all signals confirm — set stop loss immediately" },
    { pct: -3, label: "3% Below — Light Dip", action: "Add to position if trend structure intact" },
    { pct: -5, label: "5% Below — Normal Pullback", action: "Scale in — this is a healthy pullback in an uptrend" },
    { pct: -8, label: "8% Below — Deep Pullback", action: "Larger add if fundamentals unchanged. Check if 20/50 DMA holding" },
    { pct: -12, label: "12% Below — Correction", action: "Final accumulation zone. Verify 200 DMA not broken" },
    { pct: -20, label: "20% Below — Bear Territory", action: "Only if very high conviction. Reassess thesis before entering" },
    { pct: 5, label: "5% Above — Breakout Continuation", action: "Do NOT chase. Wait for retest of breakout level" },
    { pct: 10, label: "10% Above — Extended", action: "Missed the entry. Wait for next pullback cycle" },
  ];

  return milestones.map((m) => ({
    pct_from_ltp: m.pct,
    label: m.label,
    action: m.action,
    price: Math.round(price * (1 + m.pct / 100) * 100) / 100,
  }));
}

// ── Readiness Classification ─────────────────────────────────────────

function classifyReadiness(signals: EntrySignal[], ind: AllIndicators): {
  readiness: EntryReadiness;
  score: number;
  summary: string;
} {
  const bullishWeight = signals
    .filter((s) => s.type === "bullish")
    .reduce((sum, s) => sum + s.weight, 0);
  const bearishWeight = signals
    .filter((s) => s.type === "bearish")
    .reduce((sum, s) => sum + Math.abs(s.weight), 0);

  const netScore = bullishWeight - bearishWeight;
  const readinessScore = Math.min(100, Math.max(0, Math.round(50 + netScore * 2.5)));

  let readiness: EntryReadiness;
  let summary: string;

  if (readinessScore >= 75) {
    readiness = "BUY_NOW";
    summary = "Multiple strong entry signals active. Technical structure supports immediate entry. Set a stop loss and enter with conviction.";
  } else if (readinessScore >= 60) {
    readiness = "SCALE_IN";
    summary = "Favorable conditions for entry. Consider scaling in — start with a partial position and add on confirmation or pullback.";
  } else if (readinessScore >= 45) {
    readiness = "WAIT_FOR_PULLBACK";
    summary = "Stock is worth buying but price is extended. Wait for a pullback to support or a key moving average for better risk:reward.";
  } else if (readinessScore >= 30) {
    readiness = "WAIT_FOR_CONFIRMATION";
    summary = "Mixed signals — some bullish, some bearish. Wait for confirmation: a MACD crossover, support bounce, or volume surge.";
  } else {
    readiness = "AVOID";
    summary = "Technical structure is negative. Multiple bearish signals active. Avoid new entries until the trend improves.";
  }

  return { readiness, score: readinessScore, summary };
}

// ── Main Entry Plan Computation ──────────────────────────────────────

export async function computeEntryPlan(ticker: string): Promise<EntryPlan> {
  const bars = await fetchHistoryOHLCV(ticker);
  if (bars.length < 20) throw new Error("Insufficient price data");

  const ind = computeAllIndicators(bars);
  if (!ind) throw new Error("Could not compute indicators");

  const price = ind.price;

  // Detect entry signals
  const signals = detectEntrySignals(ind, bars);

  // Compute entry zones
  const entryZones = computeEntryZones(ind, bars);

  // Classify readiness
  const { readiness, score, summary } = classifyReadiness(signals, ind);

  // Position guide
  const positionGuide = computePositionGuide(readiness, score);

  // Accumulation plan
  const accumulationPlan = computeAccumulationPlan(price);

  // Compute key levels
  const atrVal = ind.atr14;

  // Ideal entry: best entry zone price
  const idealEntryZone = entryZones.find((z) => z.type === "ideal_entry");
  const idealEntry = idealEntryZone?.price ?? null;

  // Stop loss: below nearest support or 2x ATR below ideal entry
  let stopLoss: number | null = null;
  if (ind.supportResistance?.nearestSupport != null) {
    stopLoss = Math.round((ind.supportResistance.nearestSupport * 0.98) * 100) / 100; // 2% below support
  } else if (atrVal != null) {
    const ref = idealEntry ?? price;
    stopLoss = Math.round((ref - 2 * atrVal) * 100) / 100;
  }

  // First target: nearest resistance or 2:1 R:R
  let firstTarget: number | null = null;
  if (ind.supportResistance?.nearestResistance != null) {
    firstTarget = Math.round(ind.supportResistance.nearestResistance * 100) / 100;
  } else if (stopLoss != null) {
    const entry = idealEntry ?? price;
    const risk = entry - stopLoss;
    firstTarget = Math.round((entry + risk * 2) * 100) / 100;
  }

  // Risk:reward ratio
  let riskReward: number | null = null;
  if (stopLoss != null && firstTarget != null) {
    const entry = idealEntry ?? price;
    const risk = entry - stopLoss;
    const reward = firstTarget - entry;
    if (risk > 0) riskReward = Math.round((reward / risk) * 100) / 100;
  }

  // Position risk %
  let posRiskPct: number | null = null;
  if (stopLoss != null) {
    const entry = idealEntry ?? price;
    posRiskPct = Math.round(((entry - stopLoss) / entry) * 100 * 100) / 100;
  }

  return {
    ticker: ticker.toUpperCase(),
    ltp: price,
    readiness,
    readiness_score: score,
    summary,
    signals: signals.sort((a, b) => b.weight - a.weight),
    entry_zones: entryZones,
    position_guide: positionGuide,
    accumulation_plan: accumulationPlan.sort((a, b) => b.price - a.price),
    ideal_entry: idealEntry,
    stop_loss: stopLoss,
    first_target: firstTarget,
    risk_reward_ratio: riskReward,
    atr: atrVal != null ? Math.round(atrVal * 100) / 100 : null,
    position_risk_pct: posRiskPct,
  };
}
