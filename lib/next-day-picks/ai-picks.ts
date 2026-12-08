import { generateResponse, type LLMMessage } from "../chatbot/llm";
import { scanNextDayPicks, type NextDayScanResult, type StockSignal } from "./scanner";
import { fetchFIIDIIActivity, getLastTradingDate, getTargetDate } from "./nse-data";
import { cached } from "../cache";

const AI_PICK_TTL = 20 * 60 * 1000; // 20 min

export interface AINextDayPick {
  symbol: string;
  direction: "bullish" | "bearish";
  conviction: "high" | "medium" | "low";
  expected_move_pct: { low: number; mid: number; high: number };
  entry_strategy: string;
  stop_loss_pct: number;
  target_pct: number;
  risk_reward: number;
  reasoning: string;
  key_factors: string[];
}

export interface AINextDayReport {
  scan_time: string;
  market_date: string;
  target_date: string;
  data_from_date: string;
  market_outlook: string;
  market_breadth: { advances: number; declines: number; unchanged: number };
  fii_dii_summary: string;
  total_scanned: number;
  top_bullish: AINextDayPick[];
  top_bearish: AINextDayPick[];
  raw_bullish_count: number;
  raw_bearish_count: number;
  disclaimer: string;
  model_source?: "gemini" | "groq" | "deterministic";
  validation_note?: string;
  diagnostics?: NextDayScanResult["diagnostics"];
}

function buildScanSummary(scan: NextDayScanResult, fiiDii: { fii_net: number; dii_net: number } | null): string {
  const lines: string[] = [];

  lines.push(`Market Date: ${scan.market_date}`);
  lines.push(`Total Stocks Scanned: ${scan.total_scanned}`);
  lines.push(`Market Breadth: ${scan.market_breadth.advances} advances, ${scan.market_breadth.declines} declines, ${scan.market_breadth.unchanged} unchanged`);
  const advDecRatio = scan.market_breadth.declines > 0 ? (scan.market_breadth.advances / scan.market_breadth.declines).toFixed(2) : "∞";
  lines.push(`Advance/Decline Ratio: ${advDecRatio}`);

  if (fiiDii) {
    lines.push(`\nFII/FPI Net: ₹${fiiDii.fii_net.toFixed(0)} Cr (${fiiDii.fii_net >= 0 ? "BUYING" : "SELLING"})`);
    lines.push(`DII Net: ₹${fiiDii.dii_net.toFixed(0)} Cr (${fiiDii.dii_net >= 0 ? "BUYING" : "SELLING"})`);
  }

  function formatPick(s: StockSignal): string {
    const parts = [
      `${s.symbol}: Close ₹${s.close} (${s.changePct >= 0 ? "+" : ""}${s.changePct.toFixed(1)}%)`,
      `Score: ${s.totalScore}`,
      `Close Strength: ${s.closeStrength}/100`,
      s.deliveryPct !== null ? `Delivery: ${s.deliveryPct.toFixed(0)}%` : null,
      `Volume Surge: ${s.volumeSurge.toFixed(1)}x`,
      `Candle: body ${s.bodyPct}%, upper wick ${s.upperWickPct}%, lower wick ${s.lowerWickPct}%`,
      `Historical confirmation: ${s.factors.historical.signal}`,
      s.bulkDeals.length > 0 ? `Bulk deals: ${s.bulkDeals.map(d => `${d.type} by ${d.client}`).join(", ")}` : null,
      s.blockDeals.length > 0 ? `Block deals: ${s.blockDeals.map(d => `${d.type} by ${d.client}`).join(", ")}` : null,
      `Reasons: ${s.reasons.join("; ")}`,
    ].filter(Boolean);
    return parts.join(" | ");
  }

  if (scan.bullish_picks.length > 0) {
    lines.push(`\n--- TOP BULLISH CANDIDATES (${scan.bullish_picks.length}) ---`);
    for (const p of scan.bullish_picks.slice(0, 15)) {
      lines.push(formatPick(p));
    }
  }

  if (scan.bearish_picks.length > 0) {
    lines.push(`\n--- TOP BEARISH CANDIDATES (${scan.bearish_picks.length}) ---`);
    for (const p of scan.bearish_picks.slice(0, 15)) {
      lines.push(formatPick(p));
    }
  }

  return lines.join("\n");
}

const SYSTEM_PROMPT = `You are an expert Indian stock market analyst specializing in next-day momentum predictions based on end-of-day data.

You analyze NSE closing data including: closing price patterns, delivery percentages, volume surges, candle patterns, bulk/block deals, and FII/DII activity to predict which stocks are most likely to rally UP or DOWN the next trading day.

You MUST respond in valid JSON (no markdown, no code fences) with this exact structure:
{
  "market_outlook": "<1-2 sentence market outlook for tomorrow based on breadth, FII/DII, and overall sentiment>",
  "fii_dii_summary": "<1 sentence on FII/DII impact>",
  "top_bullish": [
    {
      "symbol": "SYMBOL",
      "conviction": "high" | "medium" | "low",
      "expected_move_pct": {"low": <number>, "mid": <number>, "high": <number>},
      "entry_strategy": "<how to enter — gap up buy, wait for pullback, etc>",
      "stop_loss_pct": <number, e.g. 1.5>,
      "target_pct": <number, e.g. 3>,
      "risk_reward": <number, e.g. 2>,
      "reasoning": "<2-3 sentences explaining why this stock should rally tomorrow>",
      "key_factors": ["factor1", "factor2", "factor3"]
    }
  ],
  "top_bearish": [same structure as bullish]
}

Rules:
1. Pick max 5 bullish and 5 bearish — QUALITY over quantity. Skip if nothing is convincing.
2. High conviction = 3+ strong factors aligning. Medium = 2 factors. Low = 1 strong factor.
3. Stop loss should be tight (1-3% for intraday/BTST). Target should give at least 1.5:1 R:R.
4. Consider delivery % heavily — high delivery with price move = institutional conviction.
5. Bulk/block deals by known institutions (mutual funds, FIIs) are very strong signals.
6. Close strength > 85 with above-average volume = likely gap-up opening next day.
7. Be honest — if data is weak or signals are mixed, say so. Don't force picks.
8. Select symbols only from the candidate lists supplied in the user message. Never invent a symbol or use an index, crypto, rights entitlement, SME-only series, or non-equity instrument.
9. This is for BTST (Buy Today Sell Tomorrow) or next-day intraday plays.`;

export async function generateAINextDayPicks(): Promise<AINextDayReport> {
  const dataDate = getLastTradingDate();
  const targetDate = getTargetDate();
  return cached<AINextDayReport>(`ai_next_day_picks:${dataDate}:${targetDate}`, AI_PICK_TTL, async () => {
    const [scan, fiiDii] = await Promise.all([
      scanNextDayPicks(),
      fetchFIIDIIActivity(),
    ]);

    if (scan.total_scanned === 0) {
      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        market_outlook: "NSE data could not be fetched right now. The NSE API may be temporarily unavailable — try refreshing in a few minutes.",
        market_breadth: scan.market_breadth,
        fii_dii_summary: "FII/DII data not available.",
        total_scanned: 0,
        top_bullish: [],
        top_bearish: [],
        raw_bullish_count: 0,
        raw_bearish_count: 0,
        disclaimer: "This is AI-generated analysis for educational purposes only. Not investment advice.",
        model_source: "deterministic",
        validation_note: "No eligible NSE equity/ETF candidates were available.",
        diagnostics: scan.diagnostics,
      };
    }

    const summary = buildScanSummary(scan, fiiDii);

    const messages: LLMMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Analyze today's NSE closing data and give me your top picks for tomorrow:\n\n${summary}` },
    ];

    try {
      const response = await generateResponse(messages, { temperature: 0.2, max_tokens: 3000 });
      const cleaned = response.content.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
      const parsed = JSON.parse(cleaned);

      const bullishCandidates = new Map(scan.bullish_picks.map(p => [p.symbol, p]));
      const bearishCandidates = new Map(scan.bearish_picks.map(p => [p.symbol, p]));
      const mapPick = (p: any, dir: "bullish" | "bearish"): AINextDayPick | null => {
        const symbol = String(p?.symbol || "").trim().toUpperCase();
        const candidate = (dir === "bullish" ? bullishCandidates : bearishCandidates).get(symbol);
        if (!candidate) return null;
        const stop = Number(p.stop_loss_pct);
        const target = Number(p.target_pct);
        const expected = p.expected_move_pct || {};
        const low = Number(expected.low);
        const mid = Number(expected.mid);
        const high = Number(expected.high);
        if (![stop, target, low, mid, high].every(Number.isFinite) || stop <= 0 || target <= 0 || target / stop < 1.5) return null;
        return {
          symbol,
          direction: dir,
          conviction: p.conviction === "high" || p.conviction === "medium" ? p.conviction : "low",
          expected_move_pct: { low, mid, high },
          entry_strategy: String(p.entry_strategy || "Wait for confirmation; avoid chasing a gap.").slice(0, 240),
          stop_loss_pct: Math.min(5, Math.max(0.5, stop)),
          target_pct: Math.min(12, Math.max(1, target)),
          risk_reward: Math.round((target / stop) * 10) / 10,
          reasoning: String(p.reasoning || candidate.reasons.join(". ")).slice(0, 600),
          key_factors: Array.isArray(p.key_factors) ? p.key_factors.map(String).slice(0, 4) : candidate.reasons.slice(0, 4),
        };
      };
      const bullish = (parsed.top_bullish || []).map((p: any) => mapPick(p, "bullish")).filter(Boolean).slice(0, 5) as AINextDayPick[];
      const bearish = (parsed.top_bearish || []).map((p: any) => mapPick(p, "bearish")).filter(Boolean).slice(0, 5) as AINextDayPick[];
      if (bullish.length === 0 && bearish.length === 0 && (scan.bullish_picks.length > 0 || scan.bearish_picks.length > 0)) {
        throw new Error("AI output did not pass candidate and risk validation");
      }

      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        market_outlook: parsed.market_outlook || "Market outlook not available.",
        market_breadth: scan.market_breadth,
        fii_dii_summary: parsed.fii_dii_summary || "FII/DII data not available.",
        total_scanned: scan.total_scanned,
        top_bullish: bullish,
        top_bearish: bearish,
        raw_bullish_count: scan.bullish_picks.length,
        raw_bearish_count: scan.bearish_picks.length,
        disclaimer: "This is AI-generated analysis for educational purposes only. Not investment advice. Always do your own research.",
        model_source: response.provider === "groq" ? "groq" : "gemini",
        validation_note: "AI picks were restricted to validated NSE equity/ETF candidates and checked for minimum 1.5:1 risk/reward.",
        diagnostics: scan.diagnostics,
      };
    } catch (error) {
      console.warn("Next-day AI output unavailable or failed validation; using deterministic validated candidates:", (error as Error).message);
      // Fallback without AI
      const mapSignal = (s: StockSignal): AINextDayPick => ({
        symbol: s.symbol,
        direction: s.direction,
        conviction: s.confidence >= 70 ? "high" : s.confidence >= 45 ? "medium" : "low",
        expected_move_pct: {
          low: Math.round(Math.abs(s.totalScore) * 0.02 * 10) / 10 * (s.direction === "bearish" ? -1 : 1),
          mid: Math.round(Math.abs(s.totalScore) * 0.04 * 10) / 10 * (s.direction === "bearish" ? -1 : 1),
          high: Math.round(Math.abs(s.totalScore) * 0.06 * 10) / 10 * (s.direction === "bearish" ? -1 : 1),
        },
        entry_strategy: s.direction === "bullish" ? "Buy on open if gap-up is < 1%, else wait for first 15-min pullback" : "Short on open if gap-down, else wait for bounce to sell",
        stop_loss_pct: 2,
        target_pct: 3,
        risk_reward: 1.5,
        reasoning: s.reasons.join(". "),
        key_factors: s.reasons.slice(0, 3),
      });

      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        market_outlook: `${scan.market_breadth.advances > scan.market_breadth.declines ? "Positive" : "Negative"} breadth (${scan.market_breadth.advances}A/${scan.market_breadth.declines}D). ${scan.bullish_picks.length} bullish and ${scan.bearish_picks.length} bearish signals detected.`,
        market_breadth: scan.market_breadth,
        fii_dii_summary: fiiDii ? `FII net ₹${fiiDii.fii_net.toFixed(0)} Cr, DII net ₹${fiiDii.dii_net.toFixed(0)} Cr` : "Not available",
        total_scanned: scan.total_scanned,
        top_bullish: scan.bullish_picks.slice(0, 5).map(mapSignal),
        top_bearish: scan.bearish_picks.slice(0, 5).map(mapSignal),
        raw_bullish_count: scan.bullish_picks.length,
        raw_bearish_count: scan.bearish_picks.length,
        disclaimer: "This is algorithm-generated analysis (AI unavailable). Not investment advice.",
        model_source: "deterministic",
        validation_note: "AI provider unavailable; showing only deterministic candidates that passed the scanner threshold.",
        diagnostics: scan.diagnostics,
      };
    }
  });
}
