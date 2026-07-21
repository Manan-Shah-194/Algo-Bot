/**
 * Optional Telegram push notifications. Set TELEGRAM_BOT_TOKEN and
 * TELEGRAM_CHAT_ID in .env.local to enable; otherwise every call is a silent
 * no-op so the app works fine without any Telegram setup. Never throws.
 */
export async function sendTelegram(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
    });
    if (!res.ok) console.error("telegram send failed:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("telegram send error:", e);
    return false;
  }
}
