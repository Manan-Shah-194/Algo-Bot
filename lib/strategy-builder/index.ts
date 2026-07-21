import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import { getProvider } from "../data-providers";
import { getRecommendation } from "../recommend";
import type { SavedStrategy, ConditionGroup, StrategyRule, StrategyResult, StrategyRunResult } from "./types";

export type { SavedStrategy, ConditionGroup, StrategyRule, StrategyResult, StrategyRunResult } from "./types";
export { RULE_FIELDS } from "./types";

const UNIVERSE = [
  "RELIANCE","TCS","INFY","HDFCBANK","ICICIBANK","HINDUNILVR","ITC","SBIN",
  "BHARTIARTL","KOTAKBANK","LT","AXISBANK","BAJFINANCE","MARUTI","HCLTECH",
  "SUNPHARMA","TITAN","WIPRO","ASIANPAINT","ULTRACEMCO","TATAMOTORS","NESTLEIND",
  "TATASTEEL","POWERGRID","NTPC","ONGC","ADANIPORTS","COALINDIA","JSWSTEEL","TECHM",
  "BAJAJFINSV","INDUSINDBK","GRASIM","CIPLA","DRREDDY","BRITANNIA","DIVISLAB",
  "APOLLOHOSP","EICHERMOT","HEROMOTOCO","TATACONSUM","BPCL","HINDALCO","M&M",
  "SBILIFE","HDFCLIFE","BAJAJ-AUTO","ADANIENT","DLF","VEDL",
];

export async function saveStrategy(data: {
  name: string;
  description?: string;
  rules: ConditionGroup[];
}): Promise<SavedStrategy> {
  await ensureTables();
  const rs = await run(
    "INSERT INTO saved_strategies (name, description, rules) VALUES (?, ?, ?)",
    [data.name, data.description ?? "", JSON.stringify(data.rules)],
  );
  const id = Number(rs.lastInsertRowid ?? 0);
  return (await getStrategyById(id))!;
}

export async function updateStrategy(id: number, data: Partial<{
  name: string;
  description: string;
  rules: ConditionGroup[];
}>): Promise<SavedStrategy | null> {
  await ensureTables();
  const sets: string[] = [];
  const args: any[] = [];
  if (data.name !== undefined) { sets.push("name = ?"); args.push(data.name); }
  if (data.description !== undefined) { sets.push("description = ?"); args.push(data.description); }
  if (data.rules !== undefined) { sets.push("rules = ?"); args.push(JSON.stringify(data.rules)); }
  if (sets.length === 0) return getStrategyById(id);
  sets.push("updated_at = CURRENT_TIMESTAMP");
  args.push(id);
  await run(`UPDATE saved_strategies SET ${sets.join(", ")} WHERE id = ?`, args);
  return getStrategyById(id);
}

export async function deleteStrategy(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM saved_strategies WHERE id = ?", [id]);
}

export async function getStrategyById(id: number): Promise<SavedStrategy | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM saved_strategies WHERE id = ?", [id]);
  return row ? parseRow(row) : null;
}

export async function listStrategies(): Promise<SavedStrategy[]> {
  await ensureTables();
  const rows = await all<any>("SELECT * FROM saved_strategies ORDER BY updated_at DESC", []);
  return rows.map(parseRow);
}

export async function runStrategy(id: number): Promise<StrategyRunResult> {
  const strategy = await getStrategyById(id);
  if (!strategy) throw new Error("Strategy not found");
  return executeStrategy(strategy);
}

export async function executeStrategy(strategy: SavedStrategy): Promise<StrategyRunResult> {
  await ensureTables();
  const provider = getProvider();
  const results: StrategyResult[] = [];

  await Promise.all(UNIVERSE.map(async (ticker) => {
    try {
      const [quote, fundamentals, rec] = await Promise.all([
        provider.getQuote(ticker).catch(() => null),
        provider.getFundamentals(ticker).catch(() => null),
        getRecommendation(ticker).catch(() => null),
      ]);
      if (!quote) return;

      const metrics: Record<string, number | string | null> = {
        pe_ratio: fundamentals?.pe_trailing ?? null,
        pb_ratio: fundamentals?.price_to_book ?? null,
        roe: fundamentals?.roe != null ? Math.round(fundamentals.roe * 10000) / 100 : null,
        roce: null,
        eps: fundamentals?.eps_trailing ?? null,
        revenue_growth: fundamentals?.revenue_growth != null ? Math.round(fundamentals.revenue_growth * 10000) / 100 : null,
        profit_growth: null,
        debt_to_equity: fundamentals?.debt_to_equity ?? null,
        dividend_yield: fundamentals?.dividend_yield != null ? Math.round(fundamentals.dividend_yield * 10000) / 100 : null,
        market_cap: fundamentals?.market_cap != null ? Math.round(fundamentals.market_cap / 1e7) : null,
        change_pct: quote.change_pct,
        recommendation_score: rec?.combined_score ?? null,
        recommendation_call: rec?.call ?? null,
      };

      const matchedRules: string[] = [];
      let matches = true;

      for (const group of strategy.rules) {
        const groupResults = group.rules.map(rule => {
          const val = metrics[rule.field];
          if (val == null) return false;
          const pass = evaluateRule(val, rule);
          if (pass) matchedRules.push(rule.label || `${rule.field} ${rule.operator} ${rule.value}`);
          return pass;
        });

        if (group.logic === "AND") {
          if (!groupResults.every(Boolean)) { matches = false; break; }
        } else {
          if (!groupResults.some(Boolean)) { matches = false; break; }
        }
      }

      if (matches && matchedRules.length > 0) {
        results.push({
          ticker,
          name: quote.name || ticker,
          ltp: quote.ltp,
          change_pct: quote.change_pct,
          recommendation: rec?.call,
          score: rec?.combined_score,
          matched_rules: matchedRules,
          metrics,
        });
      }
    } catch { /* skip */ }
  }));

  results.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  await run("UPDATE saved_strategies SET last_run_at = CURRENT_TIMESTAMP, last_result_count = ? WHERE id = ?",
    [results.length, strategy.id]);

  return {
    strategy,
    results,
    total_scanned: UNIVERSE.length,
    generated_at: new Date().toISOString(),
  };
}

function evaluateRule(value: number | string | null, rule: StrategyRule): boolean {
  if (value == null) return false;

  if (rule.field === "recommendation_call") {
    return String(value).toLowerCase() === String(rule.value).toLowerCase();
  }

  const numVal = typeof value === "number" ? value : parseFloat(String(value));
  const target = typeof rule.value === "number" ? rule.value : parseFloat(String(rule.value));
  if (isNaN(numVal) || isNaN(target)) return false;

  switch (rule.operator) {
    case "gt": return numVal > target;
    case "lt": return numVal < target;
    case "gte": return numVal >= target;
    case "lte": return numVal <= target;
    case "eq": return Math.abs(numVal - target) < 0.01;
    case "between": return rule.value2 != null && numVal >= target && numVal <= rule.value2;
    default: return false;
  }
}

function parseRow(row: any): SavedStrategy {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description,
    rules: safeJson(row.rules, []),
    last_run_at: row.last_run_at,
    last_result_count: row.last_result_count != null ? Number(row.last_result_count) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function safeJson<T>(str: string, fallback: T): T {
  try { return JSON.parse(str); } catch { return fallback; }
}
