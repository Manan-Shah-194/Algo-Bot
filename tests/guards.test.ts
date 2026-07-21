import { describe, it, expect } from "vitest";
import { validateResponse, buildFallbackResponse } from "../lib/chatbot/guards";

describe("validateResponse", () => {
  it("passes clean content", () => {
    const result = validateResponse("The platform's recommendation engine shows a Buy signal for RELIANCE with a score of 72/100.");
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it("catches independent recommendation", () => {
    const result = validateResponse("I recommend buying RELIANCE because it looks good.");
    expect(result.passed).toBe(false);
    expect(result.violations).toHaveLength(1);
  });

  it("catches 'you should buy'", () => {
    const result = validateResponse("You should buy TCS right now.");
    expect(result.passed).toBe(false);
  });

  it("catches 'I strongly advise you buy'", () => {
    const result = validateResponse("I strongly advise you buy INFY.");
    expect(result.passed).toBe(false);
  });

  it("catches fabricated scores above 100", () => {
    const result = validateResponse("The score is 150/100 which is very high.");
    expect(result.passed).toBe(false);
  });

  it("allows valid scores under 100", () => {
    const result = validateResponse("The technical score is 85/100.");
    expect(result.passed).toBe(true);
  });

  it("catches independent calculation claims", () => {
    const result = validateResponse("I have calculated the RSI and it shows oversold conditions.");
    expect(result.passed).toBe(false);
  });

  it("catches data invention", () => {
    const result = validateResponse("I believe the revenue will be 50,000 crores next quarter.");
    expect(result.passed).toBe(false);
  });

  it("catches engine override", () => {
    const result = validateResponse("However I disagree with the recommendation engine on this one.");
    expect(result.passed).toBe(false);
  });

  it("appends disclaimer on violation", () => {
    const result = validateResponse("I recommend buying RELIANCE.");
    expect(result.sanitized_content).toContain("platform's analysis engines");
  });

  it("handles multiple violations", () => {
    const result = validateResponse("I recommend buying RELIANCE. Based on my own analysis, the score is 150/100.");
    expect(result.passed).toBe(false);
    expect(result.violations.length).toBeGreaterThanOrEqual(2);
  });
});

describe("buildFallbackResponse", () => {
  it("returns appropriate response for known reasons", () => {
    expect(buildFallbackResponse("no_data")).toContain("data");
    expect(buildFallbackResponse("unknown_intent")).toContain("not sure");
    expect(buildFallbackResponse("tool_failure")).toContain("issue");
    expect(buildFallbackResponse("empty_response")).toContain("didn't return");
    expect(buildFallbackResponse("provider_failure")).toContain("unavailable");
  });

  it("falls back to unknown_intent for unrecognized reason", () => {
    const result = buildFallbackResponse("some_random_reason");
    expect(result).toContain("not sure");
  });
});
