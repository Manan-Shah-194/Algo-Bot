import { getProvider } from "@/lib/data-providers";

export interface ModelParams {
  ticker: string;
  meanReturn: number;
  dailyVol: number;
  sma50: number;
  sma200: number;
  rsi14: number;
  ema20: number;
  ema50: number;
  trainedOn: number;
  mape: number;
  directionalAccuracy: number;
  trainedAt: string;
}

export interface TrainingResult {
  ticker: string;
  params: ModelParams;
  metrics: {
    mape: number;
    directionalAccuracy: number;
    rmse: number;
    trainSamples: number;
    validationSamples: number;
  };
}

function computeReturns(prices: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    r.push(Math.log(prices[i] / prices[i - 1]));
  }
  return r;
}

function sma(data: number[], period: number): number {
  const slice = data.slice(-Math.min(period, data.length));
  return slice.reduce((s, v) => s + v, 0) / slice.length;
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

function rsi(prices: number[], period = 14): number {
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
  return 100 - 100 / (1 + avgGain / avgLoss);
}

// Walk-forward validation: train on 80%, validate on 20%
function walkForwardValidate(
  prices: number[]
): { mape: number; directionalAccuracy: number; rmse: number; trainN: number; valN: number } {
  const splitIdx = Math.floor(prices.length * 0.8);
  const trainPrices = prices.slice(0, splitIdx);
  const valPrices = prices.slice(splitIdx);

  if (valPrices.length < 5) {
    return { mape: 0, directionalAccuracy: 50, rmse: 0, trainN: trainPrices.length, valN: valPrices.length };
  }

  const trainReturns = computeReturns(trainPrices);
  const meanRet = trainReturns.reduce((s, v) => s + v, 0) / trainReturns.length;

  let sumAPE = 0;
  let correctDir = 0;
  let sumSqErr = 0;

  for (let i = 0; i < valPrices.length - 1; i++) {
    const actual = valPrices[i + 1];
    const predicted = valPrices[i] * Math.exp(meanRet);
    const ape = Math.abs(actual - predicted) / actual;
    sumAPE += ape;
    sumSqErr += (actual - predicted) ** 2;

    const actualDir = actual > valPrices[i] ? 1 : -1;
    const predDir = meanRet > 0 ? 1 : -1;
    if (actualDir === predDir) correctDir++;
  }

  const n = valPrices.length - 1;
  return {
    mape: Math.round((sumAPE / n) * 10000) / 100,
    directionalAccuracy: Math.round((correctDir / n) * 10000) / 100,
    rmse: Math.round(Math.sqrt(sumSqErr / n) * 100) / 100,
    trainN: trainPrices.length,
    valN: valPrices.length,
  };
}

export async function trainModel(ticker: string): Promise<TrainingResult> {
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "1y");

  if (candles.length < 60) {
    throw new Error(`Insufficient data for ${ticker}: need 60+ candles`);
  }

  const closes = candles.map((c) => c.close);
  const returns = computeReturns(closes);
  const meanReturn = returns.reduce((s, v) => s + v, 0) / returns.length;
  const dailyVol =
    Math.sqrt(returns.reduce((s, v) => s + (v - meanReturn) ** 2, 0) / (returns.length - 1));

  const validation = walkForwardValidate(closes);

  const params: ModelParams = {
    ticker: ticker.toUpperCase(),
    meanReturn,
    dailyVol,
    sma50: sma(closes, 50),
    sma200: sma(closes, Math.min(200, closes.length)),
    rsi14: rsi(closes),
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    trainedOn: closes.length,
    mape: validation.mape,
    directionalAccuracy: validation.directionalAccuracy,
    trainedAt: new Date().toISOString(),
  };

  return {
    ticker: ticker.toUpperCase(),
    params,
    metrics: {
      mape: validation.mape,
      directionalAccuracy: validation.directionalAccuracy,
      rmse: validation.rmse,
      trainSamples: validation.trainN,
      validationSamples: validation.valN,
    },
  };
}

export async function trainMultiple(
  tickers: string[]
): Promise<TrainingResult[]> {
  const results: TrainingResult[] = [];
  for (const ticker of tickers) {
    try {
      results.push(await trainModel(ticker));
    } catch {
      // skip tickers with insufficient data
    }
  }
  return results;
}
