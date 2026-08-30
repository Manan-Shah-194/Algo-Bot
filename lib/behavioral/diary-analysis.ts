import { all, run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { getTradeHistory } from "./behavior-tracker";
import type { TradeRecord } from "./behavior-tracker";

// ── Types ───────────────────────────────────────────────────────────────────

export interface DiaryAnalysisResult {
  entryId: number;
  sentiment: "bullish" | "neutral" | "bearish";
  emotions: string[];
  convictionLevel: number;
  extractedThesis: string;
}

export interface LessonLearned {
  id: number;
  lessonText: string;
  relatedTicker: string | null;
  relatedAction: string | null;
  costAmount: number;
  costPct: number;
  improvementNeeded: string;
  lessonDate: string;
}

export interface MonthlyLessonReport {
  month: string;
  totalLessons: number;
  lessons: LessonLearned[];
  costBreakdown: { category: string; cost: number; trades: number }[];
  successStories: string[];
  suggestions: string[];
  summary: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function callGemini(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not set");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini API ${res.status}: ${err.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
}

// ── 1. Analyze Diary Entry ──────────────────────────────────────────────────

const DIARY_PROMPT = `You are a behavioral finance analyst. Analyze this investment journal entry.

Entry:
"""
{TEXT}
"""

Return JSON:
{
  "sentiment": "bullish" | "neutral" | "bearish",
  "emotions": ["confident", "fearful", "greedy", "cautious", "excited", "regretful", "anxious", "hopeful"],
  "conviction_level": 1-10,
  "extracted_thesis": "one-line summary of investment thesis/decision"
}

Only include emotions actually present. Be precise.`;

export async function analyzeDiaryEntry(
  entryId: number,
  entryText: string
): Promise<DiaryAnalysisResult> {
  await ensureTables();

  let sentiment: "bullish" | "neutral" | "bearish" = "neutral";
  let emotions: string[] = [];
  let convictionLevel = 5;
  let extractedThesis = "";

  try {
    const prompt = DIARY_PROMPT.replace("{TEXT}", entryText.slice(0, 2000));
    const raw = await callGemini(prompt);
    const parsed = JSON.parse(raw);

    sentiment = ["bullish", "neutral", "bearish"].includes(parsed.sentiment)
      ? parsed.sentiment
      : "neutral";
    emotions = Array.isArray(parsed.emotions) ? parsed.emotions.slice(0, 8) : [];
    convictionLevel = Math.max(1, Math.min(10, parseInt(parsed.conviction_level) || 5));
    extractedThesis = (parsed.extracted_thesis || "").slice(0, 500);
  } catch {
    // Fallback: keyword-based analysis
    const lower = entryText.toLowerCase();
    if (lower.includes("buy") || lower.includes("bullish") || lower.includes("confident")) {
      sentiment = "bullish";
    } else if (lower.includes("sell") || lower.includes("bearish") || lower.includes("fear")) {
      sentiment = "bearish";
    }

    const emotionKeywords: Record<string, string> = {
      confident: "confident", fear: "fearful", greed: "greedy",
      cautious: "cautious", excited: "excited", regret: "regretful",
      anxious: "anxious", hope: "hopeful",
    };
    for (const [keyword, emotion] of Object.entries(emotionKeywords)) {
      if (lower.includes(keyword)) emotions.push(emotion);
    }
  }

  // Persist
  await run(
    `INSERT INTO diary_analysis (entry_id, sentiment, emotions, conviction_level, extracted_thesis)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(entry_id) DO UPDATE SET
       sentiment = excluded.sentiment, emotions = excluded.emotions,
       conviction_level = excluded.conviction_level, extracted_thesis = excluded.extracted_thesis,
       analysis_date = CURRENT_TIMESTAMP`,
    [entryId, sentiment, JSON.stringify(emotions), convictionLevel, extractedThesis]
  );

  return { entryId, sentiment, emotions, convictionLevel, extractedThesis };
}

// ── 2. Extract Lessons ──────────────────────────────────────────────────────

export async function extractLessons(
  entryId: number,
  entryText: string,
  entryDate: string,
  linkedTickers: string[]
): Promise<LessonLearned[]> {
  await ensureTables();

  const lessons: LessonLearned[] = [];
  const trades = await getTradeHistory(undefined, 500);

  for (const ticker of linkedTickers) {
    // Find trades on this ticker after the journal entry date
    const relevantTrades = trades.filter(
      (t) => t.ticker === ticker.toUpperCase() &&
        t.entry_date >= entryDate &&
        t.entry_date <= addDays(entryDate, 60)
    );

    for (const trade of relevantTrades) {
      let lessonText = "";
      let improvement = "";

      if (trade.outcome === "loss") {
        // Check diary sentiment — if bullish but lost money → overconfidence
        const analysis = await one<{ sentiment: string; conviction_level: number }>(
          "SELECT sentiment, conviction_level FROM diary_analysis WHERE entry_id = ?",
          [entryId]
        );

        if (analysis?.sentiment === "bullish" && analysis.conviction_level >= 7) {
          lessonText = `Overconfidence on ${ticker}: journal showed high conviction (${analysis.conviction_level}/10) but trade lost ${trade.return_pct}%.`;
          improvement = "Reduce conviction bias. High confidence doesn't guarantee outcomes.";
        } else {
          lessonText = `${ticker} trade lost ${trade.return_pct}% (held ${trade.holding_days} days). Reason: ${trade.reason || "unspecified"}.`;
          improvement = "Review entry criteria for this type of trade.";
        }
      } else if (trade.outcome === "win") {
        lessonText = `Good call on ${ticker}: +${trade.return_pct}% in ${trade.holding_days} days.`;
        improvement = "Identify what worked and repeat this pattern.";
      }

      if (lessonText) {
        const rs = await run(
          `INSERT INTO lessons_learned
           (lesson_text, related_ticker, related_action, cost_amount, cost_pct, improvement_needed, source_entry_id, source_trade_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            lessonText,
            ticker,
            trade.outcome === "win" ? "success" : "mistake",
            trade.pnl,
            trade.return_pct,
            improvement,
            entryId,
            trade.id,
          ]
        );

        lessons.push({
          id: Number(rs.lastInsertRowid ?? 0),
          lessonText,
          relatedTicker: ticker,
          relatedAction: trade.outcome === "win" ? "success" : "mistake",
          costAmount: trade.pnl,
          costPct: trade.return_pct,
          improvementNeeded: improvement,
          lessonDate: new Date().toISOString().slice(0, 10),
        });
      }
    }
  }

  return lessons;
}

function addDays(date: string, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ── 3. Monthly Lesson Report ────────────────────────────────────────────────

export async function generateMonthlyLessonReport(): Promise<MonthlyLessonReport> {
  await ensureTables();

  const now = new Date();
  const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthStart = `${monthStr}-01`;
  const monthEnd = `${monthStr}-31`;

  const lessons = await all<{
    id: number;
    lesson_text: string;
    related_ticker: string | null;
    related_action: string | null;
    cost_amount: number;
    cost_pct: number;
    improvement_needed: string;
    lesson_date: string;
  }>(
    "SELECT * FROM lessons_learned WHERE lesson_date >= ? AND lesson_date <= ? ORDER BY lesson_date DESC",
    [monthStart, monthEnd]
  );

  const mapped: LessonLearned[] = lessons.map((l) => ({
    id: l.id,
    lessonText: l.lesson_text,
    relatedTicker: l.related_ticker,
    relatedAction: l.related_action,
    costAmount: l.cost_amount,
    costPct: l.cost_pct,
    improvementNeeded: l.improvement_needed,
    lessonDate: l.lesson_date,
  }));

  // Cost breakdown by category
  const mistakes = mapped.filter((l) => l.relatedAction === "mistake");
  const successes = mapped.filter((l) => l.relatedAction === "success");

  // Group mistakes by pattern
  const costMap = new Map<string, { cost: number; count: number }>();
  for (const m of mistakes) {
    const lower = m.lessonText.toLowerCase();
    let category = "Other mistakes";
    if (lower.includes("overconfidence") || lower.includes("conviction")) category = "Overconfidence";
    else if (lower.includes("panic") || lower.includes("fear")) category = "Panic selling";
    else if (lower.includes("fomo") || lower.includes("momentum")) category = "FOMO buying";
    else if (lower.includes("held too long") || lower.includes("loss aversion")) category = "Loss aversion";

    const entry = costMap.get(category) || { cost: 0, count: 0 };
    entry.cost += Math.abs(m.costAmount);
    entry.count++;
    costMap.set(category, entry);
  }

  const costBreakdown = [...costMap.entries()]
    .map(([category, { cost, count }]) => ({
      category,
      cost: round2(cost),
      trades: count,
    }))
    .sort((a, b) => b.cost - a.cost);

  const successStories = successes.slice(0, 3).map((s) => s.lessonText);

  // Generate suggestions
  const suggestions: string[] = [];
  if (costBreakdown.length > 0) {
    const top = costBreakdown[0];
    suggestions.push(`${top.category} cost you ₹${top.cost} across ${top.trades} trade(s). Focus on avoiding this pattern.`);
  }
  if (mistakes.length > successes.length * 2) {
    suggestions.push("Mistake-to-success ratio is high. Consider paper-trading new ideas before committing capital.");
  }
  if (mapped.length === 0) {
    suggestions.push("No lessons this month. Link your journal entries to tickers for automatic lesson extraction.");
  }

  const totalCost = mistakes.reduce((s, m) => s + m.costAmount, 0);
  const totalGain = successes.reduce((s, m) => s + m.costAmount, 0);

  return {
    month: monthStr,
    totalLessons: mapped.length,
    lessons: mapped,
    costBreakdown,
    successStories,
    suggestions: suggestions.slice(0, 3),
    summary: mapped.length > 0
      ? `${mapped.length} lessons this month. Mistakes cost ₹${round2(Math.abs(totalCost))}. Successes earned ₹${round2(totalGain)}.`
      : "No lessons extracted this month. Start journaling trades to learn from them.",
  };
}

// ── 4. Recall Relevant Lessons ──────────────────────────────────────────────

export async function recallRelevantLessons(
  ticker: string,
  action: "buy" | "sell"
): Promise<LessonLearned[]> {
  await ensureTables();

  const rows = await all<{
    id: number;
    lesson_text: string;
    related_ticker: string | null;
    related_action: string | null;
    cost_amount: number;
    cost_pct: number;
    improvement_needed: string;
    lesson_date: string;
  }>(
    `SELECT * FROM lessons_learned
     WHERE (related_ticker = ? OR related_ticker IS NULL)
     ORDER BY lesson_date DESC LIMIT 10`,
    [ticker.toUpperCase()]
  );

  return rows.map((r) => ({
    id: r.id,
    lessonText: r.lesson_text,
    relatedTicker: r.related_ticker,
    relatedAction: r.related_action,
    costAmount: r.cost_amount,
    costPct: r.cost_pct,
    improvementNeeded: r.improvement_needed,
    lessonDate: r.lesson_date,
  }));
}
