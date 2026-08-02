import { all } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getProvider } from "@/lib/data-providers";

interface RecRow {
  id: number;
  ticker: string;
  horizon: string;
  call: string;
  combined_score: number;
  technical_score: number | null;
  fundamental_score: number | null;
  sentiment_score: number | null;
  confidence: number | null;
  created_at: string;
}

export interface SignalAccuracy {
  ticker: string;
  totalSignals: number;
  buyAccuracy: number;
  sellAccuracy: number;
  holdAccuracy: number;
  overallAccuracy: number;
  avgReturnOnBuy: number;
  avgReturnOnSell: number;
  currentSignalStrength: number;
  signalHistory: {
    date: string;
    call: string;
    score: number;
    priceAtSignal: number;
    priceAfter30d: number | null;
    returnPct: number | null;
    correct: boolean | null;
  }[];
}

export async function predictSignalAccuracy(
  ticker: string,
  horizon = "medium"
): Promise<SignalAccuracy> {
  await ensureTables();

  const recs = await all<RecRow>(
    `SELECT * FROM rec_history
     WHERE ticker = ? AND horizon = ?
     ORDER BY created_at ASC`,
    [ticker.toUpperCase(), horizon]
  );

  const provider = getProvider();
  let candles: { time: number; close: number }[] = [];
  try {
    candles = await provider.getOHLC(ticker, "1y");
  } catch {}

  const priceMap = new Map<string, number>();
  for (const c of candles) {
    const d = new Date(c.time * 1000).toISOString().slice(0, 10);
    priceMap.set(d, c.close);
  }

  function findPrice(date: string, offsetDays = 0): number | null {
    const d = new Date(date);
    d.setDate(d.getDate() + offsetDays);
    for (let i = 0; i < 5; i++) {
      const key = new Date(d.getTime() + i * 86400000).toISOString().slice(0, 10);
      const p = priceMap.get(key);
      if (p) return p;
    }
    return null;
  }

  let buyCorrect = 0, buyTotal = 0;
  let sellCorrect = 0, sellTotal = 0;
  let holdCorrect = 0, holdTotal = 0;
  let buyReturnSum = 0, sellReturnSum = 0;

  const signalHistory: SignalAccuracy["signalHistory"] = [];

  for (const rec of recs) {
    const dateStr = rec.created_at.slice(0, 10);
    const priceAtSignal = findPrice(dateStr);
    const priceAfter30d = findPrice(dateStr, 30);

    if (!priceAtSignal) continue;

    let returnPct: number | null = null;
    let correct: boolean | null = null;

    if (priceAfter30d) {
      returnPct = Math.round(((priceAfter30d - priceAtSignal) / priceAtSignal) * 10000) / 100;

      const call = rec.call.toUpperCase();
      if (call === "BUY" || call === "STRONG BUY") {
        buyTotal++;
        correct = returnPct > 0;
        if (correct) buyCorrect++;
        buyReturnSum += returnPct;
      } else if (call === "SELL" || call === "STRONG SELL") {
        sellTotal++;
        correct = returnPct < 0;
        if (correct) sellCorrect++;
        sellReturnSum += returnPct;
      } else {
        holdTotal++;
        correct = Math.abs(returnPct) < 5;
        if (correct) holdCorrect++;
      }
    }

    signalHistory.push({
      date: dateStr,
      call: rec.call,
      score: rec.combined_score,
      priceAtSignal,
      priceAfter30d,
      returnPct,
      correct,
    });
  }

  const buyAccuracy = buyTotal > 0 ? Math.round((buyCorrect / buyTotal) * 100) : 0;
  const sellAccuracy = sellTotal > 0 ? Math.round((sellCorrect / sellTotal) * 100) : 0;
  const holdAccuracy = holdTotal > 0 ? Math.round((holdCorrect / holdTotal) * 100) : 0;

  const totalEvaluated = buyTotal + sellTotal + holdTotal;
  const totalCorrect = buyCorrect + sellCorrect + holdCorrect;
  const overallAccuracy = totalEvaluated > 0 ? Math.round((totalCorrect / totalEvaluated) * 100) : 0;

  // Current signal strength: weighted by historical accuracy + confidence
  const latestRec = recs[recs.length - 1];
  let currentSignalStrength = 50;
  if (latestRec) {
    const baseStrength = latestRec.confidence ?? 50;
    const accuracyBoost = overallAccuracy > 60 ? (overallAccuracy - 50) * 0.3 : 0;
    const dataBoost = Math.min(totalEvaluated * 2, 15);
    currentSignalStrength = Math.min(95, Math.round(baseStrength + accuracyBoost + dataBoost));
  }

  return {
    ticker: ticker.toUpperCase(),
    totalSignals: recs.length,
    buyAccuracy,
    sellAccuracy,
    holdAccuracy,
    overallAccuracy,
    avgReturnOnBuy: buyTotal > 0 ? Math.round((buyReturnSum / buyTotal) * 100) / 100 : 0,
    avgReturnOnSell: sellTotal > 0 ? Math.round((sellReturnSum / sellTotal) * 100) / 100 : 0,
    currentSignalStrength,
    signalHistory: signalHistory.slice(-20),
  };
}
