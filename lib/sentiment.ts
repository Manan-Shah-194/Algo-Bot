import { cached } from "./cache";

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

export async function scoreSentiment(
  headlines: { title: string }[]
): Promise<SentimentResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  if (!headlines.length) {
    return { headlines: [], aggregate: { label: "neutral", avgScore: 50, positive: 0, negative: 0, neutral: 0 } };
  }

  const batch = headlines.slice(0, 50);
  const cacheKey = `sentiment:${batch.map((h) => h.title).join("|")}`;

  return cached(cacheKey, SENTIMENT_TTL, async () => {
    const numbered = batch.map((h, i) => `${i + 1}. ${h.title}`).join("\n");

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT + numbered }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 16384,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini API ${res.status}: ${err.slice(0, 200)}`);
    }

    const json = await res.json();
    const parts: any[] = json.candidates?.[0]?.content?.parts || [];
    const raw: string = parts.map((p: any) => p.text || "").join("").trim() || "[]";

    let parsed: HeadlineSentiment[];
    try {
      parsed = JSON.parse(raw);
    } catch {
      try {
        const cleaned = raw
          .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
          .replace(/\s*```[\s\S]*$/, "")
          .trim() || raw.trim();
        parsed = JSON.parse(cleaned);
      } catch {
        try {
          const match = raw.match(/\[[\s\S]*\]/);
          parsed = match ? JSON.parse(match[0]) : [];
        } catch {
          parsed = [];
        }
      }
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      parsed = batch.map((h) => ({ title: h.title, sentiment: "neutral" as const, score: 50 }));
    }

    const scored: HeadlineSentiment[] = batch.map((h, i) => ({
      title: h.title,
      sentiment: parsed[i]?.sentiment || "neutral",
      score: typeof parsed[i]?.score === "number" ? parsed[i].score : 50,
    }));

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
  });
}
