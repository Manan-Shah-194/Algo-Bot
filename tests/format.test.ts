import { describe, it, expect } from "vitest";
import { formatINR, signPrefix, CALL_COLORS } from "../lib/format";

describe("formatINR", () => {
  it("formats with rupee symbol and Indian locale", () => {
    const result = formatINR(100000);
    expect(result).toContain("₹");
    expect(result).toContain("1");
  });

  it("respects decimals parameter", () => {
    const result = formatINR(1234.567, 2);
    expect(result).toContain("₹");
  });

  it("handles zero", () => {
    expect(formatINR(0)).toBe("₹0");
  });
});

describe("signPrefix", () => {
  it("returns + for positive", () => {
    expect(signPrefix(5)).toBe("+");
  });
  it("returns empty for negative", () => {
    expect(signPrefix(-5)).toBe("");
  });
  it("returns + for zero", () => {
    expect(signPrefix(0)).toBe("+");
  });
});

describe("CALL_COLORS", () => {
  it("has Buy, Hold, Sell", () => {
    expect(CALL_COLORS.Buy).toBeDefined();
    expect(CALL_COLORS.Hold).toBeDefined();
    expect(CALL_COLORS.Sell).toBeDefined();
  });
  it("each has bg, text, border", () => {
    for (const key of ["Buy", "Hold", "Sell"]) {
      const c = CALL_COLORS[key]!;
      expect(c.bg).toBeTruthy();
      expect(c.text).toBeTruthy();
      expect(c.border).toBeTruthy();
    }
  });
});
