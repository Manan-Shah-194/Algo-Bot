"use client";

import { useCallback, useEffect, useState } from "react";
import type { TelegramLinkStatus } from "@/lib/telegram";

export default function TelegramSettingsCard() {
  const [status, setStatus] = useState<TelegramLinkStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/telegram/link");
      if (res.ok) {
        setStatus(await res.json());
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Auto-poll every 3.5s while a link code is pending so tapping Start in Telegram connects smoothly
  useEffect(() => {
    if (!status || status.linked || !status.pendingCode) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/telegram/link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "verify" }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.status?.linked) {
            setStatus(data.status);
            setMsg("Telegram linked successfully!");
            setErr(null);
          }
        }
      } catch {
        // ignore transient poll errors
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [status?.linked, status?.pendingCode]);

  async function generateCode() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate link code");
      setStatus(data);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function verifyNow() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setStatus(data.status);
      if (data.status?.linked) {
        setMsg("Connected! Your personal Telegram alerts are now active.");
      } else if (data.note) {
        setErr(data.note);
      }
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send test alert");
      setMsg("Test message sent to your Telegram!");
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function updatePref(patch: { enabled?: boolean; notifyPortfolio?: boolean; notifyNextDay?: boolean }) {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/link", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setStatus(await res.json());
      }
    } catch {
      setErr("Failed to update Telegram preferences");
    }
  }

  async function unlink() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/link", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to disconnect Telegram");
      setStatus(await res.json());
      setMsg("Telegram disconnected from your account.");
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  if (loading || !status) {
    return (
      <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5 text-xs text-slate-400">
        Loading personal Telegram settings…
      </div>
    );
  }

  return (
    <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-navy-950 dark:text-white">
              Personal Telegram Alerts
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                status.linked
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-slate-500/20 text-slate-400 border border-slate-500/30"
              }`}
            >
              {status.linked ? "Connected" : "Not Connected"}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Strict <strong>1 Account = 1 Telegram</strong> rule — alerts for{" "}
            <strong className="text-slate-200">{status.userId}</strong> go exclusively to your own Telegram chat.
          </p>
        </div>

        {status.linked && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={sendTest}
              className="px-3 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold disabled:opacity-50"
            >
              Send Test Message
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={unlink}
              className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-semibold disabled:opacity-50"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {msg}
        </div>
      )}
      {err && (
        <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
          {err}
        </div>
      )}

      {!status.configured ? (
        <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 space-y-1.5">
          <div className="font-semibold">Admin Bot Setup Needed (One-Time)</div>
          <p className="text-amber-200/80">
            1. Open <strong>@BotFather</strong> on Telegram → send <code>/newbot</code> and copy the bot token.
            <br />
            2. Add <code>TELEGRAM_BOT_TOKEN=your_token</code> to <code>.env.local</code> (and Vercel Env Vars) and restart the server.
            <br />
            3. After that, you, your Dad, and any approved user can connect their own Telegram here with 1 click.
          </p>
        </div>
      ) : !status.linked ? (
        <div className="p-4 rounded-xl bg-navy-900/70 border border-navy-700 space-y-3">
          {!status.pendingCode ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                Link your Telegram in 10 seconds — no Chat ID needed. Each user connects their own Telegram separately.
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={generateCode}
                className="px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold disabled:opacity-50"
              >
                {busy ? "Generating…" : "Connect Telegram"}
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="text-slate-200 font-medium">
                Step 1: Open the bot in Telegram and tap <strong>Start</strong> (or send{" "}
                <code className="px-1.5 py-0.5 rounded bg-navy-800 text-gold-400">
                  /start {status.pendingCode}
                </code>
                ):
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {status.deepLink && (
                  <a
                    href={status.deepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-navy-950 font-bold transition-colors"
                  >
                    Open {status.botUsername ? `@${status.botUsername}` : "Bot"} in Telegram ↗
                  </a>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={verifyNow}
                  className="px-3.5 py-2 rounded-lg bg-navy-700 hover:bg-navy-600 text-white font-semibold disabled:opacity-50"
                >
                  {busy ? "Checking…" : "I've Tapped Start — Verify"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={generateCode}
                  className="px-3 py-2 rounded-lg text-slate-400 hover:text-white"
                >
                  New Code
                </button>
              </div>
              <div className="text-[11px] text-slate-500">
                Waiting automatically for <code>/start {status.pendingCode}</code>… Code valid for 30 minutes.
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-xs text-slate-300 flex flex-wrap gap-4 bg-navy-900/60 p-3 rounded-lg border border-navy-700/80">
            <span>
              Linked Telegram:{" "}
              <strong className="text-white">
                {status.telegramFirstName || "User"}
                {status.telegramUsername ? ` (@${status.telegramUsername})` : ""}
              </strong>
            </span>
            <span className="text-slate-400">
              Telegram commands: <code>/status</code> · <code>/picks</code> · <code>/unlink</code>
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-navy-900/50 border border-navy-700/70 cursor-pointer">
              <input
                type="checkbox"
                checked={status.enabled}
                onChange={(e) => updatePref({ enabled: e.target.checked })}
                className="accent-gold-500"
              />
              <div>
                <div className="font-semibold text-slate-200">Telegram Active</div>
                <div className="text-[11px] text-slate-400">Master pause/resume</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-navy-900/50 border border-navy-700/70 cursor-pointer">
              <input
                type="checkbox"
                checked={status.notifyPortfolio}
                onChange={(e) => updatePref({ notifyPortfolio: e.target.checked })}
                className="accent-gold-500"
              />
              <div>
                <div className="font-semibold text-slate-200">My Holdings &amp; Watchlist</div>
                <div className="text-[11px] text-slate-400">Only YOUR portfolio stocks</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-navy-900/50 border border-navy-700/70 cursor-pointer">
              <input
                type="checkbox"
                checked={status.notifyNextDay}
                onChange={(e) => updatePref({ notifyNextDay: e.target.checked })}
                className="accent-gold-500"
              />
              <div>
                <div className="font-semibold text-slate-200">7 PM Picks &amp; Target/SL Hits</div>
                <div className="text-[11px] text-slate-400">Tomorrow&apos;s locked calls</div>
              </div>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
