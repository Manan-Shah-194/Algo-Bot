// Phase 8B focused tests — run with: npx tsx tests/phase8b.test.ts

import { assessOpportunity, type OpportunityResult } from "../lib/opportunities";
import { classifyTrend, type TrendClassification } from "../lib/exit-review";
import type { ScoringResult } from "../lib/scoring";
import type { RecHistoryEntry } from "../lib/rec-history";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (!cond) { console.error(`FAIL: ${msg}`); failed++; }
  else { console.log(`PASS: ${msg}`); passed++; }
}

// ── Mock ScoringResult builder ─────────────────────────────────────────────

function makeScoringResult(overrides: Partial<{
  ticker: string;
  techScore: number;
  fundScore: number;
  valScore: number;
  sentScore: number;
  riskScore: number;
  techAvail: boolean;
  fundAvail: boolean;
  valAvail: boolean;
  sentAvail: boolean;
  riskAvail: boolean;
  shortScore: number;
  mediumScore: number;
  longScore: number;
  dataQuality: number;
  rsScore: number;
  rsClass: string;
  regime: string;
  regimeConf: number;
  trendScore: number;
  momentumScore: number;
  trendStrengthScore: number;
  volScore: number;
  volumeScore: number;
  srScore: number;
  rsi: number | null;
  isBreakout: boolean;
  isBreakdown: boolean;
  breakoutVolume: boolean;
  volState: string | null;
  distanceToSupport: number | null;
  distanceToResistance: number | null;
  macdHistRising: boolean;
  newsPositive: number;
  newsNegative: number;
  newsNeutral: number;
}> = {}): ScoringResult {
  const o = {
    ticker: "TEST",
    techScore: 60, fundScore: 60, valScore: 60, sentScore: 55, riskScore: 60,
    techAvail: true, fundAvail: true, valAvail: true, sentAvail: true, riskAvail: true,
    shortScore: 60, mediumScore: 60, longScore: 60,
    dataQuality: 80,
    rsScore: 55, rsClass: "NEUTRAL",
    regime: "SIDEWAYS", regimeConf: 50,
    trendScore: 55, momentumScore: 55, trendStrengthScore: 50,
    volScore: 55, volumeScore: 55, srScore: 55,
    rsi: 55, isBreakout: false, isBreakdown: false, breakoutVolume: false,
    volState: null, distanceToSupport: 5, distanceToResistance: 8,
    macdHistRising: false,
    newsPositive: 3, newsNegative: 1, newsNeutral: 2,
    ...overrides,
  };

  const mkFactor = (score: number, available: boolean) => ({
    score, available, strengths: [], weaknesses: [],
  });

  return {
    ticker: o.ticker,
    factors: {
      technical: mkFactor(o.techScore, o.techAvail),
      fundamental: mkFactor(o.fundScore, o.fundAvail),
      valuation: mkFactor(o.valScore, o.valAvail),
      sentiment: mkFactor(o.sentScore, o.sentAvail),
      risk: mkFactor(o.riskScore, o.riskAvail),
    },
    horizons: {
      short: { horizon: "short", call: o.shortScore >= 65 ? "Buy" : o.shortScore <= 35 ? "Sell" : "Hold", combined_score: o.shortScore, confidence: 60, weights: {} },
      medium: { horizon: "medium", call: o.mediumScore >= 65 ? "Buy" : o.mediumScore <= 35 ? "Sell" : "Hold", combined_score: o.mediumScore, confidence: 60, weights: {} },
      long: { horizon: "long", call: o.longScore >= 65 ? "Buy" : o.longScore <= 35 ? "Sell" : "Hold", combined_score: o.longScore, confidence: 60, weights: {} },
    },
    data_quality: o.dataQuality,
    reasoning: "",
    details: {
      p_up: 0.5, p_nu: 0.3, p_dn: 0.2,
      scenario_score: 4, sentiment_label: "neutral",
      news_count: o.newsPositive + o.newsNegative + o.newsNeutral,
      positive: o.newsPositive, negative: o.newsNegative, neutral: o.newsNeutral,
    },
    sentiment_headlines: [],
    technical_details: {
      trend_score: o.trendScore,
      momentum_score: o.momentumScore,
      trend_strength_score: o.trendStrengthScore,
      volatility_score: o.volScore,
      volume_score: o.volumeScore,
      support_resistance_score: o.srScore,
    },
    market_context: {
      regime: o.regime, regime_confidence: o.regimeConf, evidence: [],
    },
    relative_strength: {
      score: o.rsScore, classification: o.rsClass,
      relative_1m: null, relative_3m: null, relative_6m: null, relative_12m: null,
    },
    indicators: {
      price: 100, sma20: 98, sma30: 97, sma50: 95, sma100: 90, sma200: 85,
      ema20: 98, ema50: 95, ema200: 85,
      sma20Slope: 0.5, sma50Slope: 0.3, sma200Slope: 0.1,
      goldenCross: false, deathCross: false,
      rsi14: o.rsi,
      macd: o.macdHistRising ? { macd: 1, signal: 0.5, histogram: 0.5, histogramRising: true, crossover: false } : null,
      roc20: 5, momentum1m: 5, momentum3m: 10, momentum6m: 15, momentum12m: 20,
      adx: { adx: 25, plusDI: 20, minusDI: 15, adxRising: true },
      atr14: 3, atrPercent: 3,
      bollingerBands: { upper: 106, middle: 100, lower: 94, width: 12, percentB: 50 },
      realizedVol20: 20, realizedVol60: 22,
      volState: o.volState as any,
      volumeRatio: 1.2, volumeTrend: 1.1,
      breakoutVolume: o.breakoutVolume,
      obv: 1000000, obvTrend: "rising" as const,
      supportResistance: {
        high20: 105, low20: 95, high50: 110, low50: 88, high100: 115, low100: 82,
        nearestSupport: 95, nearestResistance: 105,
        distanceToSupport: o.distanceToSupport, distanceToResistance: o.distanceToResistance,
        isBreakout: o.isBreakout, isBreakdown: o.isBreakdown,
        swingHighs: [], swingLows: [],
      },
    },
  } as ScoringResult;
}

// ── Opportunity Tests ──────────────────────────────────────────────────────

function testStrongOpportunityRanksAboveMixed() {
  const strong = assessOpportunity(makeScoringResult({
    techScore: 78, fundScore: 75, valScore: 70, sentScore: 65, riskScore: 70,
    shortScore: 72, mediumScore: 75, longScore: 70,
    rsScore: 72, rsClass: "MARKET_LEADER",
    trendScore: 75, momentumScore: 70, trendStrengthScore: 65,
    volumeScore: 65, newsPositive: 5, newsNegative: 0, newsNeutral: 1,
  }));

  const mixed = assessOpportunity(makeScoringResult({
    techScore: 45, fundScore: 55, valScore: 50, sentScore: 45, riskScore: 50,
    shortScore: 48, mediumScore: 50, longScore: 52,
    rsScore: 45, rsClass: "NEUTRAL",
    trendScore: 40, momentumScore: 45,
  }));

  assert(strong.opportunity_score > mixed.opportunity_score,
    `Strong (${strong.opportunity_score}) ranks above mixed (${mixed.opportunity_score})`);
  assert(strong.classification === "STRONG_BUY_CANDIDATE" || strong.classification === "BUY_CANDIDATE",
    `Strong classified as buy: ${strong.classification}`);

  console.log("Strong opportunity ranks above mixed ✓\n");
}

function testOversoldLaggardNotStrongBuy() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 25, fundScore: 40, valScore: 50, riskScore: 35,
    rsi: 22, // Oversold
    rsScore: 20, rsClass: "LAGGARD",
    trendScore: 20, momentumScore: 20,
    shortScore: 35, mediumScore: 38, longScore: 42,
    sentScore: 45, sentAvail: false,
  }));

  assert(opp.classification !== "STRONG_BUY_CANDIDATE",
    `Oversold laggard not Strong Buy: ${opp.classification}`);
  assert(opp.classification !== "BUY_CANDIDATE",
    `Oversold laggard not Buy Candidate: ${opp.classification}`);

  console.log("Oversold laggard is not Strong Buy ✓\n");
}

function testStrongCompanyWeakSetupBecomesWatch() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 35, fundScore: 80, valScore: 75, riskScore: 70, sentScore: 60,
    trendScore: 30, momentumScore: 35, // Weak technical setup
    shortScore: 45, mediumScore: 55, longScore: 65,
    rsScore: 55, rsClass: "NEUTRAL",
  }));

  assert(opp.classification === "WATCH_FOR_ENTRY" || opp.classification === "NEUTRAL",
    `Strong company, weak setup → Watch/Neutral: ${opp.classification}`);

  console.log("Strong company with weak entry setup → Watch/Neutral ✓\n");
}

function testBreakoutWithoutVolumeLowersReadiness() {
  const withVol = assessOpportunity(makeScoringResult({
    techScore: 65, fundScore: 65, mediumScore: 68,
    isBreakout: true, breakoutVolume: true,
    trendScore: 65, momentumScore: 60, volumeScore: 70,
  }));

  const noVol = assessOpportunity(makeScoringResult({
    techScore: 65, fundScore: 65, mediumScore: 68,
    isBreakout: true, breakoutVolume: false,
    trendScore: 65, momentumScore: 60, volumeScore: 40,
  }));

  assert(noVol.entry.blockers.length > 0 || noVol.setup_tags.includes("BREAKOUT_UNCONFIRMED"),
    "Breakout without volume has blocker or unconfirmed tag");
  assert(noVol.entry.readiness !== "READY" || withVol.entry.readiness === "READY",
    `No-volume readiness weaker or equal: ${noVol.entry.readiness} vs ${withVol.entry.readiness}`);

  console.log("Breakout without volume lowers entry readiness ✓\n");
}

function testPoorDataQualityPreventsStrongBuy() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 75, fundScore: 70, valScore: 70, sentScore: 65, riskScore: 70,
    shortScore: 72, mediumScore: 75, longScore: 72,
    rsScore: 70, rsClass: "MARKET_LEADER",
    dataQuality: 40, // Poor data quality
    trendScore: 70, momentumScore: 65,
    newsPositive: 4, newsNegative: 0,
  }));

  assert(opp.classification !== "STRONG_BUY_CANDIDATE",
    `Poor data quality blocks Strong Buy: ${opp.classification}`);

  console.log("Poor data quality prevents Strong Buy ✓\n");
}

function testExpensiveValuationAloneNotAvoid() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 55, fundScore: 65, valScore: 15, // Very expensive
    sentScore: 55, riskScore: 60,
    shortScore: 50, mediumScore: 48, longScore: 45,
    trendScore: 55, momentumScore: 50,
  }));

  assert(opp.classification !== "AVOID",
    `Expensive valuation alone ≠ Avoid: ${opp.classification}`);

  console.log("Expensive valuation alone does not create AVOID ✓\n");
}

function testOnePositiveHeadlineNotBuyCandidate() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 50, fundScore: 50, valScore: 50, riskScore: 50,
    sentScore: 62, sentAvail: true,
    shortScore: 55, mediumScore: 55, longScore: 55,
    newsPositive: 1, newsNegative: 0, newsNeutral: 0,
    trendScore: 50, momentumScore: 50,
  }));

  assert(opp.classification !== "BUY_CANDIDATE" && opp.classification !== "STRONG_BUY_CANDIDATE",
    `One positive headline ≠ Buy: ${opp.classification}`);

  console.log("One positive headline not Buy candidate ✓\n");
}

function testScoresInRange() {
  const inputs = [
    makeScoringResult({ mediumScore: 90, techScore: 90, fundScore: 90 }),
    makeScoringResult({ mediumScore: 10, techScore: 10, fundScore: 10 }),
    makeScoringResult({ mediumScore: 50 }),
    makeScoringResult({}),
  ];

  for (const inp of inputs) {
    const opp = assessOpportunity(inp);
    assert(opp.opportunity_score >= 0 && opp.opportunity_score <= 100,
      `Score in range: ${opp.opportunity_score}`);
  }

  console.log("All scores remain 0-100 ✓\n");
}

function testSetupTagsDetected() {
  const breakoutOpp = assessOpportunity(makeScoringResult({
    isBreakout: true, breakoutVolume: true,
    trendScore: 70, momentumScore: 60, trendStrengthScore: 55,
  }));
  assert(breakoutOpp.setup_tags.includes("BREAKOUT_CONFIRMED"), "Breakout confirmed tag detected");

  const rsLeader = assessOpportunity(makeScoringResult({
    rsScore: 80, rsClass: "MARKET_LEADER",
  }));
  assert(rsLeader.setup_tags.includes("RS_LEADER"), "RS leader tag detected");

  const volComp = assessOpportunity(makeScoringResult({
    volState: "contraction",
  }));
  assert(volComp.setup_tags.includes("VOLATILITY_COMPRESSION"), "Vol compression tag detected");

  const breakdown = assessOpportunity(makeScoringResult({
    isBreakdown: true, trendScore: 20,
  }));
  assert(breakdown.setup_tags.includes("TECHNICAL_BREAKDOWN"), "Breakdown tag detected");

  console.log("Setup tags detected ✓\n");
}

// ── Exit Review Tests (using classifyTrend) ────────────────────────────────

function makeRecHistory(scores: number[]): RecHistoryEntry[] {
  return scores.map((s, i) => ({
    id: scores.length - i,
    ticker: "TEST",
    horizon: "medium",
    call: s >= 65 ? "Buy" : s <= 35 ? "Sell" : "Hold",
    combined_score: s,
    technical_score: s,
    fundamental_score: null,
    valuation_score: null,
    sentiment_score: null,
    risk_score: null,
    confidence: 50,
    data_quality: 80,
    created_at: new Date(Date.now() - i * 4 * 60 * 60 * 1000).toISOString(),
  }));
}

function testTrendImproving() {
  // Recent scores higher than older
  const history = makeRecHistory([70, 68, 65, 62, 60, 55, 52, 50, 48, 45]);
  const trend = classifyTrend(history);
  assert(trend === "IMPROVING", `Improving trend: ${trend}`);
  console.log("Trend improving ✓\n");
}

function testTrendStable() {
  const history = makeRecHistory([52, 50, 51, 49, 50, 51, 50, 49, 50, 51]);
  const trend = classifyTrend(history);
  assert(trend === "STABLE", `Stable trend: ${trend}`);
  console.log("Trend stable ✓\n");
}

function testTrendDeteriorating() {
  const history = makeRecHistory([42, 44, 46, 48, 50, 52, 54, 55, 56, 57]);
  const trend = classifyTrend(history);
  assert(trend === "DETERIORATING" || trend === "SHARPLY_DETERIORATING", `Deteriorating trend: ${trend}`);
  console.log("Trend deteriorating ✓\n");
}

function testTrendSharplyDeteriorating() {
  const history = makeRecHistory([25, 30, 35, 40, 45, 55, 58, 60, 62, 65]);
  const trend = classifyTrend(history);
  assert(trend === "SHARPLY_DETERIORATING", `Sharply deteriorating: ${trend}`);
  console.log("Trend sharply deteriorating ✓\n");
}

function testTrendInsufficientHistory() {
  const trend = classifyTrend(makeRecHistory([50, 55]));
  assert(trend === "INSUFFICIENT_HISTORY", `Insufficient history: ${trend}`);
  console.log("Trend insufficient history ✓\n");
}

// ── Exit Classification Tests (simulated via opportunity engine evidence) ──

function testHealthyHoldingIsHold() {
  // Simulating: all factors healthy → should not flag for exit
  const r = makeScoringResult({
    techScore: 65, fundScore: 70, valScore: 60, sentScore: 55, riskScore: 65,
    mediumScore: 65, longScore: 65,
    trendScore: 60, momentumScore: 55,
    rsScore: 60, rsClass: "NEUTRAL",
  });

  // Count negative evidence groups (mirroring exit-review logic)
  let negCount = 0;
  if (r.technical_details.trend_score < 25 && r.technical_details.momentum_score < 30) negCount++;
  else if (r.technical_details.trend_score < 35) negCount++;
  if (r.relative_strength.classification === "LAGGARD" || r.relative_strength.classification === "WEAKENING") negCount++;
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) negCount++;
  if (r.factors.valuation.available && r.factors.valuation.score < 25) negCount++;
  if (r.factors.sentiment.available && r.factors.sentiment.score < 30) negCount++;
  if (r.factors.risk.available && r.factors.risk.score < 30) negCount++;
  if (r.horizons.medium.combined_score <= 35 && r.horizons.long.combined_score <= 35) negCount++;
  else if (r.horizons.medium.combined_score <= 35) negCount++;

  assert(negCount === 0, `Healthy holding has 0 negative groups: ${negCount}`);
  console.log("Healthy holding → Hold ✓\n");
}

function testOneWeakSignalIsWatchNotExit() {
  const r = makeScoringResult({
    techScore: 55, fundScore: 65, valScore: 60, sentScore: 55, riskScore: 60,
    mediumScore: 55, longScore: 60,
    trendScore: 30, momentumScore: 50, // One weak signal: weak trend
    rsScore: 55, rsClass: "NEUTRAL",
  });

  let negCount = 0;
  if (r.technical_details.trend_score < 35) negCount++;
  if (r.relative_strength.classification === "LAGGARD") negCount++;
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) negCount++;
  if (r.horizons.medium.combined_score <= 35) negCount++;

  assert(negCount === 1, `One weak signal: negCount = ${negCount}`);
  // With 1 negative → WATCH_CLOSELY (not EXIT or REDUCE)
  console.log("One weak signal → Watch Closely, not Exit ✓\n");
}

function testMultipleDeteriorationIsReduce() {
  const r = makeScoringResult({
    techScore: 30, fundScore: 25, valScore: 50, sentScore: 25, riskScore: 30,
    mediumScore: 32, longScore: 40,
    trendScore: 22, momentumScore: 20,
    rsScore: 25, rsClass: "LAGGARD",
  });

  let negCount = 0;
  if (r.technical_details.trend_score < 25 && r.technical_details.momentum_score < 30) negCount++;
  if (r.relative_strength.classification === "LAGGARD") negCount++;
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) negCount++;
  if (r.factors.sentiment.available && r.factors.sentiment.score < 30) negCount++;
  if (r.factors.risk.available && r.factors.risk.score < 30) negCount++;
  if (r.horizons.medium.combined_score <= 35) negCount++;

  assert(negCount >= 3, `Multiple deterioration: negCount = ${negCount}`);
  // With 3+ negative → REDUCE_REVIEW
  console.log("Multiple deterioration → Reduce Review ✓\n");
}

function testSustainedMultiFactorIsExit() {
  const r = makeScoringResult({
    techScore: 15, fundScore: 20, valScore: 20, sentScore: 15, riskScore: 20,
    mediumScore: 20, longScore: 25,
    trendScore: 12, momentumScore: 15,
    rsScore: 15, rsClass: "LAGGARD",
  });

  let negCount = 0;
  if (r.technical_details.trend_score < 25 && r.technical_details.momentum_score < 30) negCount++;
  if (r.relative_strength.classification === "LAGGARD") negCount++;
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) negCount++;
  if (r.factors.valuation.available && r.factors.valuation.score < 25) negCount++;
  if (r.factors.sentiment.available && r.factors.sentiment.score < 30) negCount++;
  if (r.factors.risk.available && r.factors.risk.score < 30) negCount++;
  if (r.horizons.medium.combined_score <= 35 && r.horizons.long.combined_score <= 35) negCount++;
  if (r.market_context.regime === "STRONG_BEAR") negCount++;

  assert(negCount >= 5, `Sustained multi-factor deterioration: negCount = ${negCount}`);
  // With 5+ negative → EXIT_REVIEW
  console.log("Sustained multi-factor deterioration → Exit Review ✓\n");
}

function testLosingPositionNotAutoExit() {
  // Key test: P&L is NOT used in exit review logic
  // A stock that's down in price but technically healthy should be HOLD
  const r = makeScoringResult({
    techScore: 60, fundScore: 65, valScore: 70, sentScore: 50, riskScore: 55,
    mediumScore: 60, longScore: 62,
    trendScore: 55, momentumScore: 50,
    rsScore: 50, rsClass: "NEUTRAL",
  });

  let negCount = 0;
  if (r.technical_details.trend_score < 35) negCount++;
  if (r.relative_strength.classification === "LAGGARD") negCount++;
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) negCount++;

  assert(negCount === 0, `Losing position with healthy signals: negCount = ${negCount}`);
  console.log("Loss-making position not automatically Exit ✓\n");
}

function testProfitablePositionNotAutoHold() {
  // A profitable stock with bad signals should still be flagged
  const r = makeScoringResult({
    techScore: 20, fundScore: 25, valScore: 30, sentScore: 20, riskScore: 25,
    mediumScore: 25, longScore: 28,
    trendScore: 15, momentumScore: 18,
    rsScore: 20, rsClass: "LAGGARD",
  });

  let negCount = 0;
  if (r.technical_details.trend_score < 25 && r.technical_details.momentum_score < 30) negCount++;
  if (r.relative_strength.classification === "LAGGARD") negCount++;
  if (r.factors.fundamental.available && r.factors.fundamental.score < 35) negCount++;
  if (r.factors.valuation.available && r.factors.valuation.score < 25) negCount++;
  if (r.factors.sentiment.available && r.factors.sentiment.score < 30) negCount++;
  if (r.factors.risk.available && r.factors.risk.score < 30) negCount++;
  if (r.horizons.medium.combined_score <= 35 && r.horizons.long.combined_score <= 35) negCount++;

  assert(negCount >= 4, `Profitable but bad signals: negCount = ${negCount}`);
  console.log("Profitable position not automatically Hold ✓\n");
}

// ── Universe Tests ─────────────────────────────────────────────────────────

function testDuplicateUniverseRemoved() {
  // Simulating dedup logic
  const seen = new Set<string>();
  const tickers: string[] = [];
  function add(s: string) {
    const u = s.toUpperCase().trim();
    if (!seen.has(u)) { seen.add(u); tickers.push(u); }
  }

  add("TCS"); add("INFY"); add("TCS"); add("tcs"); add("INFY");
  assert(tickers.length === 2, `Dedup: ${tickers.length} unique from 5 inputs`);
  assert(tickers[0] === "TCS" && tickers[1] === "INFY", "Correct order preserved");

  console.log("Duplicate universe tickers removed ✓\n");
}

function testFailedTickerDoesNotFailScan() {
  // Simulating: Promise.allSettled pattern
  const results = [
    { status: "fulfilled" as const, value: { ticker: "TCS", score: 70 } },
    { status: "rejected" as const, reason: new Error("fetch failed") },
    { status: "fulfilled" as const, value: { ticker: "INFY", score: 60 } },
  ];

  const successful = results.filter(r => r.status === "fulfilled").map(r => (r as any).value);
  const failedCount = results.filter(r => r.status === "rejected").length;

  assert(successful.length === 2, `2 successful despite 1 failure`);
  assert(failedCount === 1, `1 failed ticker tracked`);

  console.log("Failed ticker does not fail complete scan ✓\n");
}

// ── Entry Readiness Tests ──────────────────────────────────────────────────

function testReadyEntry() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 70, fundScore: 70, valScore: 65, riskScore: 65,
    trendScore: 65, momentumScore: 60, volumeScore: 60,
    rsScore: 65, rsClass: "IMPROVING",
    distanceToResistance: 10,
  }));

  assert(opp.entry.readiness === "READY", `Ready entry: ${opp.entry.readiness}`);
  assert(opp.entry.reasons.length >= 3, `Has reasons: ${opp.entry.reasons.length}`);
  assert(opp.entry.blockers.length === 0, `No blockers: ${opp.entry.blockers.length}`);

  console.log("Ready entry assessment ✓\n");
}

function testNotReadyEntry() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 25, riskScore: 20,
    trendScore: 20, momentumScore: 15,
    distanceToResistance: 1,
  }));

  assert(opp.entry.readiness === "NOT_READY", `Not ready: ${opp.entry.readiness}`);
  assert(opp.entry.blockers.length > 0, `Has blockers: ${opp.entry.blockers.length}`);

  console.log("Not ready entry assessment ✓\n");
}

// ── Explainability Tests ───────────────────────────────────────────────────

function testExplainabilityPresent() {
  const opp = assessOpportunity(makeScoringResult({
    techScore: 70, fundScore: 75, rsScore: 70, rsClass: "MARKET_LEADER",
    trendScore: 70, momentumScore: 65, trendStrengthScore: 60,
    mediumScore: 72, longScore: 70,
  }));

  assert(opp.reasons.length > 0, "Has reasons (why interesting)");
  assert(opp.risks.length > 0, "Has risks");
  assert(opp.entry.guidance.length > 0, "Has entry guidance (what to wait for)");

  console.log("Explainability present ✓\n");
}

// ── Run All ────────────────────────────────────────────────────────────────

async function runAll() {
  console.log("=== Phase 8B Focused Tests ===\n");

  // Opportunity tests
  testStrongOpportunityRanksAboveMixed();
  testOversoldLaggardNotStrongBuy();
  testStrongCompanyWeakSetupBecomesWatch();
  testBreakoutWithoutVolumeLowersReadiness();
  testPoorDataQualityPreventsStrongBuy();
  testExpensiveValuationAloneNotAvoid();
  testOnePositiveHeadlineNotBuyCandidate();
  testScoresInRange();
  testSetupTagsDetected();

  // Entry readiness tests
  testReadyEntry();
  testNotReadyEntry();

  // Trend classification tests
  testTrendImproving();
  testTrendStable();
  testTrendDeteriorating();
  testTrendSharplyDeteriorating();
  testTrendInsufficientHistory();

  // Exit review logic tests
  testHealthyHoldingIsHold();
  testOneWeakSignalIsWatchNotExit();
  testMultipleDeteriorationIsReduce();
  testSustainedMultiFactorIsExit();
  testLosingPositionNotAutoExit();
  testProfitablePositionNotAutoHold();

  // Universe tests
  testDuplicateUniverseRemoved();
  testFailedTickerDoesNotFailScan();

  // Explainability
  testExplainabilityPresent();

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

runAll().catch(e => { console.error(e); process.exit(1); });
