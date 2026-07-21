import { cached } from "../cache";

const AV_BASE = "https://www.alphavantage.co/query";
const REQUEST_TIMEOUT = 15_000;

// Alpha Vantage free tier: 25 requests/day. Standard: 75/min.
// We enforce a sliding-window rate limit to stay within bounds.
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 5; // conservative default for free tier

const requestLog: number[] = [];

function getApiKey(): string {
  const key = process.env.ALPHA_VANTAGE_API_KEY;
  if (!key) throw new Error("ALPHA_VANTAGE_API_KEY not configured");
  return key;
}

function enforceRateLimit(): void {
  const now = Date.now();
  while (requestLog.length > 0 && now - requestLog[0]! > RATE_WINDOW_MS) {
    requestLog.shift();
  }
  if (requestLog.length >= MAX_REQUESTS_PER_WINDOW) {
    throw new Error(
      `Alpha Vantage rate limit: ${MAX_REQUESTS_PER_WINDOW} requests per ${RATE_WINDOW_MS / 1000}s exceeded`
    );
  }
}

export interface AlphaVantageError {
  type: "rate_limit" | "invalid_key" | "invalid_symbol" | "network" | "timeout" | "unknown";
  message: string;
}

function classifyError(status: number, body: string): AlphaVantageError {
  if (body.includes("Invalid API call")) {
    return { type: "invalid_symbol", message: body };
  }
  if (body.includes("5 calls per minute") || body.includes("API call frequency")) {
    return { type: "rate_limit", message: "Alpha Vantage rate limit exceeded" };
  }
  if (body.includes("Invalid API key") || body.includes("premium endpoint")) {
    return { type: "invalid_key", message: "Invalid or insufficient Alpha Vantage API key" };
  }
  if (status >= 500) {
    return { type: "network", message: `Alpha Vantage server error (${status})` };
  }
  return { type: "unknown", message: `Alpha Vantage error ${status}: ${body.slice(0, 200)}` };
}

export async function avFetch<T>(
  fn: string,
  params: Record<string, string>,
  cacheKey: string,
  ttlMs: number
): Promise<T> {
  return cached(cacheKey, ttlMs, async () => {
    enforceRateLimit();

    const url = new URL(AV_BASE);
    url.searchParams.set("function", fn);
    url.searchParams.set("apikey", getApiKey());
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    let res: Response;
    try {
      res = await fetch(url.toString(), {
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (e: any) {
      clearTimeout(timer);
      if (e?.name === "AbortError") {
        throw Object.assign(new Error("Alpha Vantage request timed out"), {
          avError: { type: "timeout", message: "Request timed out" } as AlphaVantageError,
        });
      }
      throw Object.assign(new Error(`Alpha Vantage network error: ${e?.message}`), {
        avError: { type: "network", message: String(e?.message) } as AlphaVantageError,
      });
    } finally {
      clearTimeout(timer);
    }

    requestLog.push(Date.now());

    const text = await res.text();

    if (!res.ok) {
      const err = classifyError(res.status, text);
      throw Object.assign(new Error(err.message), { avError: err });
    }

    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`Alpha Vantage returned non-JSON: ${text.slice(0, 200)}`);
    }

    if (json["Error Message"]) {
      const err = classifyError(200, json["Error Message"]);
      throw Object.assign(new Error(err.message), { avError: err });
    }
    if (json["Note"]) {
      const err: AlphaVantageError = { type: "rate_limit", message: json["Note"] };
      throw Object.assign(new Error(err.message), { avError: err });
    }
    if (json["Information"] && json["Information"].includes("API call frequency")) {
      const err: AlphaVantageError = { type: "rate_limit", message: json["Information"] };
      throw Object.assign(new Error(err.message), { avError: err });
    }

    return json as T;
  });
}

export function isAlphaVantageConfigured(): boolean {
  return !!process.env.ALPHA_VANTAGE_API_KEY;
}
