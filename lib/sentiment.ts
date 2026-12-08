import { cached } from "./cache";
import { generateResponse } from "./chatbot/llm";

const SENTIMENT_TTL = 15 * 60 * 1000;

export interface HeadlineSentiment {
  title: string;
  sentiment: "positive" | "negative" | "neutral";
  score: number;
}

export interface SentimentResult {
  headlines: HeadlineSentiment[];
  aggregate: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    positive: number;
    negative: number;
    neutral: number;
  };
}

const PROMPT = `You are a financial news sentiment classifier for Indian stock markets.

For each headline, respond with:
- sentiment: "positive", "negative", or "neutral"
- score: 0-100 confidence (100 = very confident in the sentiment label)

Return ONLY a valid JSON array, no markdown, no preamble, no explanation.
Each element: {"title": "...", "sentiment": "...", "score": N}
Match the exact input order and titles.

Headlines:
`;

const POSITIVE_KEYWORDS = [
  "surge", "surges", "rally", "rallies", "jump", "jumps", "gain", "gains",
  "profit", "beat", "beats", "upgrade", "upgraded", "buy", "order win",
  "wins order", "contract", "dividend", "record high", "all-time high",
  "growth", "expansion", "approval", "approved", "outperform", "bullish",
  "partnership", "acquisition", "strong q", "raises guidance", "breakout",
];

const NEGATIVE_KEYWORDS = [
  "fall", "falls", "drop", "drops", "plunge", "plunges", "loss", "losses",
  "miss", "misses", "downgrade", "downgraded", "sell", "penalty", "fined",
  "probe", "fraud", "default", "cut", "cuts", "decline", "declines", "slump",
  "bearish", "recall", "warning", "lawsuit", "crash", "weak q", "resigns",
  "investigation", "sebi notice", "ban",
];

/** Deterministic keyword scorer used only if both primary and fallback LLMs fail. */
export function scoreHeadlineDeterministic(title: string): HeadlineSentiment {
  const lower = title.toLowerCase();
  let posHits = 0;
  let negHits = 0;
  for (const kw of POSITIVE_KEYWORDS) {
    if (lower.includes(kw)) posHits++;
  }
  for (const kw of NEGATIVE_KEYWORDS) {
    if (lower.includes(kw)) negHits++;
  }

  if (posHits > negHits) {
    return { title, sentiment: "positive", score: Math.min(85, 60 + (posHits - negHits) * 10) };
  }
  if (negHits > posHits) {
    return { title, sentiment: "negative", score: Math.min(85, 60 + (negHits - posHits) * 10) };
  }
  return { title, sentiment: "neutral", score: 50 };
}

function parseSentimentArray(raw: string): Partial<HeadlineSentiment>[] {
  const tryParse = (text: string): Partial<HeadlineSentiment>[] | null => {
    try {
      const val = JSON.parse(text);
      if (Array.isArray(val)) return val;
      if (val && Array.isArray(val.headlines)) return val.headlines;
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(raw);
  if (direct) return direct;

  const cleaned = raw
    .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
    .replace(/\s*```[\s\S]*$/, "")
    .trim();
  const fromFence = tryParse(cleaned);
  if (fromFence) return fromFence;

  const match = raw.match(/\[[\s\S]*\]/);
  if (match) {
    const fromArray = tryParse(match[0]);
    if (fromArray) return fromArray;
  }
  return [];
}

export function aggregateSentiment(scored: HeadlineSentiment[]): SentimentResult {
  if (!scored.length) {
    return { headlines: [], aggregate: { label: "neutral", avgScore: 50, positive: 0, negative: 0, neutral: 0 } };
  }
  const counts = { positive: 0, negative: 0, neutral: 0 };
  let totalScore = 0;
  for (const s of scored) {
    counts[s.sentiment]++;
    totalScore += s.sentiment === "positive" ? s.score : s.sentiment === "negative" ? 100 - s.score : 50;
  }
  const avgScore = Math.round(totalScore / scored.length);
  const label: SentimentResult["aggregate"]["label"] =
    counts.positive > counts.negative && counts.positive > counts.neutral ? "positive"
    : counts.negative > counts.positive && counts.negative > counts.neutral ? "negative"
    : "neutral";

  return {
    headlines: scored,
    aggregate: { label, avgScore, ...counts },
  };
}

export async function scoreSentiment(
  headlines: { title: string }[]
): Promise<SentimentResult> {
  if (!headlines.length) {
    return { headlines: [], aggregate: { label: "neutral", avgScore: 50, positive: 0, negative: 0, neutral: 0 } };
  }

  const batch = headlines.slice(0, 50);
  const cacheKey = `sentiment:v2:${batch.map((h) => h.title).join("|")}`;

  return cached(cacheKey, SENTIMENT_TTL, async () => {
    const numbered = batch.map((h, i) => `${i + 1}. ${h.title}`).join("\n");

    try {
      const res = await generateResponse(
        [{ role: "user", content: PROMPT + numbered }],
        { temperature: 0.1, max_tokens: 4096, response_mime_type: "application/json" }
      );

      const parsed = parseSentimentArray(res.content || "[]");
      if (parsed.length === 0) {
        return aggregateSentiment(batch.map((h) => scoreHeadlineDeterministic(h.title)));
      }

      const scored: HeadlineSentiment[] = batch.map((h, i) => {
        const item = parsed[i];
        const sentiment: HeadlineSentiment["sentiment"] =
          item?.sentiment === "positive" || item?.sentiment === "negative" || item?.sentiment === "neutral"
            ? item.sentiment
            : scoreHeadlineDeterministic(h.title).sentiment;
        const score =
          typeof item?.score === "number" && Number.isFinite(item.score)
            ? Math.max(0, Math.min(100, Math.round(item.score)))
            : 50;
        return { title: h.title, sentiment, score };
      });

      return aggregateSentiment(scored);
    } catch (err) {
      console.warn("[sentiment] LLM sentiment failed, using deterministic keyword fallback:", (err as Error).message);
      return aggregateSentiment(batch.map((h) => scoreHeadlineDeterministic(h.title)));
    }
  });
}
