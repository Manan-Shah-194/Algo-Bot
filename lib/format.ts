export function formatINR(n: number, decimals = 0): string {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: decimals });
}

export function signPrefix(n: number): string {
  return n >= 0 ? "+" : "";
}

export const CALL_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  Buy: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
  Hold: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
  Sell: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" },
};
