export function formatINR(n: number, decimals = 0): string {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: decimals });
}

export function signPrefix(n: number): string {
  return n >= 0 ? "+" : "";
}

/**
 * Parses timestamps consistently in UTC ms, handling SQLite's timezone-less
 * CURRENT_TIMESTAMP ("YYYY-MM-DD HH:MM:SS"), ISO strings with/without "Z",
 * RFC2822 strings, and Unix epoch milliseconds.
 */
export function parseTimestampMs(input: string | number | null | undefined): number {
  if (input == null) return NaN;
  if (typeof input === "number") return input;
  const s = String(input).trim();
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s)) {
    return Date.parse(s.replace(" ", "T") + "Z");
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s)) {
    return Date.parse(s + "Z");
  }
  return Date.parse(s);
}

export function timeAgo(input: string | number | null | undefined, nowMs = Date.now()): string {
  const ms = parseTimestampMs(input);
  if (!Number.isFinite(ms)) return "";
  const mins = Math.max(0, Math.floor((nowMs - ms) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const CALL_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  Buy: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
  Hold: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
  Sell: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" },
};
