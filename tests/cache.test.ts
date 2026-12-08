import { describe, it, expect, beforeEach } from "vitest";
import { getCached, setCache, cached } from "../lib/cache";

beforeEach(() => {
  setCache("__reset__", null, 0);
});

describe("getCached / setCache", () => {
  it("returns null for missing key", () => {
    expect(getCached("nonexistent")).toBeNull();
  });

  it("stores and retrieves data", () => {
    setCache("key1", { value: 42 }, 60_000);
    expect(getCached<{ value: number }>("key1")).toEqual({ value: 42 });
  });

  it("returns null for expired entry", async () => {
    setCache("expire-test", "data", 1);
    await new Promise((r) => setTimeout(r, 10));
    expect(getCached("expire-test")).toBeNull();
  });
});

describe("cached", () => {
  it("calls factory on miss", async () => {
    let calls = 0;
    const result = await cached("factory-test", 60_000, async () => {
      calls++;
      return "computed";
    });
    expect(result).toBe("computed");
    expect(calls).toBe(1);
  });

  it("returns cached value on hit", async () => {
    let calls = 0;
    const factory = async () => { calls++; return "value"; };
    await cached("hit-test", 60_000, factory);
    const result = await cached("hit-test", 60_000, factory);
    expect(result).toBe("value");
    expect(calls).toBe(1);
  });

  it("coalesces concurrent in-flight calls for the same key", async () => {
    let calls = 0;
    const factory = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 25));
      return "coalesced";
    };
    const [a, b] = await Promise.all([
      cached("inflight-test", 60_000, factory),
      cached("inflight-test", 60_000, factory),
    ]);
    expect(a).toBe("coalesced");
    expect(b).toBe("coalesced");
    expect(calls).toBe(1);
  });
});
