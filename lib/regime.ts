// Phase 8A: Market Regime Detection using NIFTY 50 data
import { cached } from "./cache";
import { getProvider } from "./data-providers";
import { computeAllIndicators, type OHLCVBar } from "./indicators";

const REGIME_TTL = 15 * 60 * 1000; // 15 min cache

export type RegimeLabel = "STRONG_BULL" | "BULL" | "SIDEWAYS" | "BEAR" | "STRONG_BEAR" | "HIGH_VOLATILITY";

export interface MarketRegime {
  regime: RegimeLabel;
  confidence: number;
  trend_direction: "up" | "down" | "flat";
  trend_strength: "strong" | "moderate" | "weak";
  volatility_state: "low" | "normal" | "high";
  evidence: string[];
}

export async function detectMarketRegime(): Promise<MarketRegime> {
  return cached("market:regime", REGIME_TTL, async () => {
    const bars = await getProvider().getHistoryOHLCV("NIFTY");
    return classifyRegime(bars);
  });
}

export function classifyRegime(bars: OHLCVBar[]): MarketRegime {
  if (bars.length < 50) {
    return {
      regime: "SIDEWAYS",
      confidence: 20,
      trend_direction: "flat",
      trend_strength: "weak",
      volatility_state: "normal",
      evidence: ["Insufficient NIFTY history for regime classification"],
    };
  }

  const ind = computeAllIndicators(bars);
  if (!ind) {
    return {
      regime: "SIDEWAYS",
      confidence: 20,
      trend_direction: "flat",
      trend_strength: "weak",
      volatility_state: "normal",
      evidence: ["Could not compute NIFTY indicators"],
    };
  }

  const evidence: string[] = [];
  let bullScore = 0;
  let totalSignals = 0;

  // Price vs SMA 50
  if (ind.sma50 != null) {
    totalSignals++;
    if (ind.price > ind.sma50) {
      bullScore++;
      evidence.push(`NIFTY above SMA 50 (${ind.sma50.toFixed(0)})`);
    } else {
      evidence.push(`NIFTY below SMA 50 (${ind.sma50.toFixed(0)})`);
    }
  }

  // Price vs SMA 200
  if (ind.sma200 != null) {
    totalSignals++;
    if (ind.price > ind.sma200) {
      bullScore++;
      evidence.push(`NIFTY above SMA 200 (${ind.sma200.toFixed(0)})`);
    } else {
      evidence.push(`NIFTY below SMA 200 (${ind.sma200.toFixed(0)})`);
    }
  }

  // SMA 50 slope
  if (ind.sma50Slope != null) {
    totalSignals++;
    if (ind.sma50Slope > 0.5) {
      bullScore++;
      evidence.push(`SMA 50 rising (${ind.sma50Slope.toFixed(2)}%)`);
    } else if (ind.sma50Slope < -0.5) {
      evidence.push(`SMA 50 falling (${ind.sma50Slope.toFixed(2)}%)`);
    } else {
      bullScore += 0.5;
      evidence.push("SMA 50 flat");
    }
  }

  // SMA 200 slope
  if (ind.sma200Slope != null) {
    totalSignals++;
    if (ind.sma200Slope > 0.3) {
      bullScore++;
      evidence.push(`SMA 200 rising (${ind.sma200Slope.toFixed(2)}%)`);
    } else if (ind.sma200Slope < -0.3) {
      evidence.push(`SMA 200 falling (${ind.sma200Slope.toFixed(2)}%)`);
    } else {
      bullScore += 0.5;
    }
  }

  // ADX trend strength
  if (ind.adx) {
    totalSignals++;
    if (ind.adx.adx > 25 && ind.adx.plusDI > ind.adx.minusDI) {
      bullScore++;
      evidence.push(`ADX ${ind.adx.adx.toFixed(0)} with +DI > -DI (trending up)`);
    } else if (ind.adx.adx > 25 && ind.adx.minusDI > ind.adx.plusDI) {
      evidence.push(`ADX ${ind.adx.adx.toFixed(0)} with -DI > +DI (trending down)`);
    } else {
      bullScore += 0.5;
      evidence.push(`ADX ${ind.adx.adx.toFixed(0)} (weak trend)`);
    }
  }

  // Medium-term momentum (3M)
  if (ind.momentum3m != null) {
    totalSignals++;
    if (ind.momentum3m > 5) {
      bullScore++;
      evidence.push(`3M momentum +${ind.momentum3m.toFixed(1)}%`);
    } else if (ind.momentum3m < -5) {
      evidence.push(`3M momentum ${ind.momentum3m.toFixed(1)}%`);
    } else {
      bullScore += 0.5;
    }
  }

  // Drawdown from recent high
  const closes = bars.map(b => b.close);
  const recentHigh = Math.max(...closes.slice(-60));
  const drawdown = recentHigh > 0 ? ((recentHigh - ind.price) / recentHigh) * 100 : 0;
  totalSignals++;
  if (drawdown < 5) {
    bullScore++;
    evidence.push(`Near recent high (drawdown ${drawdown.toFixed(1)}%)`);
  } else if (drawdown > 15) {
    evidence.push(`Significant drawdown ${drawdown.toFixed(1)}% from recent high`);
  } else {
    bullScore += 0.5;
    evidence.push(`Moderate drawdown ${drawdown.toFixed(1)}%`);
  }

  // Determine volatility state
  let volState: "low" | "normal" | "high" = "normal";
  if (ind.realizedVol20 != null) {
    if (ind.realizedVol20 > 25) {
      volState = "high";
      evidence.push(`High volatility (${ind.realizedVol20.toFixed(1)}% annualized)`);
    } else if (ind.realizedVol20 < 12) {
      volState = "low";
      evidence.push(`Low volatility (${ind.realizedVol20.toFixed(1)}% annualized)`);
    }
  }

  // Classify regime
  const bullPct = totalSignals > 0 ? bullScore / totalSignals : 0.5;

  let regime: RegimeLabel;
  let trend_direction: "up" | "down" | "flat";
  let trend_strength: "strong" | "moderate" | "weak";

  if (volState === "high" && bullPct >= 0.3 && bullPct <= 0.7) {
    regime = "HIGH_VOLATILITY";
    trend_direction = bullPct > 0.5 ? "up" : bullPct < 0.5 ? "down" : "flat";
    trend_strength = "weak";
  } else if (bullPct >= 0.85) {
    regime = "STRONG_BULL";
    trend_direction = "up";
    trend_strength = "strong";
  } else if (bullPct >= 0.65) {
    regime = "BULL";
    trend_direction = "up";
    trend_strength = "moderate";
  } else if (bullPct <= 0.15) {
    regime = "STRONG_BEAR";
    trend_direction = "down";
    trend_strength = "strong";
  } else if (bullPct <= 0.35) {
    regime = "BEAR";
    trend_direction = "down";
    trend_strength = "moderate";
  } else {
    regime = "SIDEWAYS";
    trend_direction = "flat";
    trend_strength = "weak";
  }

  const confidence = Math.round(Math.min(95, Math.max(20,
    Math.abs(bullPct - 0.5) * 150 + (totalSignals / 7) * 30
  )));

  return { regime, confidence, trend_direction, trend_strength, volatility_state: volState, evidence };
}
