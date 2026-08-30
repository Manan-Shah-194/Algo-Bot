import { fetchHistoryOHLCV } from "./markets";
import {
  computeAllIndicators,
  sma,
  smaArray,
  atr as computeATR,
  type AllIndicators,
  type OHLCVBar,
} from "./indicators";

// ── Types ──────────────────────────────────────────────────────────────

export type ExitUrgency =
  | "EXIT_NOW"
  | "BOOK_PARTIAL"
  | "TIGHTEN_STOP"
  | "HOLD"
  | "ACCUMULATE";

export interface ExitSignal {
  signal: string;
  type: "bearish" | "bullish" | "neutral";
  weight: number; // -10 to +10
  detail: string;
}

export interface ExitLevel {
  label: string;
  price: number;
  type: "stop_loss" | "target" | "re_entry" | "trailing_stop";
  note: string;
}

export interface ProfitMilestone {
  pct: number;
  label: string;
  price: number;
  reached: boolean;
  action: string;
}

export interface ExitPlan {
  ticker: string;
  ltp: number;
  entry_price: number | null;
  pnl_pct: number | null;
  unrealized_pnl: number | null;
  quantity: number | null;

  urgency: ExitUrgency;
  urgency_score: number; // 0 (safe) to 100 (exit immediately)
  summary: string;

  signals: ExitSignal[];
  levels: ExitLevel[];
  milestones: ProfitMilestone[];
  re_entry_levels: ExitLevel[];

  // Key computed values
  atr_stop: number | null;
  ma_stop: number | null;
  support_stop: number | null;
  recommended_stop: number | null;
  risk_reward_ratio: number | null;
}

// ── Signal Detection ───────────────────────────────────────────────────

function detectSignals(
  ind: AllIndicators,
  bars: OHLCVBar[],
  entryPrice: number | null
): ExitSignal[] {
  const signals: ExitSignal[] = [];
  const price = ind.price;
  const closes = bars.map((b) => b.close);

  // 1. RSI Overbought / Oversold
  if (ind.rsi14 != null) {
    if (ind.rsi14 >= 80) {
      signals.push({
        signal: "RSI Extremely Overbought",
        type: "bearish",
        weight: -8,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — extreme overbought territory, high probability of mean reversion`,
      });
    } else if (ind.rsi14 >= 70) {
      signals.push({
        signal: "RSI Overbought",
        type: "bearish",
        weight: -5,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — overbought, momentum may be peaking`,
      });
    } else if (ind.rsi14 <= 30) {
      signals.push({
        signal: "RSI Oversold",
        type: "bullish",
        weight: 5,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — oversold, potential bounce zone`,
      });
    } else if (ind.rsi14 >= 50 && ind.rsi14 < 70) {
      signals.push({
        signal: "RSI Healthy",
        type: "bullish",
        weight: 2,
        detail: `RSI at ${ind.rsi14.toFixed(1)} — healthy momentum`,
      });
    }
  }

  // 2. MACD Crossover
  if (ind.macd) {
    if (ind.macd.crossover === "bearish") {
      signals.push({
        signal: "MACD Bearish Crossover",
        type: "bearish",
        weight: -6,
        detail: "MACD just crossed below signal line — momentum shifting bearish",
      });
    } else if (ind.macd.crossover === "bullish") {
      signals.push({
        signal: "MACD Bullish Crossover",
        type: "bullish",
        weight: 5,
        detail: "MACD just crossed above signal line — momentum turning bullish",
      });
    } else if (ind.macd.histogram < 0) {
      signals.push({
        signal: "MACD Below Signal",
        type: "bearish",
        weight: -3,
        detail: `MACD histogram negative (${ind.macd.histogram.toFixed(2)}) — bearish momentum`,
      });
    }
  }

  // 3. Moving Average Position
  if (ind.sma20 != null && price < ind.sma20) {
    signals.push({
      signal: "Below 20 DMA",
      type: "bearish",
      weight: -4,
      detail: `Price ₹${price.toFixed(0)} below 20 DMA ₹${ind.sma20.toFixed(0)} — short-term trend broken`,
    });
  }
  if (ind.sma50 != null && price < ind.sma50) {
    signals.push({
      signal: "Below 50 DMA",
      type: "bearish",
      weight: -5,
      detail: `Price below 50 DMA ₹${ind.sma50.toFixed(0)} — medium-term trend broken`,
    });
  }
  if (ind.sma200 != null) {
    if (price < ind.sma200) {
      signals.push({
        signal: "Below 200 DMA",
        type: "bearish",
        weight: -7,
        detail: `Price below 200 DMA ₹${ind.sma200.toFixed(0)} — long-term trend broken, serious warning`,
      });
    } else if (price > ind.sma200) {
      signals.push({
        signal: "Above 200 DMA",
        type: "bullish",
        weight: 3,
        detail: `Price above 200 DMA — long-term uptrend intact`,
      });
    }
  }

  // 4. Death Cross / Golden Cross
  if (ind.deathCross) {
    signals.push({
      signal: "Death Cross",
      type: "bearish",
      weight: -7,
      detail: "50 DMA crossed below 200 DMA — major bearish signal",
    });
  }
  if (ind.goldenCross) {
    signals.push({
      signal: "Golden Cross",
      type: "bullish",
      weight: 6,
      detail: "50 DMA crossed above 200 DMA — major bullish signal",
    });
  }

  // 5. Volume Distribution
  if (ind.volumeRatio != null && ind.obvTrend) {
    if (ind.obvTrend === "falling" && ind.sma20 != null && price > ind.sma20) {
      signals.push({
        signal: "Volume Distribution",
        type: "bearish",
        weight: -5,
        detail: "OBV declining while price stable/rising — smart money may be exiting",
      });
    }
    if (ind.volumeRatio < 0.5) {
      signals.push({
        signal: "Low Volume Rally",
        type: "bearish",
        weight: -3,
        detail: `Volume ratio ${ind.volumeRatio.toFixed(2)}x — rally on low conviction`,
      });
    }
  }

  // 6. Bollinger Band Position
  if (ind.bollingerBands) {
    const bb = ind.bollingerBands;
    if (price >= bb.upper) {
      signals.push({
        signal: "At Upper Bollinger Band",
        type: "bearish",
        weight: -4,
        detail: `Price at/above upper BB ₹${bb.upper.toFixed(0)} — statistically likely to revert`,
      });
    }
    if (price <= bb.lower) {
      signals.push({
        signal: "At Lower Bollinger Band",
        type: "bullish",
        weight: 4,
        detail: `Price at/below lower BB ₹${bb.lower.toFixed(0)} — potential bounce zone`,
      });
    }
  }

  // 7. Volatility Expansion
  if (ind.volState === "expansion") {
    signals.push({
      signal: "Volatility Expanding",
      type: "neutral",
      weight: -2,
      detail: "Volatility expanding — wider stops needed, higher risk environment",
    });
  }

  // 8. Support/Resistance
  if (ind.supportResistance) {
    const sr = ind.supportResistance;
    if (sr.isBreakdown) {
      signals.push({
        signal: "Support Breakdown",
        type: "bearish",
        weight: -8,
        detail: `Price broke below support — bearish, next support at ₹${sr.nearestSupport?.toFixed(0) || "unknown"}`,
      });
    }
    if (sr.isBreakout) {
      signals.push({
        signal: "Resistance Breakout",
        type: "bullish",
        weight: 6,
        detail: `Price broke above resistance — bullish continuation likely`,
      });
    }
  }

  // 9. RSI Divergence (price making higher high, RSI making lower high)
  if (closes.length >= 40 && ind.rsi14 != null) {
    const recent20 = closes.slice(-20);
    const prev20 = closes.slice(-40, -20);
    if (prev20.length >= 20) {
      const recentHigh = Math.max(...recent20);
      const prevHigh = Math.max(...prev20);
      if (recentHigh > prevHigh && ind.rsi14 < 60) {
        signals.push({
          signal: "Bearish RSI Divergence",
          type: "bearish",
          weight: -6,
          detail: "Price making higher highs but RSI not confirming — momentum weakening",
        });
      }
    }
  }

  // 10. Profit-based signals (if entry price known)
  if (entryPrice != null && entryPrice > 0) {
    const pnlPct = ((price - entryPrice) / entryPrice) * 100;
    if (pnlPct >= 100) {
      signals.push({
        signal: "100%+ Gain — Book Partial",
        type: "neutral",
        weight: -2,
        detail: `Stock has doubled from entry. Consider booking 25-50% to lock in gains`,
      });
    } else if (pnlPct >= 50) {
      signals.push({
        signal: "50%+ Gain — Trail Stop",
        type: "neutral",
        weight: -1,
        detail: `Up ${pnlPct.toFixed(0)}% from entry. Tighten trailing stop to protect profits`,
      });
    } else if (pnlPct <= -15) {
      signals.push({
        signal: "Deep Loss — Review Thesis",
        type: "bearish",
        weight: -4,
        detail: `Down ${Math.abs(pnlPct).toFixed(0)}% from entry. Is the original thesis still valid?`,
      });
    }
  }

  // 11. Smart profit-maximizing: can the stock go higher?
  if (entryPrice != null && entryPrice > 0 && price > entryPrice) {
    const pnlPct = ((price - entryPrice) / entryPrice) * 100;
    const resistance = ind.supportResistance?.nearestResistance;
    const upperBB = ind.bollingerBands?.upper;
    const sma20Above = ind.sma20 != null && price > ind.sma20;
    const sma50Above = ind.sma50 != null && price > ind.sma50;
    const rsiHealthy = ind.rsi14 != null && ind.rsi14 >= 45 && ind.rsi14 < 70;
    const macdBullish = ind.macd && (ind.macd.crossover === "bullish" || ind.macd.histogram > 0);
    const volumeStrong = ind.volumeRatio != null && ind.volumeRatio >= 0.8;
    const obvRising = ind.obvTrend === "rising";

    const bullishCount = [sma20Above, sma50Above, rsiHealthy, macdBullish, volumeStrong, obvRising].filter(Boolean).length;

    if (bullishCount >= 4 && resistance && resistance > price) {
      const targetPnl = ((resistance - entryPrice) / entryPrice) * 100;
      const extraUpside = ((resistance - price) / price) * 100;
      signals.push({
        signal: "HOLD FOR TARGET — Momentum Strong",
        type: "bullish",
        weight: 7,
        detail: `Up ${pnlPct.toFixed(1)}% but ${bullishCount}/6 indicators bullish. Next resistance ₹${resistance.toFixed(2)} (+${extraUpside.toFixed(1)}% from here, ${targetPnl.toFixed(1)}% from entry). Don't sell yet — wait for ₹${resistance.toFixed(2)}`,
      });
    } else if (bullishCount >= 3 && upperBB && upperBB > price) {
      const extraUpside = ((upperBB - price) / price) * 100;
      signals.push({
        signal: "HOLD — Room to Upper Band",
        type: "bullish",
        weight: 5,
        detail: `Up ${pnlPct.toFixed(1)}% with ${bullishCount}/6 bullish indicators. Upper BB at ₹${upperBB.toFixed(2)} (+${extraUpside.toFixed(1)}% away). Stock has room to run — trail stop don't sell`,
      });
    } else if (bullishCount <= 2 && pnlPct >= 10) {
      const stopPrice = ind.sma20 ?? (ind.atr14 != null ? price - 2 * ind.atr14 : entryPrice * 1.05);
      signals.push({
        signal: "SELL ZONE — Momentum Fading",
        type: "bearish",
        weight: -5,
        detail: `Up ${pnlPct.toFixed(1)}% but only ${bullishCount}/6 indicators bullish — momentum fading. Book profits now or set tight stop at ₹${stopPrice?.toFixed(2)}`,
      });
    }
  }

  return signals;
}

// ── Level Computation ──────────────────────────────────────────────────

function computeLevels(
  ind: AllIndicators,
  bars: OHLCVBar[],
  entryPrice: number | null
): { levels: ExitLevel[]; reEntry: ExitLevel[] } {
  const price = ind.price;
  const levels: ExitLevel[] = [];
  const reEntry: ExitLevel[] = [];
  const atrVal = ind.atr14;

  // ATR-based trailing stop (2x ATR)
  if (atrVal != null) {
    const atr2 = price - 2 * atrVal;
    const atr3 = price - 3 * atrVal;
    levels.push({
      label: "ATR Trailing Stop (2x)",
      price: Math.round(atr2 * 100) / 100,
      type: "trailing_stop",
      note: `Adaptive stop based on volatility. ATR = ₹${atrVal.toFixed(2)}`,
    });
    levels.push({
      label: "Wide Stop (3x ATR)",
      price: Math.round(atr3 * 100) / 100,
      type: "stop_loss",
      note: "Wider stop for swing/position trades",
    });
  }

  // MA-based stops
  if (ind.sma20 != null && price > ind.sma20) {
    levels.push({
      label: "20 DMA Stop",
      price: Math.round(ind.sma20 * 100) / 100,
      type: "stop_loss",
      note: "Short-term trend support — close below = exit short-term trades",
    });
  }
  if (ind.sma50 != null && price > ind.sma50) {
    levels.push({
      label: "50 DMA Stop",
      price: Math.round(ind.sma50 * 100) / 100,
      type: "stop_loss",
      note: "Medium-term trend support — close below = reduce position",
    });
  }
  if (ind.sma200 != null && price > ind.sma200) {
    levels.push({
      label: "200 DMA Stop",
      price: Math.round(ind.sma200 * 100) / 100,
      type: "stop_loss",
      note: "Long-term trend support — close below = serious exit signal",
    });
  }

  // Support-based stop
  if (ind.supportResistance?.nearestSupport != null) {
    const support = ind.supportResistance.nearestSupport;
    if (support < price) {
      levels.push({
        label: "Support Level Stop",
        price: Math.round(support * 100) / 100,
        type: "stop_loss",
        note: "Nearest price support — break below triggers exit",
      });
    }
  }

  // Resistance targets
  if (ind.supportResistance?.nearestResistance != null) {
    const resist = ind.supportResistance.nearestResistance;
    if (resist > price) {
      levels.push({
        label: "Resistance Target",
        price: Math.round(resist * 100) / 100,
        type: "target",
        note: "Nearest resistance — potential profit booking zone",
      });
    }
  }

  // Bollinger targets
  if (ind.bollingerBands) {
    if (price < ind.bollingerBands.upper) {
      levels.push({
        label: "Upper BB Target",
        price: Math.round(ind.bollingerBands.upper * 100) / 100,
        type: "target",
        note: "Upper Bollinger Band — statistically likely resistance",
      });
    }
  }

  // Risk-reward targets from entry
  if (entryPrice != null && entryPrice > 0 && atrVal != null) {
    const stopPrice = price - 2 * atrVal;
    const riskPerShare = price - stopPrice;
    const target2x = price + riskPerShare * 2;
    const target3x = price + riskPerShare * 3;
    levels.push({
      label: "Target (2:1 R:R)",
      price: Math.round(target2x * 100) / 100,
      type: "target",
      note: "2:1 risk-reward target based on ATR stop",
    });
    levels.push({
      label: "Target (3:1 R:R)",
      price: Math.round(target3x * 100) / 100,
      type: "target",
      note: "3:1 risk-reward target based on ATR stop",
    });
  }

  // Re-entry levels
  if (ind.sma20 != null) {
    reEntry.push({
      label: "20 DMA Pullback",
      price: Math.round(ind.sma20 * 100) / 100,
      type: "re_entry",
      note: "Re-enter on pullback to 20 DMA with RSI < 45",
    });
  }
  if (ind.sma50 != null) {
    reEntry.push({
      label: "50 DMA Pullback",
      price: Math.round(ind.sma50 * 100) / 100,
      type: "re_entry",
      note: "Strong re-entry zone if 50 DMA holds as support",
    });
  }
  if (ind.supportResistance?.nearestSupport != null) {
    reEntry.push({
      label: "Support Bounce",
      price: Math.round(ind.supportResistance.nearestSupport * 100) / 100,
      type: "re_entry",
      note: "Re-enter if price bounces from support with volume confirmation",
    });
  }
  if (ind.bollingerBands) {
    reEntry.push({
      label: "Lower BB Touch",
      price: Math.round(ind.bollingerBands.lower * 100) / 100,
      type: "re_entry",
      note: "Re-enter at lower Bollinger Band with RSI < 35",
    });
  }
  if (ind.sma200 != null) {
    reEntry.push({
      label: "200 DMA Test",
      price: Math.round(ind.sma200 * 100) / 100,
      type: "re_entry",
      note: "Long-term value zone — accumulate if 200 DMA holds",
    });
  }

  return { levels, reEntry };
}

// ── Profit Milestones ──────────────────────────────────────────────────

function computeMilestones(price: number, entryPrice: number): ProfitMilestone[] {
  const milestones = [
    { pct: 10, label: "10% Gain", action: "Tighten stop to breakeven" },
    { pct: 15, label: "15% Gain", action: "Move stop to +5%. Consider booking 10-15%" },
    { pct: 25, label: "25% Gain", action: "Book 20-25% position. Trail stop to +10%" },
    { pct: 50, label: "50% Gain", action: "Book 25-30%. Trail stop to +25%. Free ride rest" },
    { pct: 75, label: "75% Gain", action: "Book another 15-20%. Trail stop to +40%" },
    { pct: 100, label: "2x / 100% Gain", action: "Book 50% to recover cost. Let rest ride with trailing stop" },
    { pct: -5, label: "5% Loss", action: "Review entry thesis. Is setup still valid?" },
    { pct: -10, label: "10% Loss", action: "Reduce 50% if thesis weakened. Full stop if broken" },
    { pct: -15, label: "15% Loss", action: "Exit unless strong fundamental conviction. Max loss for swing trades" },
    { pct: -25, label: "25% Loss", action: "EXIT — thesis is likely broken at this point" },
  ];

  return milestones.map((m) => ({
    ...m,
    price: Math.round(entryPrice * (1 + m.pct / 100) * 100) / 100,
    reached: m.pct >= 0 ? price >= entryPrice * (1 + m.pct / 100) : price <= entryPrice * (1 + m.pct / 100),
  }));
}

// ── Urgency Classification ─────────────────────────────────────────────

function classifyUrgency(
  signals: ExitSignal[],
  ind: AllIndicators,
  pnlPct: number | null,
  lossTolerance: number = 15
): {
  urgency: ExitUrgency;
  score: number;
  summary: string;
} {
  const bearishWeight = signals
    .filter((s) => s.type === "bearish")
    .reduce((sum, s) => sum + Math.abs(s.weight), 0);
  const bullishWeight = signals
    .filter((s) => s.type === "bullish")
    .reduce((sum, s) => sum + s.weight, 0);

  const netScore = bearishWeight - bullishWeight;

  // Normalize to 0-100 urgency score
  let urgencyScore = Math.min(100, Math.max(0, Math.round(netScore * 3.5)));

  // Loss tolerance dampening: if loss is within user's tolerance range,
  // reduce urgency since the user has communicated they can absorb this loss.
  // This prevents panic-exit signals when losses are modest.
  const lossIsWithinTolerance = pnlPct != null && pnlPct < 0 && Math.abs(pnlPct) <= lossTolerance;
  if (lossIsWithinTolerance) {
    // Scale down urgency proportionally: at 0% loss → full dampening,
    // approaching tolerance limit → minimal dampening
    const toleranceUsed = Math.abs(pnlPct!) / lossTolerance; // 0 to 1
    const dampenFactor = 0.5 + 0.5 * toleranceUsed; // 0.5 at 0% loss, 1.0 at tolerance limit
    urgencyScore = Math.round(urgencyScore * dampenFactor);
  }

  let urgency: ExitUrgency;
  let summary: string;

  if (urgencyScore >= 75) {
    urgency = "EXIT_NOW";
    summary = "Multiple strong sell signals active. Technical structure broken across timeframes. Consider exiting or significantly reducing position.";
  } else if (urgencyScore >= 55) {
    urgency = "BOOK_PARTIAL";
    summary = "Several warning signals detected. Consider booking 25-50% profits and tightening stop loss on remaining position.";
  } else if (urgencyScore >= 35) {
    urgency = "TIGHTEN_STOP";
    summary = "Some caution signals present. Tighten trailing stop to protect gains. Monitor closely for further deterioration.";
  } else if (urgencyScore <= 10 && bullishWeight > 10) {
    urgency = "ACCUMULATE";
    summary = "Strong bullish signals with healthy technical structure. Good zone to add to position if thesis is intact.";
  } else {
    urgency = "HOLD";
    summary = "No urgent exit signals. Position looks healthy. Maintain current stop loss and let the trend work.";
  }

  // Add tolerance context to summary when loss is within tolerance
  if (lossIsWithinTolerance && (urgency === "EXIT_NOW" || urgency === "BOOK_PARTIAL" || urgency === "TIGHTEN_STOP")) {
    const remaining = lossTolerance - Math.abs(pnlPct!);
    summary += ` Loss of ${Math.abs(pnlPct!).toFixed(1)}% is within your ${lossTolerance}% tolerance (${remaining.toFixed(1)}% remaining).`;
  }

  // Override for losses BEYOND tolerance
  if (pnlPct != null && Math.abs(pnlPct) > lossTolerance && urgencyScore >= 25) {
    urgency = "EXIT_NOW";
    summary = `Down ${Math.abs(pnlPct).toFixed(0)}% — exceeded your ${lossTolerance}% loss tolerance. Cut losses — capital preservation is priority.`;
  }

  return { urgency, score: urgencyScore, summary };
}

// ── Main Exit Plan Computation ─────────────────────────────────────────

export async function computeExitPlan(
  ticker: string,
  entryPrice?: number | null,
  quantity?: number | null,
  lossTolerance: number = 15,
  userId?: string
): Promise<ExitPlan> {
  const bars = await fetchHistoryOHLCV(ticker);
  if (bars.length < 20) throw new Error("Insufficient price data");

  const ind = computeAllIndicators(bars);
  if (!ind) throw new Error("Could not compute indicators");

  const price = ind.price;

  // Try to fetch entry price from portfolio (holdings table, then transactions)
  let resolvedEntry = entryPrice ?? null;
  let resolvedQty = quantity ?? null;
  if (resolvedEntry == null) {
    try {
      const { one } = await import("./db");
      const holdingQuery = userId
        ? "SELECT avg_buy_price, quantity FROM holdings WHERE ticker = ? AND quantity > 0 AND user_id = ? LIMIT 1"
        : "SELECT avg_buy_price, quantity FROM holdings WHERE ticker = ? AND quantity > 0 LIMIT 1";
      const holdingParams = userId ? [ticker.toUpperCase(), userId] : [ticker.toUpperCase()];
      const holding = await one<{ avg_buy_price: number; quantity: number }>(holdingQuery, holdingParams);
      if (holding) {
        resolvedEntry = holding.avg_buy_price;
        resolvedQty = resolvedQty ?? holding.quantity;
      } else {
        const { getPosition } = await import("./transactions");
        const pos = await getPosition(ticker.toUpperCase(), userId);
        if (pos.quantity > 0) {
          resolvedEntry = pos.avg_cost;
          resolvedQty = resolvedQty ?? pos.quantity;
        }
      }
    } catch { /* no holdings/transactions table */ }
  }

  const pnlPct =
    resolvedEntry != null && resolvedEntry > 0
      ? ((price - resolvedEntry) / resolvedEntry) * 100
      : null;

  const unrealizedPnl =
    resolvedEntry != null && resolvedQty != null
      ? (price - resolvedEntry) * resolvedQty
      : null;

  // Detect signals
  const signals = detectSignals(ind, bars, resolvedEntry);

  // Compute levels
  const { levels, reEntry } = computeLevels(ind, bars, resolvedEntry);

  // Compute milestones
  const milestones = resolvedEntry != null && resolvedEntry > 0
    ? computeMilestones(price, resolvedEntry)
    : [];

  // Classify urgency
  const { urgency, score, summary } = classifyUrgency(signals, ind, pnlPct, lossTolerance);

  // Compute recommended stop (best of ATR, MA, support)
  const atrStop = ind.atr14 != null ? price - 2 * ind.atr14 : null;
  const rawMaStop = ind.sma20 != null && price > ind.sma20 ? ind.sma20 : ind.sma50;
  const maStop = rawMaStop != null && rawMaStop < price ? rawMaStop : null;
  const supportStop = ind.supportResistance?.nearestSupport ?? null;

  // Recommended stop = highest of the three (tightest, most protective)
  const stopCandidates = [atrStop, maStop, supportStop].filter(
    (s): s is number => s != null && s < price && s > 0
  );
  const recommendedStop = stopCandidates.length > 0 ? Math.max(...stopCandidates) : null;

  // Risk-reward ratio
  let riskReward: number | null = null;
  if (recommendedStop != null && ind.supportResistance?.nearestResistance != null) {
    const risk = price - recommendedStop;
    const reward = ind.supportResistance.nearestResistance - price;
    if (risk > 0) riskReward = Math.round((reward / risk) * 100) / 100;
  }

  return {
    ticker: ticker.toUpperCase(),
    ltp: price,
    entry_price: resolvedEntry,
    pnl_pct: pnlPct != null ? Math.round(pnlPct * 100) / 100 : null,
    unrealized_pnl: unrealizedPnl != null ? Math.round(unrealizedPnl * 100) / 100 : null,
    quantity: resolvedQty,
    urgency,
    urgency_score: score,
    summary,
    signals: signals.sort((a, b) => a.weight - b.weight),
    levels: levels.sort((a, b) => b.price - a.price),
    milestones: milestones.sort((a, b) => b.pct - a.pct),
    re_entry_levels: reEntry.sort((a, b) => b.price - a.price),
    atr_stop: atrStop != null ? Math.round(atrStop * 100) / 100 : null,
    ma_stop: maStop != null ? Math.round(maStop * 100) / 100 : null,
    support_stop: supportStop != null ? Math.round(supportStop * 100) / 100 : null,
    recommended_stop: recommendedStop != null ? Math.round(recommendedStop * 100) / 100 : null,
    risk_reward_ratio: riskReward,
  };
}
