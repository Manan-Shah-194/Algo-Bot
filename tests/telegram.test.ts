import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");

// In-memory store backing @/lib/db mocks for deterministic multi-user Telegram tests
const usersMap = new Map<string, any>();
const deliveryLog = new Set<string>();
const sentMessages: { chat_id: string; text: string }[] = [];

vi.mock("@/lib/db", () => ({
  run: vi.fn(async (sql: string, args: any[] = []) => {
    if (sql.includes("CREATE TABLE")) return { rowsAffected: 0 };
    if (sql.includes("INSERT INTO user_telegram (user_id, link_code")) {
      const [userId, code, expires] = args;
      const existing = usersMap.get(userId) ?? {
        user_id: userId,
        chat_id: null,
        telegram_username: null,
        telegram_first_name: null,
        notify_portfolio: 1,
        notify_next_day: 1,
        enabled: 1,
        linked_at: null,
      };
      usersMap.set(userId, { ...existing, link_code: code, link_expires_at: expires });
      return { rowsAffected: 1 };
    }
    if (sql.includes("UPDATE user_telegram SET") && sql.includes("chat_id = ?")) {
      const [chatId, username, firstName, userId] = args;
      const existing = usersMap.get(userId);
      if (existing) {
        usersMap.set(userId, {
          ...existing,
          chat_id: chatId,
          telegram_username: username,
          telegram_first_name: firstName,
          link_code: null,
          link_expires_at: null,
          enabled: 1,
        });
      }
      return { rowsAffected: 1 };
    }
    if (sql.includes("UPDATE user_telegram SET") && sql.includes("chat_id = NULL")) {
      const [userId] = args;
      const existing = usersMap.get(userId);
      if (existing) {
        usersMap.set(userId, { ...existing, chat_id: null, link_code: null, linked_at: null });
      }
      return { rowsAffected: 1 };
    }
    if (sql.includes("INSERT INTO user_telegram (user_id, enabled, notify_portfolio")) {
      const [userId, enabled, notifyPortfolio, notifyNextDay] = args;
      const existing = usersMap.get(userId) ?? { user_id: userId, chat_id: null };
      usersMap.set(userId, {
        ...existing,
        enabled,
        notify_portfolio: notifyPortfolio,
        notify_next_day: notifyNextDay,
      });
      return { rowsAffected: 1 };
    }
    if (sql.includes("INSERT OR IGNORE INTO telegram_delivery_log")) {
      const [userId, eventKey] = args;
      const key = `${userId}::${eventKey}`;
      if (deliveryLog.has(key)) return { rowsAffected: 0 };
      deliveryLog.add(key);
      return { rowsAffected: 1 };
    }
    if (sql.includes("DELETE FROM telegram_delivery_log")) {
      const [userId, eventKey] = args;
      deliveryLog.delete(`${userId}::${eventKey}`);
      return { rowsAffected: 1 };
    }
    return { rowsAffected: 0 };
  }),
  one: vi.fn(async (sql: string, args: any[] = []) => {
    if (sql.includes("FROM user_telegram WHERE user_id = ?")) {
      return usersMap.get(args[0]) ?? null;
    }
    if (sql.includes("FROM user_telegram WHERE UPPER(link_code) = ?")) {
      const code = String(args[0]).toUpperCase();
      for (const row of usersMap.values()) {
        if (String(row.link_code || "").toUpperCase() === code) return row;
      }
      return null;
    }
    if (sql.includes("FROM user_telegram WHERE chat_id = ?")) {
      const chatId = String(args[0]);
      for (const row of usersMap.values()) {
        if (row.chat_id === chatId) return row;
      }
      return null;
    }
    return null;
  }),
  all: vi.fn(async (sql: string) => {
    if (sql.includes("FROM user_telegram WHERE enabled = 1 AND notify_next_day = 1")) {
      return [...usersMap.values()].filter((r) => r.enabled === 1 && r.notify_next_day === 1 && r.chat_id);
    }
    if (sql.includes("FROM user_telegram WHERE enabled = 1 AND chat_id IS NOT NULL")) {
      return [...usersMap.values()].filter((r) => r.enabled === 1 && r.chat_id);
    }
    return [];
  }),
}));

import {
  buildTelegramDeepLink,
  completeTelegramLinkByCode,
  createTelegramLinkCode,
  escapeTelegramHtml,
  formatNextDayPicksTelegramHtml,
  sendTelegramAlertToUser,
  updateTelegramPreferences,
  broadcastNextDayPicksToTelegram,
} from "../lib/telegram";
import type { AINextDayReport } from "../lib/next-day-picks";

describe("Multi-User 1:1 Telegram Notifications", () => {
  beforeEach(() => {
    usersMap.clear();
    deliveryLog.clear();
    sentMessages.length = 0;
    process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME = "StockAdvisorTestBot";

    global.fetch = vi.fn(async (url: any, init: any) => {
      if (String(url).includes("/sendMessage")) {
        const payload = JSON.parse(init.body);
        sentMessages.push({ chat_id: String(payload.chat_id), text: String(payload.text) });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;
  });

  it("enforces 1 account = 1 Telegram chat and isolates alerts between User and Dad", async () => {
    const userStatus = await createTelegramLinkCode("son@gmail.com");
    const dadStatus = await createTelegramLinkCode("dad@gmail.com");

    expect(userStatus.pendingCode).toMatch(/^SA[A-Z0-9]{6}$/);
    expect(userStatus.deepLink).toBe(
      `https://t.me/StockAdvisorTestBot?start=${userStatus.pendingCode}`
    );

    const linkSon = await completeTelegramLinkByCode(userStatus.pendingCode!, "111111", {
      username: "son_tg",
      firstName: "Son",
    });
    expect(linkSon).toEqual({ ok: true, userId: "son@gmail.com" });

    // Dad accidentally using Son's already-linked chat ID cannot hijack Son's slot
    const hijackAttempt = await completeTelegramLinkByCode(dadStatus.pendingCode!, "111111", {
      username: "son_tg",
    });
    expect(hijackAttempt).toEqual({
      ok: false,
      reason: "chat_already_linked",
      linkedEmail: "son@gmail.com",
    });

    // Dad links his own separate Telegram chat ID cleanly
    const linkDad = await completeTelegramLinkByCode(dadStatus.pendingCode!, "222222", {
      username: "dad_tg",
      firstName: "Dad",
    });
    expect(linkDad).toEqual({ ok: true, userId: "dad@gmail.com" });

    // Alert strictly for Dad goes ONLY to Dad's chat 222222, never Son's 111111
    const okDad = await sendTelegramAlertToUser(
      "dad@gmail.com",
      "portfolio",
      "buy_wl:RELIANCE:2026-12-10",
      "BUY RELIANCE for Dad"
    );
    expect(okDad).toBe(true);
    expect(sentMessages).toEqual([{ chat_id: "222222", text: "BUY RELIANCE for Dad" }]);

    // Duplicate eventKey for the same user is suppressed
    const dupDad = await sendTelegramAlertToUser(
      "dad@gmail.com",
      "portfolio",
      "buy_wl:RELIANCE:2026-12-10",
      "BUY RELIANCE for Dad"
    );
    expect(dupDad).toBe(false);
    expect(sentMessages.length).toBe(1);

    // Dad disables Next-Day Picks -> 7 PM broadcast goes ONLY to Son, NOT Dad
    await updateTelegramPreferences("dad@gmail.com", { notifyNextDay: false });
    const mockReport: AINextDayReport = {
      scan_time: "2026-12-10T13:30:00Z",
      market_date: "2026-12-10",
      target_date: "2026-12-11",
      data_from_date: "2026-12-10",
      data_source: "nse",
      scope: "all_nse",
      market_outlook: "Bullish",
      market_breadth: { advances: 1400, declines: 900, unchanged: 100 },
      market_regime: { regime: "BULL", confidence: 82, trend_direction: "up", trend_strength: "strong", volatility_state: "normal", evidence: [] },
      top_sectors: [{ sector: "IT", stock_count: 10, advancing: 8, declining: 2, avg_change_pct: 1.8, avg_close_strength: 75, activity_score: 75, momentum_score: 80, direction: "bullish", expected_move_bias: "Bullish", top_movers: [], reasons: [] }],
      fii_dii_summary: "",
      total_scanned: 2945,
      top_bullish: [
        {
          symbol: "NYKAA",
          direction: "bullish",
          conviction: "high",
          entry_price: 185.5,
          expected_move_pct: { low: 1.2, mid: 2.5, high: 4.0 },
          entry_strategy: "Open hold",
          stop_loss_pct: 1.8,
          target_pct: 4.0,
          risk_reward: 2.2,
          reasoning: "Breakout",
          key_factors: [],
        },
      ],
      top_bearish: [],
      raw_bullish_count: 1,
      raw_bearish_count: 0,
      disclaimer: "",
    };
    const count = await broadcastNextDayPicksToTelegram(mockReport);
    expect(count).toBe(1);
    expect(sentMessages[1]!.chat_id).toBe("111111");
    expect(sentMessages[1]!.text).toContain("NYKAA");
  });

  it("formats HTML safely and wires Telegram settings UI, routes, and cron", () => {
    expect(escapeTelegramHtml("A & B <C>")).toBe("A &amp; B &lt;C&gt;");
    expect(buildTelegramDeepLink("MyBot", "SA123")).toBe("https://t.me/MyBot?start=SA123");

    const sampleHtml = formatNextDayPicksTelegramHtml({
      scan_time: "",
      market_date: "2026-12-10",
      target_date: "2026-12-11",
      data_from_date: "2026-12-10",
      market_outlook: "",
      market_breadth: { advances: 10, declines: 5, unchanged: 1 },
      market_regime: null,
      fii_dii_summary: "",
      total_scanned: 2945,
      top_bullish: [],
      top_bearish: [],
      raw_bullish_count: 0,
      raw_bearish_count: 0,
      disclaimer: "",
    });
    expect(sampleHtml).toContain("2026-12-11");

    expect(fs.existsSync(path.join(ROOT, "app/api/telegram/link/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "app/api/telegram/webhook/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "app/api/cron/telegram-alerts/route.ts"))).toBe(true);

    const alertsPage = fs.readFileSync(path.join(ROOT, "app/alerts/page.tsx"), "utf8");
    expect(alertsPage).toContain("TelegramSettingsCard");

    const cronRoute = fs.readFileSync(path.join(ROOT, "app/api/cron/next-day-picks/route.ts"), "utf8");
    expect(cronRoute).toContain("broadcastNextDayPicksToTelegram");

    const linkRoute = fs.readFileSync(path.join(ROOT, "app/api/telegram/link/route.ts"), "utf8");
    expect(linkRoute).toContain("ensureTelegramWebhookForOrigin");

    const middlewareSrc = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
    expect(middlewareSrc).toContain("/api/telegram/webhook");
    expect(middlewareSrc).toContain("/api/cron");
  });
});
