import { describe, it, expect, vi, afterEach } from "vitest";
import {
  scoreHeadlineDeterministic,
  aggregateSentiment,
  scoreSentiment,
} from "../lib/sentiment";
import * as llm from "../lib/chatbot/llm";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("scoreHeadlineDeterministic", () => {
  it("scores positive financial news above 50", () => {
    const res = scoreHeadlineDeterministic("TCS wins order and surges 4% on strong profit growth");
    expect(res.sentiment).toBe("positive");
    expect(res.score).toBeGreaterThan(60);
  });

  it("scores negative financial news as negative", () => {
    const res = scoreHeadlineDeterministic("Company stock plunges after SEBI notice and fraud probe");
    expect(res.sentiment).toBe("negative");
    expect(res.score).toBeGreaterThan(60);
  });

  it("scores neutral news as neutral with 50", () => {
    const res = scoreHeadlineDeterministic("Board meeting scheduled for next Tuesday");
    expect(res.sentiment).toBe("neutral");
    expect(res.score).toBe(50);
  });
});

describe("aggregateSentiment", () => {
  it("computes aggregate label and avgScore", () => {
    const agg = aggregateSentiment([
      { title: "A", sentiment: "positive", score: 80 },
      { title: "B", sentiment: "positive", score: 70 },
      { title: "C", sentiment: "negative", score: 70 },
    ]);
    expect(agg.aggregate.label).toBe("positive");
    expect(agg.aggregate.positive).toBe(2);
    expect(agg.aggregate.negative).toBe(1);
    expect(agg.aggregate.avgScore).toBe(Math.round((80 + 70 + 30) / 3));
  });
});

describe("scoreSentiment", () => {
  it("routes through generateResponse and falls back deterministically if LLM fails", async () => {
    vi.spyOn(llm, "generateResponse").mockRejectedValue(new Error("Both LLMs unavailable"));
    const res = await scoreSentiment([
      { title: "Infosys surges on record order win" },
      { title: "Stock drops after weak Q2 miss" },
    ]);
    expect(res.headlines).toHaveLength(2);
    expect(res.headlines[0]!.sentiment).toBe("positive");
    expect(res.headlines[1]!.sentiment).toBe("negative");
  });

  it("parses LLM JSON array wrapped in markdown fences", async () => {
    vi.spyOn(llm, "generateResponse").mockResolvedValue({
      content: '```json\n[{"title":"H1","sentiment":"positive","score":88}]\n```',
      finish_reason: "stop",
      provider: "groq",
    });
    const res = await scoreSentiment([{ title: "Unique headline for fence test" }]);
    expect(res.headlines[0]!.sentiment).toBe("positive");
    expect(res.headlines[0]!.score).toBe(88);
  });
});
