import { describe, it, expect } from "vitest";
import { classifyTrend } from "../lib/exit-review";
import type { RecHistoryEntry } from "../lib/rec-history";

function makeEntry(overrides: Partial<RecHistoryEntry> = {}): RecHistoryEntry {
  return {
    id: 1,
    ticker: "TEST",
    horizon: "medium",
    call: "Buy",
    combined_score: 65,
    technical_score: 60,
    fundamental_score: 55,
    valuation_score: 50,
    sentiment_score: 55,
    risk_score: 50,
    confidence: 60,
    data_quality: 80,
    created_at: "2025-01-01T00:00:00Z",
    ...overrides,
  } as RecHistoryEntry;
}

describe("classifyTrend", () => {
  it("returns INSUFFICIENT_HISTORY for < 3 entries", () => {
    expect(classifyTrend([makeEntry(), makeEntry()])).toBe("INSUFFICIENT_HISTORY");
    expect(classifyTrend([])).toBe("INSUFFICIENT_HISTORY");
  });

  it("returns STABLE for flat scores (recent only)", () => {
    const entries = [
      makeEntry({ combined_score: 65 }),
      makeEntry({ combined_score: 64 }),
      makeEntry({ combined_score: 63 }),
    ];
    expect(classifyTrend(entries)).toBe("STABLE");
  });

  it("returns IMPROVING when recent > older by 8+", () => {
    const entries = [
      makeEntry({ combined_score: 75 }),
      makeEntry({ combined_score: 73 }),
      makeEntry({ combined_score: 72 }),
      makeEntry({ combined_score: 70 }),
      makeEntry({ combined_score: 68 }),
      makeEntry({ combined_score: 60 }),
      makeEntry({ combined_score: 58 }),
      makeEntry({ combined_score: 55 }),
      makeEntry({ combined_score: 53 }),
      makeEntry({ combined_score: 50 }),
    ];
    expect(classifyTrend(entries)).toBe("IMPROVING");
  });

  it("returns DETERIORATING when recent < older by 5–15", () => {
    const entries = [
      makeEntry({ combined_score: 50 }),
      makeEntry({ combined_score: 52 }),
      makeEntry({ combined_score: 53 }),
      makeEntry({ combined_score: 54 }),
      makeEntry({ combined_score: 55 }),
      makeEntry({ combined_score: 60 }),
      makeEntry({ combined_score: 62 }),
      makeEntry({ combined_score: 63 }),
      makeEntry({ combined_score: 64 }),
      makeEntry({ combined_score: 65 }),
    ];
    expect(classifyTrend(entries)).toBe("DETERIORATING");
  });

  it("returns SHARPLY_DETERIORATING for big drops", () => {
    const entries = [
      makeEntry({ combined_score: 30 }),
      makeEntry({ combined_score: 35 }),
      makeEntry({ combined_score: 38 }),
      makeEntry({ combined_score: 40 }),
      makeEntry({ combined_score: 42 }),
      makeEntry({ combined_score: 60 }),
      makeEntry({ combined_score: 62 }),
      makeEntry({ combined_score: 65 }),
      makeEntry({ combined_score: 67 }),
      makeEntry({ combined_score: 70 }),
    ];
    expect(classifyTrend(entries)).toBe("SHARPLY_DETERIORATING");
  });

  it("IMPROVING with only 3–4 recent entries (no older)", () => {
    const entries = [
      makeEntry({ combined_score: 70 }),
      makeEntry({ combined_score: 65 }),
      makeEntry({ combined_score: 60 }),
    ];
    expect(classifyTrend(entries)).toBe("IMPROVING");
  });

  it("SHARPLY_DETERIORATING with only 3 entries and big drop", () => {
    const entries = [
      makeEntry({ combined_score: 30 }),
      makeEntry({ combined_score: 40 }),
      makeEntry({ combined_score: 50 }),
    ];
    expect(classifyTrend(entries)).toBe("SHARPLY_DETERIORATING");
  });
});
