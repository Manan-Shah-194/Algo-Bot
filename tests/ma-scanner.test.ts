import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import type { OHLCVBar } from "../lib/indicators";
import { analyzeMACrossovers } from "../lib/ma-scanner";

const ROOT = path.resolve(__dirname, "..");

function makeGoldenCrossBars(): OHLCVBar[] {
  // 220 bars declining slowly so 50 SMA drops below 200 SMA, then 35 bars surging so 50 SMA crosses ABOVE 200 SMA cleanly
  const bars: OHLCVBar[] = [];
  for (let i = 0; i < 225; i++) {
    const close = 150 - i * 0.22;
    bars.push({ open: close, high: close + 1, low: close - 1, close, volume: 1_000_000 });
  }
  for (let j = 0; j < 40; j++) {
    const close = 101 + j * 1.4;
    const isLast = j === 39;
    bars.push({
      open: close - 0.5,
      high: close + 1.2,
      low: close - 1,
      close,
      volume: isLast ? 2_200_000 : 1_200_000,
    });
  }
  return bars;
}

function makeDeathCrossBars(): OHLCVBar[] {
  // 225 bars uptrend so 50 SMA sits above 200 SMA, then 40 bars sliding hard so 50 SMA crosses BELOW 200 SMA
  const bars: OHLCVBar[] = [];
  for (let i = 0; i < 225; i++) {
    const close = 100 + i * 0.25;
    bars.push({ open: close, high: close + 1, low: close - 1, close, volume: 1_000_000 });
  }
  for (let j = 0; j < 40; j++) {
    const close = 156 - j * 1.8;
    bars.push({ open: close + 0.5, high: close + 1, low: close - 1, close, volume: 1_400_000 });
  }
  return bars;
}

function makeShort9_21BullCrossBars(): OHLCVBar[] {
  // 35 bars drifting down, then last 4 bars sharp bullish rebound so 9 EMA crosses above 21 EMA
  const bars: OHLCVBar[] = [];
  for (let i = 0; i < 35; i++) {
    const close = 120 - i * 0.5;
    bars.push({ open: close + 0.2, high: close + 0.6, low: close - 0.6, close, volume: 800_000 });
  }
  for (let j = 0; j < 4; j++) {
    const close = 103 + (j + 1) * 4.5;
    bars.push({ open: close - 2, high: close + 1, low: close - 2, close, volume: 1_900_000 });
  }
  return bars;
}

describe("Moving Average & Crossover Scanner", () => {
  it("computes SMAs, EMAs, Golden Cross, Bull Stacked alignment, and >=1.5x Volume confirmation", () => {
    const res = analyzeMACrossovers("GOLDU", makeGoldenCrossBars(), { name: "Gold Corp" });
    expect(res).not.toBeNull();
    expect(res!.sma20).not.toBeNull();
    expect(res!.sma50).not.toBeNull();
    expect(res!.sma100).not.toBeNull();
    expect(res!.sma200).not.toBeNull();
    expect(res!.ema9).not.toBeNull();
    expect(res!.ema21).not.toBeNull();
    expect(res!.ema50).not.toBeNull();
    expect(res!.ema200).not.toBeNull();
    expect(res!.golden_cross).toBe(true);
    expect(res!.death_cross).toBe(false);
    expect(res!.ma_alignment).toBe("bull_stacked");
    expect(res!.volume_confirmed).toBe(true);
    expect(res!.volume_ratio).toBeGreaterThanOrEqual(1.5);
  });

  it("detects Death Cross & Bear Stacked alignment accurately", () => {
    const res = analyzeMACrossovers("DEATHU", makeDeathCrossBars());
    expect(res).not.toBeNull();
    expect(res!.death_cross).toBe(true);
    expect(res!.golden_cross).toBe(false);
    expect(res!.ma_alignment).toBe("bear_stacked");
  });

  it("detects fast 9/21 EMA bullish crossover and 20 DMA crossover", () => {
    const res = analyzeMACrossovers("EMAFAST", makeShort9_21BullCrossBars());
    expect(res).not.toBeNull();
    expect(res!.ema_9_21_cross).toBe("bullish");
    expect(res!.crossed_20).toBe("above");
    expect(res!.crossed_ema9).toBe("above");
    expect(res!.volume_confirmed).toBe(true);
  });

  it("wires MA background scan, EMAs, BSE universes, and readable contrast into ScanProvider & UI", () => {
    const provider = fs.readFileSync(path.join(ROOT, "components/ScanProvider.tsx"), "utf8");
    expect(provider).toContain("/api/ma-scanner");
    expect(provider).toContain("startMaScan");
    expect(provider).toContain("stopMaScan");

    const view = fs.readFileSync(path.join(ROOT, "components/hubs/screener/MAScannerView.tsx"), "utf8");
    expect(view).toContain("Golden Cross");
    expect(view).toContain("Death Cross");
    expect(view).toContain("9/21 EMA Bull");
    expect(view).toContain("Volume ≥ 1.5x Only");
    expect(view).toContain("bse100");
    expect(view).toContain("all_bse");
    expect(view).toContain("useScanContext");
  });
});
