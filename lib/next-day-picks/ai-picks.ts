import { generateResponse, type LLMMessage } from "../chatbot/llm";
import { scanNextDayPicks, type NextDayScanResult, type StockSignal } from "./scanner";
import { fetchFIIDIIActivity } from "./nse-data";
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
8. This is for BTST (Buy Today Sell Tomorrow) or next-day intraday plays.`;

export async function generateAINextDayPicks(): Promise<AINextDayReport> {
  return cached<AINextDayReport>("ai_next_day_picks", AI_PICK_TTL, async () => {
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

      const mapPick = (p: any, dir: "bullish" | "bearish"): AINextDayPick => ({
        symbol: p.symbol || "",
        direction: dir,
        conviction: p.conviction || "low",
        expected_move_pct: p.expected_move_pct || { low: 0, mid: 0, high: 0 },
        entry_strategy: p.entry_strategy || "",
        stop_loss_pct: p.stop_loss_pct || 2,
        target_pct: p.target_pct || 3,
        risk_reward: p.risk_reward || 1.5,
        reasoning: p.reasoning || "",
        key_factors: p.key_factors || [],
      });

      return {
        scan_time: scan.scan_time,
        market_date: scan.market_date,
        target_date: scan.target_date,
        data_from_date: scan.data_from_date,
        market_outlook: parsed.market_outlook || "Market outlook not available.",
        market_breadth: scan.market_breadth,
        fii_dii_summary: parsed.fii_dii_summary || "FII/DII data not available.",
        total_scanned: scan.total_scanned,
        top_bullish: (parsed.top_bullish || []).map((p: any) => mapPick(p, "bullish")),
        top_bearish: (parsed.top_bearish || []).map((p: any) => mapPick(p, "bearish")),
        raw_bullish_count: scan.bullish_picks.length,
        raw_bearish_count: scan.bearish_picks.length,
        disclaimer: "This is AI-generated analysis for educational purposes only. Not investment advice. Always do your own research.",
      };
    } catch {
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
      };
    }
  });
}
