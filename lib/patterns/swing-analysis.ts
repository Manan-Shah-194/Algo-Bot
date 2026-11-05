import { getProvider } from "../data-providers";
import { findSwingHighs, findSwingLows, type SwingPoint, type OHLCVBar } from "../indicators";

export interface SwingTrend {
  structure: "uptrend" | "downtrend" | "sideways";
  description: string;
  confidence: number;
}

export interface SwingLevel {
  price: number;
  type: "support" | "resistance";
  strength: "strong" | "moderate" | "weak";
  touches: number;
  distance_pct: number;
}

export interface SwingAnalysisResult {
  ticker: string;
  current_price: number;
  swing_highs: { price: number; bars_ago: number }[];
  swing_lows: { price: number; bars_ago: number }[];
  trend: SwingTrend;
  key_levels: SwingLevel[];
  short_term_outlook: {
    bias: "bullish" | "bearish" | "neutral";
    reasoning: string;
    immediate_support: number | null;
    immediate_resistance: number | null;
    risk_reward: string;
  };
  pattern_note: string | null;
}

function detectSwingTrend(highs: SwingPoint[], lows: SwingPoint[], totalBars: number): SwingTrend {
  if (highs.length < 2 || lows.length < 2) {
    return { structure: "sideways", description: "Not enough swing points to determine trend", confidence: 30 };
  }

  const recentHighs = highs.slice(-3);
  const recentLows = lows.slice(-3);

  let higherHighs = 0;
  let lowerHighs = 0;
  for (let i = 1; i < recentHighs.length; i++) {
    if (recentHighs[i]!.price > recentHighs[i - 1]!.price) higherHighs++;
    else lowerHighs++;
  }

  let higherLows = 0;
  let lowerLows = 0;
  for (let i = 1; i < recentLows.length; i++) {
    if (recentLows[i]!.price > recentLows[i - 1]!.price) higherLows++;
    else lowerLows++;
  }

  const hhhl = higherHighs + higherLows;
  const lhll = lowerHighs + lowerLows;

  if (hhhl >= 3) {
    const parts: string[] = [];
    if (higherHighs > 0) parts.push(`${higherHighs} higher high${higherHighs > 1 ? "s" : ""}`);
    if (higherLows > 0) parts.push(`${higherLows} higher low${higherLows > 1 ? "s" : ""}`);
    return {
      structure: "uptrend",
      description: `Uptrend: ${parts.join(" and ")} — buyers in control, each dip finds support at higher levels`,
      confidence: Math.min(90, 50 + hhhl * 12),
    };
  }

  if (lhll >= 3) {
    const parts: string[] = [];
    if (lowerHighs > 0) parts.push(`${lowerHighs} lower high${lowerHighs > 1 ? "s" : ""}`);
    if (lowerLows > 0) parts.push(`${lowerLows} lower low${lowerLows > 1 ? "s" : ""}`);
    return {
      structure: "downtrend",
      description: `Downtrend: ${parts.join(" and ")} — sellers in control, each rally gets sold at lower levels`,
      confidence: Math.min(90, 50 + lhll * 12),
    };
  }

  if (higherHighs > 0 && higherLows > 0) {
    return {
      structure: "uptrend",
      description: "Mild uptrend: higher highs with higher lows forming, but structure not yet fully confirmed",
      confidence: 45,
    };
  }

  if (lowerHighs > 0 && lowerLows > 0) {
    return {
      structure: "downtrend",
      description: "Mild downtrend: lower highs with lower lows forming, but structure not yet fully confirmed",
      confidence: 45,
    };
  }

  return {
    structure: "sideways",
    description: "Sideways/consolidation: no clear higher-highs/higher-lows or lower-highs/lower-lows sequence",
    confidence: 50,
  };
}

function findKeyLevels(
  highs: SwingPoint[],
  lows: SwingPoint[],
  currentPrice: number,
  bars: OHLCVBar[]
): SwingLevel[] {
  const tolerance = currentPrice * 0.015;
  const levelMap = new Map<number, { touches: number; type: "support" | "resistance" }>();

  for (const h of highs) {
    let merged = false;
    for (const [existing, data] of levelMap) {
      if (Math.abs(h.price - existing) <= tolerance) {
        data.touches++;
        if (h.price > currentPrice) data.type = "resistance";
        merged = true;
        break;
      }
    }
    if (!merged) {
      levelMap.set(h.price, { touches: 1, type: h.price > currentPrice ? "resistance" : "support" });
    }
  }

  for (const l of lows) {
    let merged = false;
    for (const [existing, data] of levelMap) {
      if (Math.abs(l.price - existing) <= tolerance) {
        data.touches++;
        if (l.price < currentPrice) data.type = "support";
        merged = true;
        break;
      }
    }
    if (!merged) {
      levelMap.set(l.price, { touches: 1, type: l.price < currentPrice ? "support" : "resistance" });
    }
  }

  const levels: SwingLevel[] = [];
  for (const [price, data] of levelMap) {
    const distance_pct = ((price - currentPrice) / currentPrice) * 100;
    if (Math.abs(distance_pct) > 20) continue;
    levels.push({
      price,
      type: data.type,
      strength: data.touches >= 3 ? "strong" : data.touches >= 2 ? "moderate" : "weak",
      touches: data.touches,
      distance_pct: Math.round(distance_pct * 100) / 100,
    });
  }

  levels.sort((a, b) => Math.abs(a.distance_pct) - Math.abs(b.distance_pct));
  return levels.slice(0, 8);
}

function detectShortTermPattern(
  highs: SwingPoint[],
  lows: SwingPoint[],
  bars: OHLCVBar[],
  currentPrice: number
): string | null {
  if (highs.length < 2 || lows.length < 2) return null;
  const totalBars = bars.length;

  const lastHigh = highs[highs.length - 1]!;
  const prevHigh = highs.length >= 2 ? highs[highs.length - 2]! : null;
  const lastLow = lows[lows.length - 1]!;
  const prevLow = lows.length >= 2 ? lows[lows.length - 2]! : null;

  if (prevHigh && Math.abs(lastHigh.price - prevHigh.price) / currentPrice < 0.02 &&
      lastHigh.index > totalBars - 15) {
    return "Double top forming near recent highs — potential bearish reversal if support breaks";
  }

  if (prevLow && Math.abs(lastLow.price - prevLow.price) / currentPrice < 0.02 &&
      lastLow.index > totalBars - 15) {
    return "Double bottom forming near recent lows — potential bullish reversal if resistance breaks";
  }

  if (prevHigh && prevLow) {
    const highRange = Math.abs(lastHigh.price - prevHigh.price) / currentPrice;
    const lowRange = Math.abs(lastLow.price - prevLow.price) / currentPrice;
    if (highRange < 0.03 && lowRange < 0.03 &&
        lastHigh.index > totalBars - 20 && lastLow.index > totalBars - 20) {
      return "Price consolidating in tight range — breakout imminent, watch volume for direction";
    }
  }

  if (lastLow.index > lastHigh.index && currentPrice > lastHigh.price * 0.99) {
    return "Price retesting recent swing high after pullback — breakout attempt in progress";
  }

  if (lastHigh.index > lastLow.index && currentPrice < lastLow.price * 1.01) {
    return "Price retesting recent swing low after rally — breakdown risk if support fails";
  }

  return null;
}

export async function getSwingAnalysis(ticker: string): Promise<SwingAnalysisResult> {
  const provider = getProvider();
  const bars = await provider.getHistoryOHLCV(ticker);

  if (!bars || bars.length < 30) {
    throw new Error("Not enough price data for swing analysis (need 30+ daily bars)");
  }

  const currentPrice = bars[bars.length - 1]!.close;
  const totalBars = bars.length;

  const highs = findSwingHighs(bars, 3, 10);
  const lows = findSwingLows(bars, 3, 10);

  const trend = detectSwingTrend(highs, lows, totalBars);
  const keyLevels = findKeyLevels(highs, lows, currentPrice, bars);
  const patternNote = detectShortTermPattern(highs, lows, bars, currentPrice);

  const supports = keyLevels.filter(l => l.type === "support");
  const resistances = keyLevels.filter(l => l.type === "resistance");
  const immSupport = supports.length > 0 ? supports[0]!.price : null;
  const immResistance = resistances.length > 0 ? resistances[0]!.price : null;

  let bias: "bullish" | "bearish" | "neutral";
  const reasoningParts: string[] = [];

  if (trend.structure === "uptrend") {
    bias = "bullish";
    reasoningParts.push("Swing structure is bullish (higher highs & higher lows)");
  } else if (trend.structure === "downtrend") {
    bias = "bearish";
    reasoningParts.push("Swing structure is bearish (lower highs & lower lows)");
  } else {
    bias = "neutral";
    reasoningParts.push("No clear directional bias in swing structure");
  }

  if (immSupport && immResistance) {
    const distToSupport = ((currentPrice - immSupport) / currentPrice) * 100;
    const distToRes = ((immResistance - currentPrice) / currentPrice) * 100;
    if (distToRes > distToSupport * 2) {
      if (bias !== "bearish") bias = "bullish";
      reasoningParts.push(`closer to support (${distToSupport.toFixed(1)}% away) than resistance (${distToRes.toFixed(1)}% away) — favourable risk/reward`);
    } else if (distToSupport > distToRes * 2) {
      if (bias !== "bullish") bias = "bearish";
      reasoningParts.push(`closer to resistance (${distToRes.toFixed(1)}% away) than support (${distToSupport.toFixed(1)}% away) — limited upside near-term`);
    }
  }

  let riskReward = "—";
  if (immSupport && immResistance) {
    const reward = immResistance - currentPrice;
    const risk = currentPrice - immSupport;
    if (risk > 0) {
      const rr = reward / risk;
      riskReward = `${rr.toFixed(1)}:1`;
      if (rr >= 2) reasoningParts.push("risk/reward ratio is favourable (≥2:1)");
      else if (rr < 1) reasoningParts.push("risk/reward ratio is poor (<1:1)");
    }
  }

  return {
    ticker: ticker.toUpperCase(),
    current_price: currentPrice,
    swing_highs: highs.map(h => ({ price: h.price, bars_ago: totalBars - 1 - h.index })),
    swing_lows: lows.map(l => ({ price: l.price, bars_ago: totalBars - 1 - l.index })),
    trend,
    key_levels: keyLevels,
    short_term_outlook: {
      bias,
      reasoning: reasoningParts.join(". ") + ".",
      immediate_support: immSupport,
      immediate_resistance: immResistance,
      risk_reward: riskReward,
    },
    pattern_note: patternNote,
  };
}
