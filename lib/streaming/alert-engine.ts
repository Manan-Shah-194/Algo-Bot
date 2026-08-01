import { getStreamingServer } from "./server-instance";
import { evaluateAlertRules } from "@/lib/alert-rules";
import type { StreamAlert } from "./socket-server";

const cooldowns = new Map<string, number>();
const DEFAULT_COOLDOWN_MS = 60_000;

function getPriority(changePct: number): StreamAlert["priority"] {
  const abs = Math.abs(changePct);
  if (abs >= 5) return "critical";
  if (abs >= 3) return "high";
  if (abs >= 1) return "medium";
  return "low";
}

function shouldFire(key: string, cooldownMs = DEFAULT_COOLDOWN_MS): boolean {
  const last = cooldowns.get(key) || 0;
  if (Date.now() - last < cooldownMs) return false;
  cooldowns.set(key, Date.now());
  return true;
}

export async function evaluatePriceUpdate(
  ticker: string,
  price: number,
  changePct: number
) {
  const server = getStreamingServer();

  await evaluateAlertRules({
    ticker,
    ltp: price,
    change_pct: changePct,
  });

  if (!server) return;

  const abs = Math.abs(changePct);
  if (abs < 1) return;

  const key = `price:${ticker}`;
  if (!shouldFire(key)) return;

  const direction = changePct > 0 ? "up" : "down";
  server.broadcastAlert({
    type: "alert",
    ticker,
    alertType: "price_movement",
    priority: getPriority(changePct),
    title: `${ticker} ${direction} ${abs.toFixed(1)}%`,
    message: `${ticker} is ${direction} ${abs.toFixed(2)}% at ₹${price.toFixed(2)}`,
    timestamp: Date.now(),
  });
}

export function evaluateRecommendationChange(
  ticker: string,
  oldCall: string,
  newCall: string,
  confidence: number
) {
  const server = getStreamingServer();
  if (!server || oldCall === newCall) return;

  const key = `rec:${ticker}`;
  if (!shouldFire(key)) return;

  const priority: StreamAlert["priority"] =
    (newCall === "Sell" && oldCall === "Buy") || (newCall === "Buy" && oldCall === "Sell")
      ? "critical"
      : "high";

  server.broadcastAlert({
    type: "alert",
    ticker,
    alertType: "recommendation_change",
    priority,
    title: `${ticker}: ${oldCall} → ${newCall}`,
    message: `${ticker} recommendation changed from ${oldCall} to ${newCall} (confidence: ${confidence}%)`,
    timestamp: Date.now(),
  });
}
