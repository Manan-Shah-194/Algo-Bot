import { all, run, one } from "@/lib/db";
import { ensureTables } from "@/lib/schema";
import { analyzeBehavior, getTradeHistory } from "./behavior-tracker";
import { getAllPositions } from "@/lib/transactions";
import { getProvider } from "@/lib/data-providers";
import type { BehaviorAnalysis, TradeRecord } from "./behavior-tracker";

// ── Types ───────────────────────────────────────────────────────────────────

export interface TradeWarning {
  type: string;
  severity: "info" | "caution" | "danger";
  message: string;
  stat: string;
}

export interface PreTradeCheck {
  ticker: string;
  action: "buy" | "sell";
  warnings: TradeWarning[];
  overallRisk: "low" | "medium" | "high";
  canProceed: boolean;
  blockedByRule: string | null;
}

export interface RiskGuardSuggestion {
  suggestedStopLoss: number;
  suggestedPositionSize: number;
  normalPositionSize: number;
  rationale: string[];
}

export interface TradeRule {
  id: number;
  ruleType: string;
  ruleText: string;
  ruleValue: number | null;
  enabled: boolean;
}

export interface RuleCheckResult {
  blocked: boolean;
  ruleViolated: string | null;
  ruleId: number | null;
  details: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ── 1. Check Before Trade ───────────────────────────────────────────────────

export async function checkBeforeTrade(
  ticker: string,
  action: "buy" | "sell",
  qty: number
): Promise<PreTradeCheck> {
  await ensureTables();
  const upperTicker = ticker.toUpperCase();

  const analysis = await analyzeBehavior();
  const tickerTrades = await getTradeHistory(upperTicker, 50);
  const warnings: TradeWarning[] = [];

  // FOMO check: is the stock up big recently?
  if (action === "buy") {
    try {
      const provider = getProvider();
      const quote = await provider.getQuote(upperTicker);
      if (quote.change_pct > 10) {
        const fomoPattern = analysis.patterns.find((p) => p.name === "FOMO Buying");
        const fomoTrades = (await getTradeHistory(undefined, 200)).filter(
          (t) => ["fomo", "breakout", "momentum", "rally"].some(
            (k) => t.reason.toLowerCase().includes(k)
          )
        );
        const fomoLossRate = fomoTrades.length > 0
          ? round2((fomoTrades.filter((t) => t.outcome === "loss").length / fomoTrades.length) * 100)
          : 50;

        warnings.push({
          type: "FOMO",
          severity: "danger",
          message: `${upperTicker} is up ${round2(quote.change_pct)}% today. Your FOMO trades lose ${fomoLossRate}% of the time.`,
          stat: `${fomoLossRate}% loss rate on FOMO trades`,
        });
      }
    } catch {}
  }

  // Overtrading check
  const overtrading = analysis.patterns.find((p) => p.name === "Overtrading");
  if (overtrading?.detected) {
    warnings.push({
      type: "Overtrading",
      severity: "caution",
      message: `You've made ${analysis.tradesPerMonth} trades/month (healthy: <10). Taking a break would improve accuracy.`,
      stat: `${analysis.tradesPerMonth} trades/month`,
    });
  }

  // Revenge trading check
  if (action === "buy" && tickerTrades.length > 0) {
    const lastTrade = tickerTrades[0];
    if (lastTrade.outcome === "loss") {
      const daysSince = Math.round(
        (Date.now() - new Date(lastTrade.exit_date).getTime()) / 86400000
      );
      if (daysSince <= 14) {
        warnings.push({
          type: "Revenge Trading",
          severity: "danger",
          message: `You lost ₹${round2(Math.abs(lastTrade.pnl))} on ${upperTicker} just ${daysSince} day(s) ago. This looks like revenge trading.`,
          stat: `${daysSince} days since last ${upperTicker} loss`,
        });
      }
    }
  }

  // Panic selling check
  if (action === "sell") {
    const panicPattern = analysis.patterns.find((p) => p.name === "Panic Selling");
    if (panicPattern?.detected) {
      try {
        const provider = getProvider();
        const quote = await provider.getQuote(upperTicker);
        if (quote.change_pct < -3) {
          warnings.push({
            type: "Panic Selling",
            severity: "caution",
            message: `${upperTicker} is down ${round2(quote.change_pct)}% today. You have a pattern of panic selling. Has this hit your stop-loss?`,
            stat: `${round2(quote.change_pct)}% today`,
          });
        }
      } catch {}
    }
  }

  // Concentration check
  if (action === "buy") {
    try {
      const positions = await getAllPositions();
      const provider = getProvider();
      let portfolioTotal = 0;
      for (const pos of positions) {
        if (pos.quantity <= 0) continue;
        try {
          const q = await provider.getQuote(pos.ticker);
          portfolioTotal += q.ltp * pos.quantity;
        } catch {
          portfolioTotal += pos.avg_cost * pos.quantity;
        }
      }

      if (portfolioTotal > 0) {
        const quote = await provider.getQuote(upperTicker);
        const existingPos = positions.find((p) => p.ticker === upperTicker);
        const existingValue = existingPos
          ? quote.ltp * existingPos.quantity
          : 0;
        const newValue = existingValue + quote.ltp * qty;
        const concentrationPct = (newValue / (portfolioTotal + quote.ltp * qty)) * 100;

        if (concentrationPct > 30) {
          warnings.push({
            type: "Concentration",
            severity: concentrationPct > 50 ? "danger" : "caution",
            message: `This would make ${upperTicker} ${round2(concentrationPct)}% of your portfolio. Consider diversifying.`,
            stat: `${round2(concentrationPct)}% concentration`,
          });
        }
      }
    } catch {}
  }

  // Losing streak warning
  if (analysis.currentStreak.type === "loss" && analysis.currentStreak.count >= 3) {
    warnings.push({
      type: "Losing Streak",
      severity: "caution",
      message: `You're on a ${analysis.currentStreak.count}-trade losing streak. Consider reducing position size or taking a break.`,
      stat: `${analysis.currentStreak.count} consecutive losses`,
    });
  }

  // Ticker history warning
  if (action === "buy" && tickerTrades.length >= 3) {
    const tickerWins = tickerTrades.filter((t) => t.outcome === "win").length;
    const tickerWinRate = round2((tickerWins / tickerTrades.length) * 100);
    if (tickerWinRate < 35) {
      warnings.push({
        type: "Poor History",
        severity: "danger",
        message: `Your ${upperTicker} track record: ${tickerWins}/${tickerTrades.length} wins (${tickerWinRate}%). This stock hasn't worked for you.`,
        stat: `${tickerWinRate}% win rate on ${upperTicker}`,
      });
    }
  }

  // Check trade rules
  const ruleCheck = await enforceTradeRules(upperTicker, action, qty);

  const dangerCount = warnings.filter((w) => w.severity === "danger").length;
  const overallRisk: "low" | "medium" | "high" =
    dangerCount >= 2 || ruleCheck.blocked ? "high" :
    dangerCount === 1 || warnings.length >= 3 ? "medium" : "low";

  return {
    ticker: upperTicker,
    action,
    warnings,
    overallRisk,
    canProceed: !ruleCheck.blocked,
    blockedByRule: ruleCheck.ruleViolated,
  };
}

// ── 2. Suggest Risk Guards ──────────────────────────────────────────────────

export async function suggestRiskGuards(
  ticker: string,
  entryPrice: number
): Promise<RiskGuardSuggestion> {
  const analysis = await analyzeBehavior();
  const rationale: string[] = [];

  // Base stop-loss: 8%
  let stopLossPct = 8;

  // Adjust based on patterns
  const panicSelling = analysis.patterns.find((p) => p.name === "Panic Selling");
  if (panicSelling?.detected) {
    stopLossPct = 12;
    rationale.push("Wider stop-loss (12%) because you tend to panic sell. Give the trade room to breathe.");
  }

  const lossAversion = analysis.patterns.find((p) => p.name === "Loss Aversion");
  if (lossAversion?.detected) {
    stopLossPct = Math.min(stopLossPct, 8);
    rationale.push("Tighter stop-loss (8%) because you hold losers too long. Cut losses faster.");
  }

  if (!panicSelling?.detected && !lossAversion?.detected) {
    rationale.push("Standard 8% stop-loss based on your trading profile.");
  }

  const suggestedStopLoss = round2(entryPrice * (1 - stopLossPct / 100));

  // Position sizing based on streak
  let positionMultiplier = 1.0;
  const normalSize = 100;

  if (analysis.currentStreak.type === "loss") {
    if (analysis.currentStreak.count >= 5) {
      positionMultiplier = 0.25;
      rationale.push(`${analysis.currentStreak.count}-trade losing streak: size down to 25% of normal.`);
    } else if (analysis.currentStreak.count >= 3) {
      positionMultiplier = 0.5;
      rationale.push(`${analysis.currentStreak.count}-trade losing streak: size down to 50% of normal.`);
    }
  } else if (analysis.currentStreak.type === "win" && analysis.currentStreak.count >= 5) {
    positionMultiplier = 1.25;
    rationale.push(`${analysis.currentStreak.count}-trade winning streak: can size up to 125% (but don't get overconfident).`);
  }

  // Win rate adjustment
  if (analysis.winRate < 40 && analysis.totalTrades >= 10) {
    positionMultiplier = Math.min(positionMultiplier, 0.5);
    rationale.push(`Low win rate (${analysis.winRate}%): keep positions small until accuracy improves.`);
  }

  return {
    suggestedStopLoss,
    suggestedPositionSize: round2(normalSize * positionMultiplier),
    normalPositionSize: normalSize,
    rationale,
  };
}

// ── 3. Trade Rules ──────────────────────────────────────────────────────────

export async function setTradeRule(
  ruleType: string,
  ruleText: string,
  ruleValue?: number
): Promise<{ ok: boolean; id: number }> {
  await ensureTables();
  const rs = await run(
    `INSERT INTO user_trade_rules (rule_type, rule_text, rule_value)
     VALUES (?, ?, ?)`,
    [ruleType, ruleText, ruleValue ?? null]
  );
  return { ok: true, id: Number(rs.lastInsertRowid ?? 0) };
}

export async function getTradeRules(): Promise<TradeRule[]> {
  await ensureTables();
  const rows = await all<{
    id: number;
    rule_type: string;
    rule_text: string;
    rule_value: number | null;
    enabled: number;
  }>("SELECT * FROM user_trade_rules WHERE enabled = 1 ORDER BY id ASC");

  return rows.map((r) => ({
    id: r.id,
    ruleType: r.rule_type,
    ruleText: r.rule_text,
    ruleValue: r.rule_value,
    enabled: !!r.enabled,
  }));
}

export async function toggleTradeRule(id: number, enabled: boolean): Promise<void> {
  await ensureTables();
  await run("UPDATE user_trade_rules SET enabled = ? WHERE id = ?", [enabled ? 1 : 0, id]);
}

export async function deleteTradeRule(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM user_trade_rules WHERE id = ?", [id]);
}

async function enforceTradeRules(
  ticker: string,
  action: "buy" | "sell",
  qty: number
): Promise<RuleCheckResult> {
  const rules = await getTradeRules();

  for (const rule of rules) {
    switch (rule.ruleType) {
      case "max_loss_pct": {
        // Checked at exit time, not entry — skip here
        break;
      }

      case "no_buy_on_up_day": {
        if (action !== "buy" || !rule.ruleValue) break;
        try {
          const provider = getProvider();
          const quote = await provider.getQuote(ticker);
          if (quote.change_pct > rule.ruleValue) {
            return {
              blocked: true,
              ruleViolated: rule.ruleText,
              ruleId: rule.id,
              details: `${ticker} is up ${round2(quote.change_pct)}% today. Your rule blocks buying on +${rule.ruleValue}% days.`,
            };
          }
        } catch {}
        break;
      }

      case "max_trades_per_week": {
        if (!rule.ruleValue) break;
        const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
        const recentTrades = await all<{ id: number }>(
          "SELECT id FROM behavior_trades WHERE exit_date >= ?",
          [weekAgo]
        );
        if (recentTrades.length >= rule.ruleValue) {
          return {
            blocked: true,
            ruleViolated: rule.ruleText,
            ruleId: rule.id,
            details: `${recentTrades.length} trades this week. Your rule limits to ${rule.ruleValue}/week.`,
          };
        }
        break;
      }

      case "min_holding_days": {
        // Checked at sell time
        if (action !== "sell" || !rule.ruleValue) break;
        const positions = await getAllPositions();
        const pos = positions.find((p) => p.ticker === ticker);
        // Can't easily check holding days without entry date — skip if no data
        break;
      }

      case "max_concentration_pct": {
        if (action !== "buy" || !rule.ruleValue) break;
        try {
          const positions = await getAllPositions();
          const provider = getProvider();
          let total = 0;
          for (const p of positions) {
            if (p.quantity <= 0) continue;
            total += p.avg_cost * p.quantity;
          }
          const quote = await provider.getQuote(ticker);
          const existingPos = positions.find((p) => p.ticker === ticker);
          const newValue = (existingPos ? existingPos.quantity + qty : qty) * quote.ltp;
          const pct = total > 0 ? (newValue / (total + quote.ltp * qty)) * 100 : 100;

          if (pct > rule.ruleValue) {
            return {
              blocked: true,
              ruleViolated: rule.ruleText,
              ruleId: rule.id,
              details: `Would make ${ticker} ${round2(pct)}% of portfolio. Your rule limits to ${rule.ruleValue}%.`,
            };
          }
        } catch {}
        break;
      }
    }
  }

  return { blocked: false, ruleViolated: null, ruleId: null, details: "" };
}
