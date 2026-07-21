import { all, run } from "./db";
import { ensureTables } from "./schema";
import { sendTelegram } from "./telegram";
import type { AlertRule } from "./types";

interface EvalContext {
  ticker: string;
  ltp: number;
  change_pct: number;
  rsi?: number;
  combined_score?: number;
  call?: string;
  prev_call?: string;
}

export async function evaluateAlertRules(ctx: EvalContext): Promise<void> {
  try {
    await ensureTables();
    const rules = await all<AlertRule>(
      "SELECT * FROM alert_rules WHERE ticker = ? AND enabled = 1",
      [ctx.ticker]
    );

    const now = Date.now();

    for (const rule of rules) {
      if (rule.last_triggered_at) {
        const lastTriggered = new Date(rule.last_triggered_at).getTime();
        if (now - lastTriggered < rule.cooldown_minutes * 60 * 1000) continue;
      }

      let triggered = false;
      let message = "";

      switch (rule.rule_type) {
        case "price_above":
          if (ctx.ltp >= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: Price ₹${ctx.ltp.toFixed(2)} crossed above ₹${rule.threshold}`;
          }
          break;
        case "price_below":
          if (ctx.ltp <= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: Price ₹${ctx.ltp.toFixed(2)} dropped below ₹${rule.threshold}`;
          }
          break;
        case "rsi_above":
          if (ctx.rsi != null && ctx.rsi >= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: RSI ${ctx.rsi.toFixed(1)} crossed above ${rule.threshold}`;
          }
          break;
        case "rsi_below":
          if (ctx.rsi != null && ctx.rsi <= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: RSI ${ctx.rsi.toFixed(1)} dropped below ${rule.threshold}`;
          }
          break;
        case "score_above":
          if (ctx.combined_score != null && ctx.combined_score >= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: Score ${ctx.combined_score} crossed above ${rule.threshold}`;
          }
          break;
        case "score_below":
          if (ctx.combined_score != null && ctx.combined_score <= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: Score ${ctx.combined_score} dropped below ${rule.threshold}`;
          }
          break;
        case "call_change":
          if (ctx.call && ctx.prev_call && ctx.call !== ctx.prev_call) {
            triggered = true;
            message = `${ctx.ticker}: Signal changed ${ctx.prev_call} → ${ctx.call}`;
          }
          break;
        case "daily_pct_above":
          if (ctx.change_pct >= rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: Up ${ctx.change_pct.toFixed(2)}% today (threshold: ${rule.threshold}%)`;
          }
          break;
        case "daily_pct_below":
          if (ctx.change_pct <= -rule.threshold) {
            triggered = true;
            message = `${ctx.ticker}: Down ${ctx.change_pct.toFixed(2)}% today (threshold: -${rule.threshold}%)`;
          }
          break;
      }

      if (triggered) {
        await run(
          "UPDATE alert_rules SET last_triggered_at = CURRENT_TIMESTAMP WHERE id = ?",
          [rule.id]
        );
        await run(
          "INSERT INTO alerts (ticker, kind, message) VALUES (?, 'rule', ?)",
          [ctx.ticker, message]
        );
        sendTelegram(`🔔 <b>Alert</b>\n${message}`);
      }
    }
  } catch (e) {
    console.error("evaluateAlertRules failed:", e);
  }
}
