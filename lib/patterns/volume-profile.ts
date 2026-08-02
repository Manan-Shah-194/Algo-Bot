import { getProvider } from "@/lib/data-providers";
import type { Candle } from "@/lib/data-providers/types";

// ── Types ───────────────────────────────────────────────────────────────────

export interface VolumeBin {
  priceLevel: number;
  volume: number;
  pctOfTotal: number;
}

export interface VolumeProfile {
  bins: VolumeBin[];
  totalVolume: number;
  binSize: number;
}

export interface POC {
  pocPrice: number;
  pocVolume: number;
  significance: string;
}

export interface ValueArea {
  valueAreaHigh: number;
  valueAreaLow: number;
  volumeInVA: number;
  vaWidth: number;
  pctOfTotal: number;
}

export interface VolumeNode {
  price: number;
  volume: number;
  type: "support" | "resistance" | "gap_fill";
  strength: "strong" | "moderate" | "weak";
}

export interface VolumeCluster {
  priceStart: number;
  priceEnd: number;
  totalVolume: number;
  type: "breakout" | "reversal" | "consolidation";
}

export interface TickerVolumeProfile {
  profile: VolumeProfile;
  poc: POC;
  valueArea: ValueArea;
  nodes: VolumeNode[];
  clusters: VolumeCluster[];
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ── 1. Calculate Volume Profile ─────────────────────────────────────────────

export function calculateVolumeProfile(candles: Candle[], numBins?: number): VolumeProfile {
  if (candles.length === 0) return { bins: [], totalVolume: 0, binSize: 0 };

  const allPrices = candles.flatMap((c) => [c.high, c.low]);
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const priceRange = maxPrice - minPrice;

  if (priceRange === 0) {
    return {
      bins: [{ priceLevel: minPrice, volume: candles.reduce((s, c) => s + c.volume, 0), pctOfTotal: 100 }],
      totalVolume: candles.reduce((s, c) => s + c.volume, 0),
      binSize: 1,
    };
  }

  // Auto bin size: aim for ~30 bins or use provided
  const bins = numBins || Math.max(15, Math.min(50, Math.round(priceRange / (minPrice * 0.005))));
  const binSize = priceRange / bins;

  const volumeMap = new Map<number, number>();
  for (let i = 0; i < bins; i++) {
    volumeMap.set(i, 0);
  }

  let totalVolume = 0;
  for (const candle of candles) {
    // Distribute volume across the candle's range
    const candleLow = candle.low;
    const candleHigh = candle.high;
    const startBin = Math.max(0, Math.floor((candleLow - minPrice) / binSize));
    const endBin = Math.min(bins - 1, Math.floor((candleHigh - minPrice) / binSize));
    const binsSpanned = endBin - startBin + 1;
    const volPerBin = candle.volume / binsSpanned;

    for (let b = startBin; b <= endBin; b++) {
      volumeMap.set(b, (volumeMap.get(b) || 0) + volPerBin);
    }
    totalVolume += candle.volume;
  }

  const result: VolumeBin[] = [];
  for (let i = 0; i < bins; i++) {
    const vol = volumeMap.get(i) || 0;
    result.push({
      priceLevel: round2(minPrice + binSize * (i + 0.5)),
      volume: Math.round(vol),
      pctOfTotal: totalVolume > 0 ? round2((vol / totalVolume) * 100) : 0,
    });
  }

  return { bins: result, totalVolume: Math.round(totalVolume), binSize: round2(binSize) };
}

// ── 2. Point of Control ─────────────────────────────────────────────────────

export function identifyPOC(profile: VolumeProfile): POC {
  if (profile.bins.length === 0) {
    return { pocPrice: 0, pocVolume: 0, significance: "No data" };
  }

  let maxBin = profile.bins[0];
  for (const bin of profile.bins) {
    if (bin.volume > maxBin.volume) maxBin = bin;
  }

  const pctOfTotal = (maxBin.volume / profile.totalVolume) * 100;
  let significance: string;
  if (pctOfTotal > 8) significance = "Very strong — price spent significant time here. Acts as major magnet.";
  else if (pctOfTotal > 5) significance = "Strong — notable volume concentration. Key support/resistance level.";
  else if (pctOfTotal > 3) significance = "Moderate — fair value area. Price may consolidate here.";
  else significance = "Weak — volume distributed. No single dominant level.";

  return {
    pocPrice: maxBin.priceLevel,
    pocVolume: maxBin.volume,
    significance,
  };
}

// ── 3. Value Area ───────────────────────────────────────────────────────────

export function identifyValueArea(profile: VolumeProfile): ValueArea {
  if (profile.bins.length === 0) {
    return { valueAreaHigh: 0, valueAreaLow: 0, volumeInVA: 0, vaWidth: 0, pctOfTotal: 0 };
  }

  const targetVolume = profile.totalVolume * 0.7;
  const sorted = [...profile.bins].sort((a, b) => b.volume - a.volume);

  let accumulated = 0;
  const included: VolumeBin[] = [];
  for (const bin of sorted) {
    included.push(bin);
    accumulated += bin.volume;
    if (accumulated >= targetVolume) break;
  }

  const prices = included.map((b) => b.priceLevel);
  const vaHigh = Math.max(...prices);
  const vaLow = Math.min(...prices);

  return {
    valueAreaHigh: round2(vaHigh + profile.binSize / 2),
    valueAreaLow: round2(vaLow - profile.binSize / 2),
    volumeInVA: Math.round(accumulated),
    vaWidth: round2(vaHigh - vaLow + profile.binSize),
    pctOfTotal: round2((accumulated / profile.totalVolume) * 100),
  };
}

// ── 4. Volume Nodes ─────────────────────────────────────────────────────────

export function detectVolumeNodes(profile: VolumeProfile, currentPrice: number): VolumeNode[] {
  if (profile.bins.length === 0) return [];

  const avgVolume = profile.totalVolume / profile.bins.length;
  const nodes: VolumeNode[] = [];

  for (let i = 0; i < profile.bins.length; i++) {
    const bin = profile.bins[i];
    const ratio = bin.volume / avgVolume;

    if (ratio > 2) {
      // High volume node
      const type = bin.priceLevel < currentPrice ? "support" : "resistance";
      const strength = ratio > 4 ? "strong" : ratio > 2.5 ? "moderate" : "weak";
      nodes.push({
        price: bin.priceLevel,
        volume: bin.volume,
        type,
        strength,
      });
    } else if (ratio < 0.3 && i > 0 && i < profile.bins.length - 1) {
      // Low volume gap
      nodes.push({
        price: bin.priceLevel,
        volume: bin.volume,
        type: "gap_fill",
        strength: ratio < 0.1 ? "strong" : "moderate",
      });
    }
  }

  return nodes.sort((a, b) => b.volume - a.volume).slice(0, 10);
}

// ── 5. Horizontal Volume Clusters ───────────────────────────────────────────

export function horizontalVolume(profile: VolumeProfile): VolumeCluster[] {
  if (profile.bins.length < 3) return [];

  const avgVolume = profile.totalVolume / profile.bins.length;
  const clusters: VolumeCluster[] = [];

  let clusterStart = -1;
  let clusterVol = 0;
  let clusterType: "breakout" | "reversal" | "consolidation" = "consolidation";

  for (let i = 0; i < profile.bins.length; i++) {
    const bin = profile.bins[i];
    const ratio = bin.volume / avgVolume;

    if (ratio > 1.5) {
      if (clusterStart === -1) {
        clusterStart = i;
        clusterVol = 0;
      }
      clusterVol += bin.volume;

      // Check if adjacent bins also high → consolidation zone
      // Spike then drop → breakout
      if (i + 1 < profile.bins.length && profile.bins[i + 1].volume / avgVolume < 0.5) {
        clusterType = "breakout";
      } else if (ratio > 3) {
        clusterType = "reversal";
      }
    } else if (clusterStart !== -1) {
      clusters.push({
        priceStart: profile.bins[clusterStart].priceLevel,
        priceEnd: profile.bins[i - 1].priceLevel,
        totalVolume: Math.round(clusterVol),
        type: clusterType,
      });
      clusterStart = -1;
      clusterVol = 0;
      clusterType = "consolidation";
    }
  }

  if (clusterStart !== -1) {
    clusters.push({
      priceStart: profile.bins[clusterStart].priceLevel,
      priceEnd: profile.bins[profile.bins.length - 1].priceLevel,
      totalVolume: Math.round(clusterVol),
      type: clusterType,
    });
  }

  return clusters.sort((a, b) => b.totalVolume - a.totalVolume).slice(0, 8);
}

// ── Ticker Convenience ──────────────────────────────────────────────────────

export async function getVolumeProfileForTicker(ticker: string): Promise<TickerVolumeProfile> {
  const provider = getProvider();
  const candles = await provider.getOHLC(ticker, "3mo");
  if (candles.length < 5) throw new Error("Insufficient data for volume profile");

  const currentPrice = candles[candles.length - 1].close;
  const profile = calculateVolumeProfile(candles);
  const poc = identifyPOC(profile);
  const valueArea = identifyValueArea(profile);
  const nodes = detectVolumeNodes(profile, currentPrice);
  const clusters = horizontalVolume(profile);

  return { profile, poc, valueArea, nodes, clusters };
}
