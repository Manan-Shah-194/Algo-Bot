import { getProvider } from "@/lib/data-providers";

export interface PriceForecast {
  day: number;
  date: string;
  predicted: number;
  upperBound: number;
  lowerBound: number;
  confidence: number;
}

export interface PredictionResult {
  ticker: string;
  currentPrice: number;
  forecasts: PriceForecast[];
  targets: { d7: number; d30: number; d90: number };
  trend: "bullish" | "bearish" | "neutral";
  annualizedVol: number;
  meanReversion: number;
  method: string;
  generatedAt: string;
}

function sma(data: number[], period: number): number {
  if (data.length < period) return data[data.length - 1];
  const slice = data.slice(-period);
  return slice.reduce((s, v) => s + v, 0) / period;
}

function ema(data: number[], period: number): number {
  if (data.length === 0) return 0;
  const k = 2 / (period + 1);
  let e = data[0];
  for (let i = 1; i < data.length; i++) {
    e = data[i] * k + e * (1 - k);
  }
  return e;
}

function computeReturns(prices: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    r.push(Math.log(prices[i] / prices[i - 1]));
  }
  return r;
}

function stddev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
  const variance = arr.reduce((s, v) => s + (v - mean) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

function computeRSI(prices: number[], period = 14): number {
  if (prices.length < period + 1) return 50;
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = prices.length - period; i < prices.length; i++) {
    const diff = prices[i] - prices[i - 1];
    gains.push(diff > 0 ? diff : 0);
    losses.push(diff < 0 ? -diff : 0);
  }
  const avgGain = gains.reduce((s, v) => s + v, 0) / period;
  const avgLoss = losses.reduce((s, v) => s + v, 0) / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export async function predictPrice(ticker: string): Promise<PredictionResult> {
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "1y");

  if (candles.length < 60) {
    throw new Error(`Insufficient data: need 60+ daily candles, got ${candles.length}`);
  }

  const closes = candles.map((c) => c.close);
  const currentPrice = closes[closes.length - 1];
  const returns = computeReturns(closes);

  const dailyVol = stddev(returns);
  const annualizedVol = dailyVol * Math.sqrt(252);
  const meanReturn = returns.reduce((s, v) => s + v, 0) / returns.length;

  // Mean-reversion signal: how far from 200-day SMA
  const sma200 = sma(closes, Math.min(200, closes.length));
  const sma50 = sma(closes, Math.min(50, closes.length));
  const meanReversion = (currentPrice - sma200) / sma200;

  // RSI for overbought/oversold adjustment
  const rsi = computeRSI(closes);
  let driftAdj = 0;
  if (rsi > 70) driftAdj = -0.0003;
  else if (rsi < 30) driftAdj = 0.0003;

  // Trend from EMA crossover
  const ema20 = ema(closes, 20);
  const ema50 = ema(closes, 50);
  const trend: "bullish" | "bearish" | "neutral" =
    ema20 > ema50 * 1.01 ? "bullish" : ema20 < ema50 * 0.99 ? "bearish" : "neutral";

  // Mean-reversion dampened drift
  const reversionRate = 0.005;
  const baseDrift = meanReturn + driftAdj - reversionRate * meanReversion;

  // Generate 90-day forecasts using geometric Brownian motion with mean-reversion
  const forecasts: PriceForecast[] = [];
  const now = new Date();

  for (let d = 1; d <= 90; d++) {
    const t = d;
    const drift = baseDrift * t;
    const vol = dailyVol * Math.sqrt(t);

    const predicted = currentPrice * Math.exp(drift);
    const upper95 = currentPrice * Math.exp(drift + 1.96 * vol);
    const lower95 = currentPrice * Math.exp(drift - 1.96 * vol);

    // Confidence decreases with time horizon
    const confidence = Math.max(20, 95 - t * 0.6);

    const date = new Date(now);
    date.setDate(date.getDate() + d);

    forecasts.push({
      day: d,
      date: date.toISOString().slice(0, 10),
      predicted: Math.round(predicted * 100) / 100,
      upperBound: Math.round(upper95 * 100) / 100,
      lowerBound: Math.round(lower95 * 100) / 100,
      confidence: Math.round(confidence * 100) / 100,
    });
  }

  return {
    ticker: ticker.toUpperCase(),
    currentPrice,
    forecasts,
    targets: {
      d7: forecasts[6]?.predicted ?? currentPrice,
      d30: forecasts[29]?.predicted ?? currentPrice,
      d90: forecasts[89]?.predicted ?? currentPrice,
    },
    trend,
    annualizedVol: Math.round(annualizedVol * 10000) / 100,
    meanReversion: Math.round(meanReversion * 10000) / 100,
    method: "GBM with mean-reversion, RSI adjustment, EMA trend",
    generatedAt: new Date().toISOString(),
  };
}
