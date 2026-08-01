import { all, one, run, batch } from "../db";
import { generateSmartAlerts } from "../smart-alerts";
import type { SmartAlert } from "../smart-alerts/types";

/* ── Types ── */

export type AlertCategory = "technical" | "recommendation" | "portfolio";
export type AlertPriority = "critical" | "warning" | "info";

export interface AlertRule {
  id: string;
  ticker: string | null;
  category: AlertCategory;
  condition: string;
  threshold: number;
  cooldown_hours: number;
  enabled: boolean;
  created_at: string;
  last_triggered: string | null;
}

export interface AlertEvent {
  id: string;
  rule_id: string | null;
  ticker: string;
  category: AlertCategory;
  priority: AlertPriority;
  title: string;
  description: string;
  triggered_value: number | null;
  threshold: number | null;
  suggested_action: string;
  timestamp: string;
  read: boolean;
  acknowledged: boolean;
}

/* ── Schema ── */

let _ensured: Promise<void> | null = null;

export function ensureAlertTables(): Promise<void> {
  if (!_ensured) {
    _ensured = batch([
      {
        sql: `CREATE TABLE IF NOT EXISTS unified_alert_rules (
          id TEXT PRIMARY KEY,
          ticker TEXT,
          category TEXT NOT NULL,
          condition TEXT NOT NULL,
          threshold REAL NOT NULL DEFAULT 0,
          cooldown_hours REAL NOT NULL DEFAULT 24,
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          last_triggered TEXT
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS unified_alert_events (
          id TEXT PRIMARY KEY,
          rule_id TEXT,
          ticker TEXT NOT NULL,
          category TEXT NOT NULL,
          priority TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          triggered_value REAL,
          threshold REAL,
          suggested_action TEXT NOT NULL DEFAULT '',
          timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
          read INTEGER NOT NULL DEFAULT 0,
          acknowledged INTEGER NOT NULL DEFAULT 0
        )`,
      },
    ]).then(() => undefined);
    _ensured.catch(() => { _ensured = null; });
  }
  return _ensured;
}

/* ── Rules CRUD ── */

export async function createRule(
  rule: Omit<AlertRule, "id" | "created_at" | "last_triggered">
): Promise<string> {
  await ensureAlertTables();
  const id = `rule_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await run(
    `INSERT INTO unified_alert_rules (id, ticker, category, condition, threshold, cooldown_hours, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, rule.ticker ?? null, rule.category, rule.condition, rule.threshold, rule.cooldown_hours, rule.enabled ? 1 : 0]
  );
  return id;
}

export async function listRules(): Promise<AlertRule[]> {
  await ensureAlertTables();
  const rows = await all<any>("SELECT * FROM unified_alert_rules ORDER BY created_at DESC");
  return rows.map(r => ({ ...r, enabled: !!r.enabled }));
}

export async function updateRule(id: string, updates: Partial<AlertRule>): Promise<void> {
  await ensureAlertTables();
  const sets: string[] = [];
  const args: any[] = [];
  if (updates.ticker !== undefined) { sets.push("ticker = ?"); args.push(updates.ticker); }
  if (updates.category !== undefined) { sets.push("category = ?"); args.push(updates.category); }
  if (updates.condition !== undefined) { sets.push("condition = ?"); args.push(updates.condition); }
  if (updates.threshold !== undefined) { sets.push("threshold = ?"); args.push(updates.threshold); }
  if (updates.cooldown_hours !== undefined) { sets.push("cooldown_hours = ?"); args.push(updates.cooldown_hours); }
  if (updates.enabled !== undefined) { sets.push("enabled = ?"); args.push(updates.enabled ? 1 : 0); }
  if (updates.last_triggered !== undefined) { sets.push("last_triggered = ?"); args.push(updates.last_triggered); }
  if (sets.length === 0) return;
  args.push(id);
  await run(`UPDATE unified_alert_rules SET ${sets.join(", ")} WHERE id = ?`, args);
}

export async function deleteRule(id: string): Promise<void> {
  await ensureAlertTables();
  await run("DELETE FROM unified_alert_rules WHERE id = ?", [id]);
}

/* ── Events ── */

export async function getAlertFeed(filters?: {
  category?: string;
  priority?: string;
  unread_only?: boolean;
}): Promise<AlertEvent[]> {
  await ensureAlertTables();
  const clauses: string[] = [];
  const args: any[] = [];

  if (filters?.category) { clauses.push("category = ?"); args.push(filters.category); }
  if (filters?.priority) { clauses.push("priority = ?"); args.push(filters.priority); }
  if (filters?.unread_only) { clauses.push("read = 0"); }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await all<any>(
    `SELECT * FROM unified_alert_events ${where} ORDER BY timestamp DESC LIMIT 200`,
    args
  );
  return rows.map(r => ({ ...r, read: !!r.read, acknowledged: !!r.acknowledged }));
}

export async function acknowledgeAlert(id: string): Promise<void> {
  await ensureAlertTables();
  await run("UPDATE unified_alert_events SET acknowledged = 1, read = 1 WHERE id = ?", [id]);
}

export async function markRead(id: string): Promise<void> {
  await ensureAlertTables();
  await run("UPDATE unified_alert_events SET read = 1 WHERE id = ?", [id]);
}

/* ── Smart alert generation ── */

function mapSmartCategory(cat: string): AlertCategory {
  if (["recommendation_change", "confidence_shift"].includes(cat)) return "recommendation";
  if (["risk_increase", "diversification_warning"].includes(cat)) return "portfolio";
  return "technical";
}

function mapSmartPriority(p: string): AlertPriority {
  if (p === "critical") return "critical";
  if (p === "high") return "warning";
  return "info";
}

export async function generateAlerts(): Promise<AlertEvent[]> {
  await ensureAlertTables();
  const { alerts: smartAlerts } = await generateSmartAlerts();

  const events: AlertEvent[] = smartAlerts.map((sa: SmartAlert) => ({
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    rule_id: null,
    ticker: sa.affected_tickers[0] ?? "PORTFOLIO",
    category: mapSmartCategory(sa.category),
    priority: mapSmartPriority(sa.priority),
    title: sa.title,
    description: sa.message,
    triggered_value: null,
    threshold: null,
    suggested_action: sa.suggested_action,
    timestamp: sa.created_at,
    read: false,
    acknowledged: false,
  }));

  // Persist events
  for (const e of events) {
    await run(
      `INSERT OR IGNORE INTO unified_alert_events
       (id, rule_id, ticker, category, priority, title, description, triggered_value, threshold, suggested_action, timestamp, read, acknowledged)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [e.id, e.rule_id, e.ticker, e.category, e.priority, e.title, e.description, e.triggered_value, e.threshold, e.suggested_action, e.timestamp]
    );
  }

  return events;
}
