import { all, one, run } from "./db";
import type { AINextDayReport } from "./next-day-picks";

export interface UserTelegramRow {
  user_id: string;
  chat_id: string | null;
  telegram_username: string | null;
  telegram_first_name: string | null;
  link_code: string | null;
  link_expires_at: string | null;
  notify_portfolio: number;
  notify_next_day: number;
  enabled: number;
  linked_at: string | null;
  updated_at: string | null;
}

export interface TelegramLinkStatus {
  configured: boolean;
  botUsername: string | null;
  linked: boolean;
  userId: string;
  telegramUsername: string | null;
  telegramFirstName: string | null;
  enabled: boolean;
  notifyPortfolio: boolean;
  notifyNextDay: boolean;
  pendingCode: string | null;
  deepLink: string | null;
  linkExpiresAt: string | null;
  linkedAt: string | null;
}

export type TelegramAlertCategory = "portfolio" | "next_day";

let _tablesReady = false;
let _cachedBotUsername: string | null | undefined;
let _botLookupAt = 0;
const BOT_LOOKUP_TTL = 60 * 60 * 1000;

export async function ensureTelegramTables(): Promise<void> {
  if (_tablesReady) return;
  await run(`
    CREATE TABLE IF NOT EXISTS user_telegram (
      user_id TEXT PRIMARY KEY,
      chat_id TEXT UNIQUE,
      telegram_username TEXT,
      telegram_first_name TEXT,
      link_code TEXT UNIQUE,
      link_expires_at TEXT,
      notify_portfolio INTEGER NOT NULL DEFAULT 1,
      notify_next_day INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      linked_at TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await run(`
    CREATE TABLE IF NOT EXISTS telegram_delivery_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      event_key TEXT NOT NULL,
      sent_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, event_key)
    )
  `);
  _tablesReady = true;
}

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

let _registeredWebhookUrl: string | null = null;
let _webhookCheckAt = 0;
const WEBHOOK_RECHECK_TTL = 15 * 60 * 1000;

/**
 * Automatically ensures Telegram's webhook points to `${origin}/api/telegram/webhook`
 * when served from a real public HTTPS deployment (never registers localhost/127.0.0.1).
 */
export async function ensureTelegramWebhookForOrigin(origin?: string | null): Promise<string | null> {
  if (process.env.VITEST) return null;
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !origin) return null;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== "https:" ||
    !host ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local")
  ) {
    return null;
  }

  const targetUrl = `${parsed.origin}/api/telegram/webhook`;
  if (_registeredWebhookUrl === targetUrl && Date.now() - _webhookCheckAt < WEBHOOK_RECHECK_TTL) {
    return targetUrl;
  }

  try {
    const infoRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const infoJson = infoRes.ok ? await infoRes.json().catch(() => null) : null;
    const currentUrl = String(infoJson?.result?.url || "");
    if (currentUrl === targetUrl) {
      _registeredWebhookUrl = targetUrl;
      _webhookCheckAt = Date.now();
      return targetUrl;
    }

    const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    const setRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: targetUrl,
        allowed_updates: ["message"],
        // Drop stale queued updates only when migrating from no webhook so earlier test taps don't misfire.
        drop_pending_updates: currentUrl === "",
        ...(secret ? { secret_token: secret } : {}),
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (setRes.ok) {
      _registeredWebhookUrl = targetUrl;
      _webhookCheckAt = Date.now();
      return targetUrl;
    }
  } catch {
    // Non-fatal: alerts and UI continue cleanly even if Telegram rate-limits check
  }
  return null;
}

export function escapeTelegramHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function getBotUsername(): Promise<string | null> {
  const fromEnv = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  if (fromEnv) return fromEnv;

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;

  if (_cachedBotUsername !== undefined && Date.now() - _botLookupAt < BOT_LOOKUP_TTL) {
    return _cachedBotUsername;
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const uname = json?.result?.username ? String(json.result.username) : null;
    _cachedBotUsername = uname;
    _botLookupAt = Date.now();
    return uname;
  } catch {
    return _cachedBotUsername ?? null;
  }
}

export async function sendTelegramToChat(chatId: string, htmlText: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlText.slice(0, 4000),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[telegram] sendMessage failed:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[telegram] sendMessage error:", err);
    return false;
  }
}

/**
 * Legacy fallback push to optional static TELEGRAM_CHAT_ID. Never throws.
 */
export async function sendTelegram(text: string): Promise<boolean> {
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!chatId) return false;
  return sendTelegramToChat(chatId, text);
}

function generateLinkCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "SA";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function buildTelegramDeepLink(botUsername: string | null, code: string | null): string | null {
  if (!botUsername || !code) return null;
  return `https://t.me/${botUsername}?start=${encodeURIComponent(code)}`;
}

export async function getTelegramStatusForUser(userId: string): Promise<TelegramLinkStatus> {
  const configured = isTelegramConfigured();
  const botUsername = configured ? await getBotUsername() : null;

  await ensureTelegramTables();
  const row = await one<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE user_id = ?",
    [userId]
  );

  const now = Date.now();
  const pendingValid =
    row?.link_code && row?.link_expires_at && Date.parse(row.link_expires_at) > now
      ? row.link_code
      : null;

  return {
    configured,
    botUsername,
    linked: Boolean(row?.chat_id),
    userId,
    telegramUsername: row?.telegram_username ?? null,
    telegramFirstName: row?.telegram_first_name ?? null,
    enabled: row ? row.enabled === 1 : true,
    notifyPortfolio: row ? row.notify_portfolio === 1 : true,
    notifyNextDay: row ? row.notify_next_day === 1 : true,
    pendingCode: pendingValid,
    deepLink: buildTelegramDeepLink(botUsername, pendingValid),
    linkExpiresAt: pendingValid ? row?.link_expires_at ?? null : null,
    linkedAt: row?.linked_at ?? null,
  };
}

export async function createTelegramLinkCode(userId: string): Promise<TelegramLinkStatus> {
  await ensureTelegramTables();
  const code = generateLinkCode();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  await run(
    `INSERT INTO user_telegram (user_id, link_code, link_expires_at, updated_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id) DO UPDATE SET
       link_code = excluded.link_code,
       link_expires_at = excluded.link_expires_at,
       updated_at = CURRENT_TIMESTAMP`,
    [userId, code, expiresAt]
  );

  return getTelegramStatusForUser(userId);
}

export async function completeTelegramLinkByCode(
  rawCode: string,
  rawChatId: string | number,
  meta?: { username?: string | null; firstName?: string | null }
): Promise<
  | { ok: true; userId: string }
  | { ok: false; reason: "invalid_or_expired" | "chat_already_linked"; linkedEmail?: string }
> {
  await ensureTelegramTables();
  const code = rawCode.trim().toUpperCase();
  const chatId = String(rawChatId).trim();
  if (!code || !chatId) return { ok: false, reason: "invalid_or_expired" };

  const target = await one<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE UPPER(link_code) = ?",
    [code]
  );
  if (!target || !target.link_expires_at || Date.parse(target.link_expires_at) <= Date.now()) {
    return { ok: false, reason: "invalid_or_expired" };
  }

  // Enforce strict 1:1 invariant: 1 Telegram chat can only belong to 1 app account at a time
  const existingChatOwner = await one<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE chat_id = ?",
    [chatId]
  );
  if (existingChatOwner && existingChatOwner.user_id !== target.user_id) {
    return {
      ok: false,
      reason: "chat_already_linked",
      linkedEmail: existingChatOwner.user_id,
    };
  }

  await run(
    `UPDATE user_telegram SET
      chat_id = ?,
      telegram_username = ?,
      telegram_first_name = ?,
      link_code = NULL,
      link_expires_at = NULL,
      enabled = 1,
      linked_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`,
    [chatId, meta?.username ?? null, meta?.firstName ?? null, target.user_id]
  );

  return { ok: true, userId: target.user_id };
}

export async function unlinkTelegramForUser(userId: string): Promise<void> {
  await ensureTelegramTables();
  await run(
    `UPDATE user_telegram SET
      chat_id = NULL,
      telegram_username = NULL,
      telegram_first_name = NULL,
      link_code = NULL,
      link_expires_at = NULL,
      linked_at = NULL,
      updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`,
    [userId]
  );
}

export async function unlinkTelegramByChatId(rawChatId: string | number): Promise<string | null> {
  await ensureTelegramTables();
  const chatId = String(rawChatId).trim();
  const row = await one<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE chat_id = ?",
    [chatId]
  );
  if (!row) return null;
  await unlinkTelegramForUser(row.user_id);
  return row.user_id;
}

export async function updateTelegramPreferences(
  userId: string,
  prefs: { enabled?: boolean; notifyPortfolio?: boolean; notifyNextDay?: boolean }
): Promise<TelegramLinkStatus> {
  await ensureTelegramTables();
  const existing = await one<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE user_id = ?",
    [userId]
  );
  const enabled = prefs.enabled ?? (existing ? existing.enabled === 1 : true);
  const notifyPortfolio = prefs.notifyPortfolio ?? (existing ? existing.notify_portfolio === 1 : true);
  const notifyNextDay = prefs.notifyNextDay ?? (existing ? existing.notify_next_day === 1 : true);

  await run(
    `INSERT INTO user_telegram (user_id, enabled, notify_portfolio, notify_next_day, updated_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id) DO UPDATE SET
       enabled = excluded.enabled,
       notify_portfolio = excluded.notify_portfolio,
       notify_next_day = excluded.notify_next_day,
       updated_at = CURRENT_TIMESTAMP`,
    [userId, enabled ? 1 : 0, notifyPortfolio ? 1 : 0, notifyNextDay ? 1 : 0]
  );

  return getTelegramStatusForUser(userId);
}

async function claimDeliverySlot(userId: string, eventKey: string): Promise<boolean> {
  await ensureTelegramTables();
  const res = await run(
    "INSERT OR IGNORE INTO telegram_delivery_log (user_id, event_key) VALUES (?, ?)",
    [userId, eventKey]
  );
  return (res.rowsAffected ?? 0) > 0;
}

/**
 * Send an account-isolated Telegram alert strictly to `userId`'s linked chat_id.
 * Respects category preference and deduplicates using `eventKey` per user.
 */
export async function sendTelegramAlertToUser(
  userId: string,
  category: TelegramAlertCategory,
  eventKey: string,
  htmlText: string
): Promise<boolean> {
  if (!isTelegramConfigured()) return false;
  await ensureTelegramTables();

  const row = await one<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE user_id = ?",
    [userId]
  );
  if (!row || !row.chat_id || row.enabled !== 1) return false;
  if (category === "portfolio" && row.notify_portfolio !== 1) return false;
  if (category === "next_day" && row.notify_next_day !== 1) return false;

  const claimed = await claimDeliverySlot(userId, eventKey);
  if (!claimed) return false;

  const ok = await sendTelegramToChat(row.chat_id, htmlText);
  if (!ok) {
    // Allow retry if network/Telegram failed transiently
    await run(
      "DELETE FROM telegram_delivery_log WHERE user_id = ? AND event_key = ?",
      [userId, eventKey]
    ).catch(() => {});
  }
  return ok;
}

export function formatNextDayPicksTelegramHtml(report: AINextDayReport): string {
  const lines: string[] = [];
  lines.push(
    `📊 <b>Tomorrow's Picks Locked — ${escapeTelegramHtml(report.target_date)}</b>`
  );
  lines.push(
    `Data: ${escapeTelegramHtml(report.data_from_date)} · ${report.total_scanned.toLocaleString("en-IN")} stocks (${escapeTelegramHtml((report.data_source || "nse").toUpperCase())})`
  );
  if (report.market_regime) {
    lines.push(
      `Regime: <b>${escapeTelegramHtml(report.market_regime.regime)}</b> (${report.market_regime.confidence}%)`
    );
  }
  if (report.top_sectors && report.top_sectors.length > 0) {
    const secLine = report.top_sectors
      .slice(0, 3)
      .map((s) => `${escapeTelegramHtml(s.sector)} (${s.direction === "bullish" ? "▲" : "▼"})`)
      .join(", ");
    lines.push(`Top Sectors: ${secLine}`);
  }

  if (report.top_bullish.length > 0) {
    lines.push("");
    lines.push(`🟢 <b>Bullish Picks (${report.top_bullish.length})</b>`);
    for (const p of report.top_bullish.slice(0, 5)) {
      lines.push(
        `• <b>${escapeTelegramHtml(p.symbol)}</b> (${p.conviction.toUpperCase()}) — Entry ₹${p.entry_price.toFixed(2)} | Target +${p.target_pct}% | SL -${p.stop_loss_pct}%`
      );
    }
  }

  if (report.top_bearish.length > 0) {
    lines.push("");
    lines.push(`🔴 <b>Bearish Picks (${report.top_bearish.length})</b>`);
    for (const p of report.top_bearish.slice(0, 3)) {
      lines.push(
        `• <b>${escapeTelegramHtml(p.symbol)}</b> (${p.conviction.toUpperCase()}) — Entry ₹${p.entry_price.toFixed(2)} | Target -${p.target_pct}% | SL +${p.stop_loss_pct}%`
      );
    }
  }

  lines.push("");
  lines.push(`<i>Educational analysis only — always manage position sizing &amp; SL.</i>`);
  return lines.join("\n");
}

/**
 * Broadcasts finalized 7 PM IST Tomorrow's Picks to every user who enabled
 * `notify_next_day` on their personal linked Telegram chat.
 */
export async function broadcastNextDayPicksToTelegram(report: AINextDayReport): Promise<number> {
  if (!isTelegramConfigured()) return 0;
  if (report.top_bullish.length === 0 && report.top_bearish.length === 0) return 0;

  await ensureTelegramTables();
  const subscribers = await all<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE enabled = 1 AND notify_next_day = 1 AND chat_id IS NOT NULL"
  );
  if (!subscribers.length) return 0;

  const html = formatNextDayPicksTelegramHtml(report);
  const eventKey = `ndp_locked:${report.target_date}:${report.scope || "all_nse"}`;
  let sent = 0;

  for (const sub of subscribers) {
    const ok = await sendTelegramAlertToUser(sub.user_id, "next_day", eventKey, html);
    if (ok) sent++;
  }
  return sent;
}

export async function getActiveTelegramSubscribers(): Promise<UserTelegramRow[]> {
  await ensureTelegramTables();
  return all<UserTelegramRow>(
    "SELECT * FROM user_telegram WHERE enabled = 1 AND chat_id IS NOT NULL"
  );
}

/**
 * Processes an incoming Telegram Update (either via webhook or getUpdates polling).
 */
export async function handleTelegramUpdate(update: any): Promise<{ handled: boolean; action?: string }> {
  const msg = update?.message || update?.edited_message;
  if (!msg?.chat?.id || typeof msg.text !== "string") return { handled: false };

  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const username = msg.from?.username ? String(msg.from.username) : null;
  const firstName = msg.from?.first_name ? String(msg.from.first_name) : null;

  await ensureTelegramTables();

  if (text.startsWith("/start")) {
    const parts = text.split(/\s+/);
    const code = parts[1]?.trim();
    if (!code) {
      const existing = await one<UserTelegramRow>(
        "SELECT * FROM user_telegram WHERE chat_id = ?",
        [chatId]
      );
      if (existing) {
        await sendTelegramToChat(
          chatId,
          `✅ Already connected to <b>${escapeTelegramHtml(existing.user_id)}</b>.\nCommands: /status · /picks · /unlink`
        );
      } else {
        await sendTelegramToChat(
          chatId,
          `👋 Welcome to <b>Stock Advisor Bot</b>!\n\nOpen <b>Alerts</b> in the app and click <b>Connect Telegram</b> to get your personal link code (1 account = 1 Telegram).`
        );
      }
      return { handled: true, action: "start_info" };
    }

    const res = await completeTelegramLinkByCode(code, chatId, { username, firstName });
    if (res.ok) {
      await sendTelegramToChat(
        chatId,
        `✅ <b>Connected!</b>\nYour Telegram is now exclusively linked to <b>${escapeTelegramHtml(res.userId)}</b>.\n\nYou will only receive alerts for <b>your</b> portfolio, watchlist, and subscribed market picks.\n\nCommands: /status · /picks · /unlink`
      );
      return { handled: true, action: "linked" };
    }
    if (res.reason === "chat_already_linked") {
      await sendTelegramToChat(
        chatId,
        `⚠️ This Telegram is already linked to <b>${escapeTelegramHtml(res.linkedEmail || "another account")}</b>.\nStrict rule: <b>1 account = 1 Telegram</b>. Send /unlink first if you want to connect a different account.`
      );
      return { handled: true, action: "chat_already_linked" };
    }
    await sendTelegramToChat(
      chatId,
      `❌ Invalid or expired link code. Please click <b>Connect Telegram</b> in Stock Advisor to generate a fresh code.`
    );
    return { handled: true, action: "invalid_code" };
  }

  if (text === "/status") {
    const row = await one<UserTelegramRow>(
      "SELECT * FROM user_telegram WHERE chat_id = ?",
      [chatId]
    );
    if (!row) {
      await sendTelegramToChat(
        chatId,
        `ℹ️ This Telegram is not linked to any Stock Advisor account yet. Open <b>Alerts</b> in the web app to link your account.`
      );
    } else {
      await sendTelegramToChat(
        chatId,
        `🔗 Linked account: <b>${escapeTelegramHtml(row.user_id)}</b>\nAlerts enabled: <b>${row.enabled === 1 ? "Yes" : "Paused"}</b>\n• Portfolio &amp; Watchlist: <b>${row.notify_portfolio === 1 ? "ON" : "OFF"}</b>\n• Next-Day 7 PM Picks: <b>${row.notify_next_day === 1 ? "ON" : "OFF"}</b>`
      );
    }
    return { handled: true, action: "status" };
  }

  if (text === "/unlink") {
    const removedUser = await unlinkTelegramByChatId(chatId);
    if (removedUser) {
      await sendTelegramToChat(
        chatId,
        `🔌 Unlinked from <b>${escapeTelegramHtml(removedUser)}</b>. You will no longer receive alerts here.`
      );
    } else {
      await sendTelegramToChat(chatId, `ℹ️ This Telegram was not linked to any account.`);
    }
    return { handled: true, action: "unlinked" };
  }

  if (text === "/picks") {
    const row = await one<UserTelegramRow>(
      "SELECT * FROM user_telegram WHERE chat_id = ?",
      [chatId]
    );
    if (!row) {
      await sendTelegramToChat(
        chatId,
        `🔒 Link your approved Stock Advisor account first from the <b>Alerts</b> page to use /picks.`
      );
      return { handled: true, action: "unlinked_picks" };
    }
    const { getLatestLockedReport } = await import("./next-day-picks/tracker");
    const latest = await getLatestLockedReport("all_nse");
    if (!latest?.report) {
      await sendTelegramToChat(chatId, `ℹ️ No locked Tomorrow's Picks report is available yet.`);
    } else {
      await sendTelegramToChat(chatId, formatNextDayPicksTelegramHtml(latest.report));
    }
    return { handled: true, action: "picks" };
  }

  return { handled: false };
}

/**
 * Polls Telegram `getUpdates` so localhost / environments without a public webhook
 * can verify `/start <CODE>` automatically when the user taps Start in Telegram.
 */
export async function pollAndVerifyTelegramLink(userId: string): Promise<{
  status: TelegramLinkStatus;
  verifiedNow: boolean;
  note?: string;
}> {
  const before = await getTelegramStatusForUser(userId);
  if (before.linked) return { status: before, verifiedNow: false };

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return { status: before, verifiedNow: false, note: "TELEGRAM_BOT_TOKEN not configured" };
  }

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/getUpdates?limit=40&allowed_updates=${encodeURIComponent(JSON.stringify(["message"]))}`,
      { cache: "no-store", signal: AbortSignal.timeout(7000) }
    );
    if (res.status === 409) {
      // Webhook is active on production domain; check status again cleanly
      const refreshed = await getTelegramStatusForUser(userId);
      return {
        status: refreshed,
        verifiedNow: refreshed.linked,
        note: "Production webhook is active — once you tap Start in Telegram, click Refresh Status.",
      };
    }
    if (!res.ok) {
      return { status: before, verifiedNow: false, note: `Telegram API error (${res.status})` };
    }
    const json = await res.json();
    const updates: any[] = Array.isArray(json?.result) ? json.result : [];
    for (const upd of updates) {
      await handleTelegramUpdate(upd);
    }
    const after = await getTelegramStatusForUser(userId);
    return {
      status: after,
      verifiedNow: !before.linked && after.linked,
      ...(after.linked
        ? {}
        : { note: "Haven't received /start with your code yet — open the bot in Telegram and tap Start." }),
    };
  } catch (e: any) {
    return { status: before, verifiedNow: false, note: e?.message || "Failed to poll Telegram" };
  }
}
