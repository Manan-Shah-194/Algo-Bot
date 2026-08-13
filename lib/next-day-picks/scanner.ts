import { fetchBhavcopy, fetchDeliveryData, fetchBulkDeals, fetchBlockDeals, fetchGainersLosers, getLastTradingDate, getTargetDate, type NSEBhavEntry, type NSEDeliveryEntry, type NSEBulkDeal, type NSEBlockDeal } from "./nse-data";
import { cached } from "../cache";

const SCAN_TTL = 15 * 60 * 1000;

export interface StockSignal {
  symbol: string;
  close: number;
  prevClose: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  volume: number;

  // Computed signals
  closeStrength: number; // 0-100: 100 = closed at day high, 0 = closed at day low
  bodyPct: number; // candle body as % of range
  upperWickPct: number;
  lowerWickPct: number;
  deliveryPct: number | null;
  volumeSurge: number; // ratio vs normal (estimated from value/trades)

  // Factors
  factors: {
    closing_pattern: { score: number; signal: string };
    delivery: { score: number; signal: string };
    volume: { score: number; signal: string };
    momentum: { score: number; signal: string };
    candle: { score: number; signal: string };
    institutional: { score: number; signal: string };
  };

  totalScore: number; // -100 to +100 (positive = bullish, negative = bearish)
  direction: "bullish" | "bearish";
  confidence: number; // 0-100
  reasons: string[];
  bulkDeals: { client: string; type: "BUY" | "SELL"; qty: number; price: number }[];
  blockDeals: { client: string; type: "BUY" | "SELL"; qty: number; price: number }[];
}

export interface NextDayScanResult {
  scan_time: string;
  market_date: string;
  target_date: string;
  data_from_date: string;
  fetch_error: string | null;
  total_scanned: number;
  bullish_picks: StockSignal[];
  bearish_picks: StockSignal[];
  fii_dii: { fii_net: number; dii_net: number } | null;
  market_breadth: { advances: number; declines: number; unchanged: number };
}

function computeCloseStrength(o: number, h: number, l: number, c: number): number {
  const range = h - l;
  if (range <= 0) return 50;
  return Math.round(((c - l) / range) * 100);
}

function computeCandleParts(o: number, h: number, l: number, c: number) {
  const range = h - l;
  if (range <= 0) return { bodyPct: 0, upperWickPct: 0, lowerWickPct: 0 };
  const bodyTop = Math.max(o, c);
  const bodyBot = Math.min(o, c);
  const body = bodyTop - bodyBot;
  const upperWick = h - bodyTop;
  const lowerWick = bodyBot - l;
  return {
    bodyPct: Math.round((body / range) * 100),
    upperWickPct: Math.round((upperWick / range) * 100),
    lowerWickPct: Math.round((lowerWick / range) * 100),
  };
}

function scoreClosingPattern(closeStrength: number, changePct: number): { score: number; signal: string } {
  let score = 0;
  let signal = "";

  if (closeStrength >= 85 && changePct > 0) {
    score = 30 + Math.min(20, changePct * 5);
    signal = "Closed near day high with gains — strong bullish close";
  } else if (closeStrength >= 75 && changePct > 1) {
    score = 25;
    signal = "Strong close in upper range";
  } else if (closeStrength <= 15 && changePct < 0) {
    score = -(30 + Math.min(20, Math.abs(changePct) * 5));
    signal = "Closed near day low with losses — strong bearish close";
  } else if (closeStrength <= 25 && changePct < -1) {
    score = -25;
    signal = "Weak close in lower range";
  } else if (closeStrength >= 70 && changePct < -0.5) {
    score = 15;
    signal = "Recovery close — dipped but recovered to upper range (bullish reversal)";
  } else if (closeStrength <= 30 && changePct > 0.5) {
    score = -15;
    signal = "Fading close — gained but sold off to lower range (bearish reversal)";
  } else {
    signal = "Neutral closing pattern";
  }

  return { score: Math.max(-50, Math.min(50, score)), signal };
}

function scoreDelivery(deliveryPct: number | null, changePct: number): { score: number; signal: string } {
  if (deliveryPct === null) return { score: 0, signal: "Delivery data not available" };

  let score = 0;
  let signal = "";

  if (deliveryPct >= 70 && changePct > 0) {
    score = 25;
    signal = `Very high delivery ${deliveryPct.toFixed(0)}% with price up — strong accumulation`;
  } else if (deliveryPct >= 55 && changePct > 0) {
    score = 15;
    signal = `High delivery ${deliveryPct.toFixed(0)}% with gains — buying conviction`;
  } else if (deliveryPct >= 70 && changePct < -1) {
    score = -20;
    signal = `Very high delivery ${deliveryPct.toFixed(0)}% with price down — institutional selling`;
  } else if (deliveryPct >= 55 && changePct < -1) {
    score = -12;
    signal = `High delivery ${deliveryPct.toFixed(0)}% with losses — selling pressure`;
  } else if (deliveryPct < 25) {
    score = changePct > 0 ? -5 : 5;
    signal = `Low delivery ${deliveryPct.toFixed(0)}% — speculative/trader-driven move`;
  } else {
    signal = `Normal delivery ${deliveryPct.toFixed(0)}%`;
  }

  return { score, signal };
}

function scoreVolume(volume: number, value: number, avgEstimate: number): { score: number; signal: string } {
  // We don't have historical volume average from NSE daily data, so estimate surge from value/trades ratio
  // Use a heuristic: if volume > 2x the estimated average, it's a surge
  const surge = avgEstimate > 0 ? volume / avgEstimate : 1;

  let score = 0;
  let signal = "";

  if (surge >= 3) {
    score = 20;
    signal = `Massive volume surge (~${surge.toFixed(1)}x normal)`;
  } else if (surge >= 2) {
    score = 12;
    signal = `Volume surge (~${surge.toFixed(1)}x normal)`;
  } else if (surge >= 1.5) {
    score = 6;
    signal = `Above-average volume (~${surge.toFixed(1)}x)`;
  } else if (surge < 0.5) {
    score = -3;
    signal = "Very low volume — lack of interest";
  } else {
    signal = "Normal volume";
  }

  return { score, signal };
}

function scoreMomentum(changePct: number): { score: number; signal: string } {
  let score = 0;
  let signal = "";

  if (changePct >= 5) {
    score = 20;
    signal = `Strong rally +${changePct.toFixed(1)}% — momentum continuation likely`;
  } else if (changePct >= 3) {
    score = 14;
    signal = `Solid gain +${changePct.toFixed(1)}%`;
  } else if (changePct >= 1) {
    score = 6;
    signal = `Mild positive +${changePct.toFixed(1)}%`;
  } else if (changePct <= -5) {
    score = -20;
    signal = `Sharp sell-off ${changePct.toFixed(1)}% — bearish momentum`;
  } else if (changePct <= -3) {
    score = -14;
    signal = `Significant decline ${changePct.toFixed(1)}%`;
  } else if (changePct <= -1) {
    score = -6;
    signal = `Mild negative ${changePct.toFixed(1)}%`;
  } else {
    signal = `Flat day (${changePct.toFixed(1)}%)`;
  }

  return { score, signal };
}

function scoreCandlePattern(bodyPct: number, upperWickPct: number, lowerWickPct: number, changePct: number): { score: number; signal: string } {
  let score = 0;
  let signal = "";

  // Hammer (bullish reversal) — small body, long lower wick, little upper wick
  if (bodyPct < 30 && lowerWickPct > 50 && upperWickPct < 15 && changePct <= 0) {
    score = 18;
    signal = "Hammer candle — bullish reversal signal";
  }
  // Inverted hammer / shooting star
  else if (bodyPct < 30 && upperWickPct > 50 && lowerWickPct < 15 && changePct >= 0) {
    score = -15;
    signal = "Shooting star — bearish reversal signal";
  }
  // Marubozu bullish — large body, no wicks
  else if (bodyPct > 80 && changePct > 1) {
    score = 15;
    signal = "Bullish marubozu — strong conviction buying";
  }
  // Marubozu bearish
  else if (bodyPct > 80 && changePct < -1) {
    score = -15;
    signal = "Bearish marubozu — strong conviction selling";
  }
  // Doji — very small body
  else if (bodyPct < 10) {
    score = 0;
    signal = "Doji — indecision, potential reversal";
  } else {
    signal = "Normal candle shape";
  }

  return { score, signal };
}

function scoreInstitutional(
  bulkDeals: { client: string; type: "BUY" | "SELL"; qty: number }[],
  blockDeals: { client: string; type: "BUY" | "SELL"; qty: number }[]
): { score: number; signal: string } {
  const allDeals = [...bulkDeals, ...blockDeals];
  if (allDeals.length === 0) return { score: 0, signal: "No bulk/block deals" };

  const buys = allDeals.filter(d => d.type === "BUY");
  const sells = allDeals.filter(d => d.type === "SELL");
  const buyQty = buys.reduce((s, d) => s + d.qty, 0);
  const sellQty = sells.reduce((s, d) => s + d.qty, 0);

  let score = 0;
  let signal = "";

  if (buys.length > 0 && sells.length === 0) {
    score = 18;
    signal = `Bulk/block BUY by ${buys[0].client}${buys.length > 1 ? ` +${buys.length - 1} more` : ""}`;
  } else if (sells.length > 0 && buys.length === 0) {
    score = -18;
    signal = `Bulk/block SELL by ${sells[0].client}${sells.length > 1 ? ` +${sells.length - 1} more` : ""}`;
  } else if (buyQty > sellQty * 1.5) {
    score = 10;
    signal = `Net institutional buying (${buys.length} buys vs ${sells.length} sells)`;
  } else if (sellQty > buyQty * 1.5) {
    score = -10;
    signal = `Net institutional selling (${sells.length} sells vs ${buys.length} buys)`;
  } else {
    signal = `Mixed institutional activity (${buys.length} buys, ${sells.length} sells)`;
  }

  return { score, signal };
}

export async function scanNextDayPicks(): Promise<NextDayScanResult> {
  return cached<NextDayScanResult>("next_day_scan", SCAN_TTL, async () => {
    let bhavData: NSEBhavEntry[] = [];
    let fetchError: string | null = null;
    const [deliveryData, bulkDeals, blockDeals, gl] = await Promise.all([
      fetchDeliveryData().catch(() => [] as NSEDeliveryEntry[]),
      fetchBulkDeals().catch(() => [] as NSEBulkDeal[]),
      fetchBlockDeals().catch(() => [] as NSEBlockDeal[]),
      fetchGainersLosers().catch(() => ({ gainers: [] as NSEBhavEntry[], losers: [] as NSEBhavEntry[] })),
    ]);
    try {
      bhavData = await fetchBhavcopy();
    } catch (e: any) {
      fetchError = e?.message || "Failed to fetch NSE data";
      console.error("Bhavcopy error:", fetchError);
    }

    const dataFromDate = getLastTradingDate();
    const targetDate = getTargetDate();

    if (bhavData.length === 0) {
      return {
        scan_time: new Date().toISOString(),
        market_date: new Date().toISOString().split("T")[0]!,
        target_date: targetDate,
        data_from_date: dataFromDate,
        fetch_error: fetchError,
        total_scanned: 0,
        bullish_picks: [],
        bearish_picks: [],
        fii_dii: null,
        market_breadth: { advances: 0, declines: 0, unchanged: 0 },
      };
    }

    // Build delivery map
    const deliveryMap = new Map<string, number>();
    for (const d of deliveryData) {
      deliveryMap.set(d.symbol, d.deliveryPct);
    }

    // Build bulk/block deal maps
    const bulkMap = new Map<string, NSEBulkDeal[]>();
    for (const d of bulkDeals) {
      if (!bulkMap.has(d.symbol)) bulkMap.set(d.symbol, []);
      bulkMap.get(d.symbol)!.push(d);
    }
    const blockMap = new Map<string, NSEBlockDeal[]>();
    for (const d of blockDeals) {
      if (!blockMap.has(d.symbol)) blockMap.set(d.symbol, []);
      blockMap.get(d.symbol)!.push(d);
    }

    // Estimate average volume per stock from the dataset itself (median volume)
    const volumes = bhavData.map(b => b.volume).filter(v => v > 0).sort((a, b) => a - b);
    const medianVol = volumes.length > 0 ? volumes[Math.floor(volumes.length / 2)] : 1;

    // Score each stock
    const signals: StockSignal[] = [];

    for (const b of bhavData) {
      if (!b.symbol || b.close <= 0) continue;
      if (b.close < 10) continue;
      // For pre-open data without volume, still analyze price-based signals
      const hasVolume = b.volume > 0;
      const hasOHLC = b.open !== b.close || b.high !== b.close || b.low !== b.close;

      const closeStrength = computeCloseStrength(b.open, b.high, b.low, b.close);
      const { bodyPct, upperWickPct, lowerWickPct } = computeCandleParts(b.open, b.high, b.low, b.close);
      const deliveryPct = deliveryMap.get(b.symbol) ?? null;
      const volumeSurge = medianVol > 0 ? b.volume / medianVol : 1;

      const bDeals = (bulkMap.get(b.symbol) || []).map(d => ({ client: d.clientName, type: d.tradeType, qty: d.quantity, price: d.price }));
      const blDeals = (blockMap.get(b.symbol) || []).map(d => ({ client: d.clientName, type: d.tradeType, qty: d.quantity, price: d.price }));

      const closing = hasOHLC ? scoreClosingPattern(closeStrength, b.changePct) : { score: 0, signal: "No intraday data" };
      const delivery = scoreDelivery(deliveryPct, b.changePct);
      const volume = hasVolume ? scoreVolume(b.volume, b.value, medianVol) : { score: 0, signal: "Volume data not available" };
      const momentum = scoreMomentum(b.changePct);
      const candle = hasOHLC ? scoreCandlePattern(bodyPct, upperWickPct, lowerWickPct, b.changePct) : { score: 0, signal: "No candle data" };
      const institutional = scoreInstitutional(bDeals, blDeals);

      const totalScore = closing.score + delivery.score + volume.score + momentum.score + candle.score + institutional.score;

      const reasons: string[] = [];
      const allFactors = [
        { s: closing.score, sig: closing.signal },
        { s: delivery.score, sig: delivery.signal },
        { s: volume.score, sig: volume.signal },
        { s: momentum.score, sig: momentum.signal },
        { s: candle.score, sig: candle.signal },
        { s: institutional.score, sig: institutional.signal },
      ];
      // Only include non-trivial signals
      for (const f of allFactors) {
        if (Math.abs(f.s) >= 5) reasons.push(f.sig);
      }

      const absScore = Math.abs(totalScore);
      const confidence = Math.min(95, Math.max(10, Math.round(absScore * 1.2)));

      signals.push({
        symbol: b.symbol,
        close: b.close,
        prevClose: b.prevClose,
        changePct: b.changePct,
        open: b.open,
        high: b.high,
        low: b.low,
        volume: b.volume,
        closeStrength,
        bodyPct,
        upperWickPct,
        lowerWickPct,
        deliveryPct,
        volumeSurge,
        factors: {
          closing_pattern: closing,
          delivery,
          volume,
          momentum,
          candle,
          institutional,
        },
        totalScore,
        direction: totalScore >= 0 ? "bullish" : "bearish",
        confidence,
        reasons,
        bulkDeals: bDeals,
        blockDeals: blDeals,
      });
    }

    // Sort by absolute score and pick top picks
    const bullish = signals
      .filter(s => s.totalScore > 15)
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 20);

    const bearish = signals
      .filter(s => s.totalScore < -15)
      .sort((a, b) => a.totalScore - b.totalScore)
      .slice(0, 20);

    // Market breadth
    const advances = bhavData.filter(b => b.changePct > 0).length;
    const declines = bhavData.filter(b => b.changePct < 0).length;
    const unchanged = bhavData.filter(b => b.changePct === 0).length;

    return {
      scan_time: new Date().toISOString(),
      market_date: new Date().toISOString().split("T")[0]!,
      target_date: targetDate,
      data_from_date: dataFromDate,
      fetch_error: null,
      total_scanned: bhavData.length,
      bullish_picks: bullish,
      bearish_picks: bearish,
      fii_dii: null,
      market_breadth: { advances, declines, unchanged },
    };
  });
}
