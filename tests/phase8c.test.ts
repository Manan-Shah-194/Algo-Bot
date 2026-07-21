// Phase 8C focused tests — run with: npx tsx tests/phase8c.test.ts

import {
  classifyBucket,
  scoreTechnicalFromIndicators,
  runBacktest,
  computeBucketStats,
  computeRegimeStats,
  validateSignalFamilies,
  calibrateThresholds,
  computeBenchmarkReturns,
  runFullBacktest,
  SCORE_BUCKETS,
  FORWARD_HORIZONS,
  type BacktestSignal,
  type ForwardHorizon,
} from "../lib/backtesting";
import {
  computeAllIndicators,
  type OHLCVBar,
  type AllIndicators,
} from "../lib/indicators";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (!cond) { console.error(`FAIL: ${msg}`); failed++; }
  else { console.log(`PASS: ${msg}`); passed++; }
}

// ── Helpers ──────────────────────────────────────────────────────────────

function generateBars(count: number, startPrice = 100, trend = 0.001, vol = 0.02): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const change = price * (trend + (Math.random() - 0.5) * vol);
    price = Math.max(1, price + change);
    const high = price * (1 + Math.random() * 0.01);
    const low = price * (1 - Math.random() * 0.01);
    bars.push({
      open: price - change * 0.5,
      high,
      low,
      close: price,
      volume: 1000000 + Math.random() * 500000,
    });
  }
  return bars;
}

function makeMockSignal(overrides: Partial<BacktestSignal> = {}): BacktestSignal {
  return {
    date_index: 200,
    technical_score: 60,
    trend_score: 60,
    momentum_score: 60,
    trend_strength_score: 55,
    volume_score: 50,
    support_resistance_score: 50,
    volatility_score: 55,
    regime: null,
    forward_returns: { 5: 1.5, 20: 3.0, 60: 5.0, 120: 8.0 },
    ...overrides,
  };
}

// ── 1. Score Bucket Classification ────────────────────────────────────────

console.log("\n── Score Bucket Classification ──");

assert(classifyBucket(10) === "<35", "Score 10 → <35 bucket");
assert(classifyBucket(34) === "<35", "Score 34 → <35 bucket");
assert(classifyBucket(35) === "35-45", "Score 35 → 35-45 bucket");
assert(classifyBucket(44) === "35-45", "Score 44 → 35-45 bucket");
assert(classifyBucket(45) === "45-55", "Score 45 → 45-55 bucket");
assert(classifyBucket(54) === "45-55", "Score 54 → 45-55 bucket");
assert(classifyBucket(55) === "55-65", "Score 55 → 55-65 bucket");
assert(classifyBucket(64) === "55-65", "Score 64 → 55-65 bucket");
assert(classifyBucket(65) === "65-75", "Score 65 → 65-75 bucket");
assert(classifyBucket(74) === "65-75", "Score 74 → 65-75 bucket");
assert(classifyBucket(75) === "75-85", "Score 75 → 75-85 bucket");
assert(classifyBucket(84) === "75-85", "Score 84 → 75-85 bucket");
assert(classifyBucket(85) === "85+", "Score 85 → 85+ bucket");
assert(classifyBucket(100) === "85+", "Score 100 → 85+ bucket");
assert(classifyBucket(0) === "<35", "Score 0 → <35 bucket");

// ── 2. Look-Ahead Prevention ──────────────────────────────────────────────

console.log("\n── Look-Ahead Prevention ──");

{
  const bars = generateBars(350, 100, 0.001);

  // Tamper with future data — signals should NOT change
  const barsCopy = bars.map(b => ({ ...b }));
  const signals1 = runBacktest(barsCopy, null);

  // Dramatically change the last 50 bars (future data)
  for (let i = 300; i < 350; i++) {
    barsCopy[i] = { ...barsCopy[i]!, close: barsCopy[i]!.close * 2, high: barsCopy[i]!.high * 2 };
  }
  const signals2 = runBacktest(barsCopy, null);

  // All signals up to index 295 should have identical technical scores
  const matching = signals1.filter(s => s.date_index <= 295);
  const matching2 = signals2.filter(s => s.date_index <= 295);

  assert(matching.length > 0, "Generated signals before tamper zone");
  assert(matching.length === matching2.length, "Same number of signals before tamper zone");

  let allMatch = true;
  for (let i = 0; i < matching.length; i++) {
    if (matching[i]!.technical_score !== matching2[i]!.technical_score) {
      allMatch = false;
      break;
    }
  }
  assert(allMatch, "Technical scores unchanged when future data is modified (no look-ahead)");
}

// ── 3. Forward Returns Correctness ────────────────────────────────────────

console.log("\n── Forward Returns ──");

{
  const bars = generateBars(400, 100, 0.001);
  const signals = runBacktest(bars, null);

  assert(signals.length > 0, "Generated backtest signals from 400-bar series");

  // Verify forward returns are computed correctly
  const sig = signals[0]!;
  for (const h of FORWARD_HORIZONS) {
    const futureIdx = sig.date_index + h;
    if (futureIdx < bars.length) {
      const expected = ((bars[futureIdx]!.close - bars[sig.date_index]!.close) / bars[sig.date_index]!.close) * 100;
      assert(
        Math.abs(sig.forward_returns[h]! - expected) < 0.001,
        `Forward return at ${h}d matches manual calculation`
      );
    }
  }

  // Last signals should have null for distant horizons
  const lastSig = signals[signals.length - 1]!;
  if (lastSig.date_index + 120 >= bars.length) {
    assert(lastSig.forward_returns[120] === null, "120d forward return is null when insufficient future data");
  }
}

// ── 4. Minimum Lookback Enforced ──────────────────────────────────────────

console.log("\n── Minimum Lookback ──");

{
  const shortBars = generateBars(250);
  const signals = runBacktest(shortBars, null);
  // With 250 bars and MIN_LOOKBACK=200, we need 200+120=320 min, so 250 may produce few/no signals
  // But signals should only start at index >= 200
  for (const s of signals) {
    assert(s.date_index >= 200, `Signal at index ${s.date_index} respects min lookback`);
  }
}

{
  const tinyBars = generateBars(100);
  const signals = runBacktest(tinyBars, null);
  assert(signals.length === 0, "No signals from too-short bar series (100 bars)");
}

// ── 5. Technical Score from Indicators ────────────────────────────────────

console.log("\n── Technical Score from Indicators ──");

{
  const bars = generateBars(300, 100, 0.003);
  const ind = computeAllIndicators(bars);
  assert(ind != null, "Indicators computed from 300-bar series");

  if (ind) {
    const scores = scoreTechnicalFromIndicators(ind);
    assert(scores.technical_score >= 0 && scores.technical_score <= 100, "Technical score in 0-100 range");
    assert(scores.trend_score >= 0 && scores.trend_score <= 100, "Trend score in 0-100 range");
    assert(scores.momentum_score >= 0 && scores.momentum_score <= 100, "Momentum score in 0-100 range");
    assert(scores.trend_strength_score >= 0 && scores.trend_strength_score <= 100, "Trend strength score in range");
    assert(scores.volume_score >= 0 && scores.volume_score <= 100, "Volume score in range");
    assert(scores.support_resistance_score >= 0 && scores.support_resistance_score <= 100, "S/R score in range");
    assert(scores.volatility_score >= 0 && scores.volatility_score <= 100, "Volatility score in range");
  }
}

// ── 6. Bucket Statistics ──────────────────────────────────────────────────

console.log("\n── Bucket Statistics ──");

{
  const signals: BacktestSignal[] = [
    makeMockSignal({ technical_score: 70, forward_returns: { 5: 2, 20: 5, 60: 10, 120: 15 } }),
    makeMockSignal({ technical_score: 72, forward_returns: { 5: 1, 20: 3, 60: 8, 120: 12 } }),
    makeMockSignal({ technical_score: 30, forward_returns: { 5: -2, 20: -5, 60: -8, 120: -10 } }),
    makeMockSignal({ technical_score: 50, forward_returns: { 5: 0.5, 20: 1, 60: 2, 120: 4 } }),
  ];

  const benchmarks = { 5: 0.5, 20: 1.0, 60: 3.0, 120: 5.0 } as Record<ForwardHorizon, number | null>;
  const stats = computeBucketStats(signals, benchmarks);

  assert(stats.length === SCORE_BUCKETS.length, "Stats for all 7 buckets");

  const bucket6575 = stats.find(s => s.bucket === "65-75");
  assert(bucket6575 != null && bucket6575.count === 2, "65-75 bucket has 2 signals");
  assert(bucket6575 != null && bucket6575.avg_return[20] != null && bucket6575.avg_return[20]! === 4, "65-75 bucket 20d avg return = 4%");
  assert(bucket6575 != null && bucket6575.win_rate[20] === 100, "65-75 bucket 20d win rate = 100%");

  const bucketBelow35 = stats.find(s => s.bucket === "<35");
  assert(bucketBelow35 != null && bucketBelow35.count === 1, "<35 bucket has 1 signal");
  assert(bucketBelow35 != null && bucketBelow35.avg_return[20]! === -5, "<35 bucket 20d avg return = -5%");

  // Excess returns
  assert(
    bucket6575 != null && bucket6575.avg_excess_return[20] != null && bucket6575.avg_excess_return[20]! === 3,
    "65-75 bucket excess return = 4% - 1% benchmark = 3%"
  );
}

// ── 7. Empty Bucket Handling ──────────────────────────────────────────────

console.log("\n── Empty Bucket Handling ──");

{
  const signals: BacktestSignal[] = [
    makeMockSignal({ technical_score: 50 }),
  ];
  const stats = computeBucketStats(signals, { 5: null, 20: null, 60: null, 120: null });
  const emptyBucket = stats.find(s => s.bucket === "85+");
  assert(emptyBucket != null && emptyBucket.count === 0, "Empty bucket has 0 count");
  assert(emptyBucket != null && emptyBucket.avg_return[20] === null, "Empty bucket returns are null");
}

// ── 8. Regime-Segmented Stats ─────────────────────────────────────────────

console.log("\n── Regime Stats ──");

{
  const bullRegime = {
    regime: "BULL" as const,
    confidence: 70,
    trend_direction: "up" as const,
    trend_strength: "moderate" as const,
    volatility_state: "normal" as const,
    evidence: [],
  };
  const bearRegime = {
    regime: "BEAR" as const,
    confidence: 65,
    trend_direction: "down" as const,
    trend_strength: "moderate" as const,
    volatility_state: "normal" as const,
    evidence: [],
  };

  const signals: BacktestSignal[] = [
    makeMockSignal({ regime: bullRegime, technical_score: 70, forward_returns: { 5: 3, 20: 6, 60: 12, 120: 20 } }),
    makeMockSignal({ regime: bullRegime, technical_score: 30, forward_returns: { 5: -1, 20: -2, 60: -3, 120: -5 } }),
    makeMockSignal({ regime: bearRegime, technical_score: 70, forward_returns: { 5: 1, 20: 2, 60: 3, 120: 5 } }),
  ];

  const regimeStats = computeRegimeStats(signals, { 5: 1, 20: 2, 60: 4, 120: 7 });
  assert(regimeStats.length === 2, "Two regime groups");

  const bullStats = regimeStats.find(r => r.regime === "BULL");
  assert(bullStats != null, "BULL regime group exists");
  assert(bullStats!.stats.some(s => s.count > 0), "BULL group has non-empty buckets");
}

// ── 9. Signal Family Validation ───────────────────────────────────────────

console.log("\n── Signal Family Validation ──");

{
  const signals: BacktestSignal[] = [
    makeMockSignal({ trend_score: 70, momentum_score: 30, forward_returns: { 5: 2, 20: 4, 60: 8, 120: 12 } }),
    makeMockSignal({ trend_score: 75, momentum_score: 70, forward_returns: { 5: 3, 20: 5, 60: 10, 120: 15 } }),
    makeMockSignal({ trend_score: 20, momentum_score: 80, forward_returns: { 5: -1, 20: -3, 60: -5, 120: -8 } }),
  ];

  const validations = validateSignalFamilies(signals);
  assert(validations.length > 0, "Signal validations generated");

  const trendAbove = validations.find(v => v.family === "Trend" && v.direction === "above");
  assert(trendAbove != null && trendAbove.count === 2, "Trend ≥65 matches 2 signals");
  assert(trendAbove != null && trendAbove.avg_forward_return[20] != null, "Trend validation has 20d avg return");

  const trendBelow = validations.find(v => v.family === "Trend (weak)" && v.direction === "below");
  assert(trendBelow != null && trendBelow.count === 1, "Trend ≤35 matches 1 signal");
}

// ── 10. Threshold Calibration ─────────────────────────────────────────────

console.log("\n── Threshold Calibration ──");

{
  // Generate enough signals for calibration
  const signals: BacktestSignal[] = [];
  for (let i = 0; i < 50; i++) {
    const score = 30 + Math.round(Math.random() * 50);
    const ret20 = score > 60 ? 2 + Math.random() * 5 : -1 + Math.random() * 3;
    signals.push(makeMockSignal({
      technical_score: score,
      forward_returns: { 5: ret20 * 0.3, 20: ret20, 60: ret20 * 2, 120: ret20 * 3 },
    }));
  }

  const cal = calibrateThresholds(signals);
  assert(cal.current_buy_threshold === 65, "Current buy threshold is 65");
  assert(cal.current_sell_threshold === 35, "Current sell threshold is 35");
  assert(cal.suggested_buy_threshold >= 55 && cal.suggested_buy_threshold <= 80, "Suggested buy threshold in range");
  assert(cal.suggested_sell_threshold >= 25 && cal.suggested_sell_threshold <= 45, "Suggested sell threshold in range");
  assert(cal.note.length > 0, "Calibration note is non-empty");
}

{
  const signals: BacktestSignal[] = [makeMockSignal()];
  const cal = calibrateThresholds(signals);
  assert(cal.note.includes("Insufficient"), "Insufficient signals returns default note");
}

// ── 11. Full Backtest Runner ──────────────────────────────────────────────

console.log("\n── Full Backtest Runner ──");

{
  const bars = generateBars(400, 100, 0.001);
  const result = runFullBacktest("TEST", bars, null);

  assert(result.ticker === "TEST", "Ticker preserved");
  assert(result.total_signals > 0, "Signals generated");
  assert(result.bucket_stats.length === 7, "7 score buckets");
  assert(result.signal_validations.length > 0, "Signal validations present");
  assert(result.limitations.length >= 5, "At least 5 limitations listed");
  assert(result.limitations.some(l => l.includes("Survivorship")), "Survivorship bias limitation stated");
  assert(result.limitations.some(l => l.includes("Technical-only")), "Technical-only limitation stated");
  assert(result.threshold_calibration.current_buy_threshold === 65, "Current thresholds preserved");
}

// ── 12. Benchmark Returns ─────────────────────────────────────────────────

console.log("\n── Benchmark Returns ──");

{
  const bars = generateBars(400, 100, 0.001);
  const signals = runBacktest(bars, null);
  const bench = computeBenchmarkReturns(bars, signals);

  for (const h of FORWARD_HORIZONS) {
    if (bench[h] != null) {
      assert(typeof bench[h] === "number", `Benchmark ${h}d return is a number`);
    }
  }
}

// ── 13. Step Size Coverage ────────────────────────────────────────────────

console.log("\n── Step Size Coverage ──");

{
  const bars = generateBars(350, 100, 0.001);
  const signals = runBacktest(bars, null);

  // All signals should be at step intervals (every 5 bars)
  if (signals.length >= 2) {
    const step = signals[1]!.date_index - signals[0]!.date_index;
    assert(step === 5, `Signal step size is 5 (got ${step})`);
  }
}

// ── 14. Deterministic Results ─────────────────────────────────────────────

console.log("\n── Deterministic Results ──");

{
  // Use a fixed-trend series (no randomness)
  const bars: OHLCVBar[] = [];
  for (let i = 0; i < 350; i++) {
    const price = 100 + i * 0.1;
    bars.push({
      open: price - 0.05,
      high: price + 0.5,
      low: price - 0.5,
      close: price,
      volume: 1000000,
    });
  }

  const signals1 = runBacktest(bars, null);
  const signals2 = runBacktest(bars, null);

  assert(signals1.length === signals2.length, "Same number of signals on identical input");
  let allSame = true;
  for (let i = 0; i < signals1.length; i++) {
    if (signals1[i]!.technical_score !== signals2[i]!.technical_score) {
      allSame = false;
      break;
    }
  }
  assert(allSame, "All technical scores identical across runs (deterministic)");
}

// ── 15. Score Monotonicity Check ──────────────────────────────────────────

console.log("\n── Score Monotonicity Check ──");

{
  // Higher score buckets should generally have higher average returns
  const signals: BacktestSignal[] = [];
  for (let i = 0; i < 200; i++) {
    const score = 20 + Math.round(i * 0.4);
    const ret = (score - 50) * 0.1 + (Math.random() - 0.5) * 2;
    signals.push(makeMockSignal({
      technical_score: Math.min(100, score),
      forward_returns: { 5: ret * 0.3, 20: ret, 60: ret * 2, 120: ret * 3 },
    }));
  }

  const stats = computeBucketStats(signals, { 5: 0, 20: 0, 60: 0, 120: 0 });
  const nonEmpty = stats.filter(s => s.count > 0 && s.avg_return[20] != null);

  // Check that returns generally increase with score bucket
  if (nonEmpty.length >= 3) {
    const first = nonEmpty[0]!.avg_return[20]!;
    const last = nonEmpty[nonEmpty.length - 1]!.avg_return[20]!;
    assert(last > first, "Higher score buckets have higher avg returns (monotonicity)");
  }
}

// ── 16. Regime Classification in Backtest ─────────────────────────────────

console.log("\n── Regime in Backtest ──");

{
  const bars = generateBars(400, 100, 0.001);
  const niftyBars = generateBars(400, 22000, 0.001);
  const signals = runBacktest(bars, niftyBars);

  const withRegime = signals.filter(s => s.regime != null);
  assert(withRegime.length > 0, "Some signals have regime classification");

  if (withRegime.length > 0) {
    const regimeLabels = new Set(withRegime.map(s => s.regime!.regime));
    assert(regimeLabels.size >= 1, "At least one regime label present");
  }
}

// ── Summary ───────────────────────────────────────────────────────────────

console.log("\n" + "=".repeat(60));
console.log(`Phase 8C Tests: ${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) process.exit(1);
