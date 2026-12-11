"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useCallback } from "react";
import { useSession } from "next-auth/react";

export interface AppNotificationEvent {
  id: string;
  type: "buy_signal" | "sell_signal" | "stop_loss" | "target_hit" | "signal_change" | "scan_complete";
  priority: "critical" | "high" | "medium" | "low";
  ticker: string;
  title: string;
  message: string;
  action?: string;
  href?: string;
  timestamp: string;
}

interface Toast {
  id: string;
  title: string;
  message: string;
  type: "buy" | "sell" | "warning" | "info";
  ticker: string;
  href: string;
  timestamp: number;
}

const CHECK_INTERVAL = 10 * 60 * 1000; // 10 minutes
const TOAST_DURATION = 9000;
const SEEN_STORAGE_KEY = "stock_advisor_seen_notifs_v1";
const MAX_SEEN = 200;

export const APP_NOTIFY_EVENT = "stock-advisor:notify";
export const ALERTS_UPDATED_EVENT = "stock-advisor:alerts-updated";
export const TRIGGER_NOTIFY_CHECK_EVENT = "stock-advisor:trigger-notify-check";

export function emitAppNotification(notification: AppNotificationEvent): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(APP_NOTIFY_EVENT, { detail: notification }));
}

function loadSeenIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.slice(-MAX_SEEN)) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...ids].slice(-MAX_SEEN)));
  } catch {}
}

export default function NotificationMonitor() {
  const { data: session, status } = useSession();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [permissionState, setPermissionState] = useState<NotificationPermission>("default");
  const seenIds = useRef<Set<string>>(new Set());
  const intervalRef = useRef<ReturnType<typeof setInterval>>();

  const isApproved = status === "authenticated" && (session?.user as any)?.approved;

  useEffect(() => {
    seenIds.current = loadSeenIds();
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermissionState(Notification.permission);
    }
  }, []);

  const requestPermission = useCallback(async () => {
    if ("Notification" in window && Notification.permission === "default") {
      const result = await Notification.requestPermission();
      setPermissionState(result);
    }
  }, []);

  const sendBrowserNotification = useCallback((title: string, body: string, href: string, tag: string) => {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      const n = new Notification(title, {
        body,
        icon: "/icon.png",
        badge: "/icon.png",
        tag,
      });
      n.onclick = () => {
        window.focus();
        window.location.href = href;
        n.close();
      };
    }
  }, []);

  const addToast = useCallback((notification: AppNotificationEvent) => {
    const typeMap: Record<string, Toast["type"]> = {
      buy_signal: "buy",
      sell_signal: "sell",
      stop_loss: "warning",
      target_hit: "info",
      signal_change: "warning",
      scan_complete: "info",
    };

    const href = notification.href || `/stock/${encodeURIComponent(notification.ticker)}`;
    const toast: Toast = {
      id: notification.id,
      title: notification.title,
      message: notification.message,
      type: typeMap[notification.type] || "info",
      ticker: notification.ticker,
      href,
      timestamp: Date.now(),
    };

    setToasts(prev => [toast, ...prev.filter(t => t.id !== toast.id)].slice(0, 5));
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== toast.id));
    }, TOAST_DURATION);
  }, []);

  const deliverNotification = useCallback((n: AppNotificationEvent, skipSeenCheck = false) => {
    if (!skipSeenCheck && seenIds.current.has(n.id)) return;
    seenIds.current.add(n.id);
    saveSeenIds(seenIds.current);

    const href = n.href || `/stock/${encodeURIComponent(n.ticker)}`;
    if (
      n.priority === "critical" ||
      n.priority === "high" ||
      n.type === "scan_complete" ||
      n.type === "buy_signal"
    ) {
      sendBrowserNotification(n.title, n.message, href, n.id);
    }
    addToast(n);
  }, [addToast, sendBrowserNotification]);

  const checkNotifications = useCallback(async () => {
    if (!isApproved) return;
    try {
      const res = await fetch("/api/notify/check");
      if (!res.ok) return;

      const data = await res.json();
      const notifications: AppNotificationEvent[] = data.notifications || [];
      let deliveredAny = false;

      for (const n of notifications) {
        if (!seenIds.current.has(n.id)) {
          deliverNotification(n);
          deliveredAny = true;
        }
      }
      if (deliveredAny && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(ALERTS_UPDATED_EVENT));
      }
    } catch {}
  }, [isApproved, deliverNotification]);

  // Listen for instant in-app events (e.g. background Swing/Short scan completion or manual trigger)
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<AppNotificationEvent>).detail;
      if (detail) deliverNotification(detail, detail.type === "scan_complete");
    };
    const triggerHandler = () => {
      checkNotifications();
    };
    window.addEventListener(APP_NOTIFY_EVENT, handler);
    window.addEventListener(TRIGGER_NOTIFY_CHECK_EVENT, triggerHandler);
    return () => {
      window.removeEventListener(APP_NOTIFY_EVENT, handler);
      window.removeEventListener(TRIGGER_NOTIFY_CHECK_EVENT, triggerHandler);
    };
  }, [deliverNotification, checkNotifications]);

  useEffect(() => {
    if (isApproved && permissionState === "default") {
      const timer = setTimeout(requestPermission, 4000);
      return () => clearTimeout(timer);
    }
  }, [isApproved, permissionState, requestPermission]);

  useEffect(() => {
    if (!isApproved) return;
    const initialTimer = setTimeout(checkNotifications, 4_000);
    intervalRef.current = setInterval(checkNotifications, CHECK_INTERVAL);
    return () => {
      clearTimeout(initialTimer);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isApproved, checkNotifications]);

  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const toastColors: Record<Toast["type"], string> = {
    buy: "border-l-emerald-500 bg-emerald-500/5",
    sell: "border-l-red-500 bg-red-500/5",
    warning: "border-l-amber-500 bg-amber-500/5",
    info: "border-l-accent-500 bg-accent-500/5",
  };

  const toastIcons: Record<Toast["type"], string> = {
    buy: "M5 10l7-7m0 0l7 7m-7-7v18",
    sell: "M19 14l-7 7m0 0l-7-7m7 7V3",
    warning: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
    info: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  };

  const toastIconColors: Record<Toast["type"], string> = {
    buy: "text-emerald-500",
    sell: "text-red-500",
    warning: "text-amber-500",
    info: "text-accent-500",
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[100] space-y-2 w-80 max-w-[calc(100vw-2rem)]">
      {toasts.map(toast => (
        <div
          key={toast.id}
          className={`border-l-4 rounded-lg p-4 shadow-lg border border-slate-200 dark:border-navy-600 bg-white dark:bg-navy-900 ${toastColors[toast.type]} animate-slide-in`}
        >
          <div className="flex items-start gap-3">
            <svg className={`w-5 h-5 shrink-0 mt-0.5 ${toastIconColors[toast.type]}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={toastIcons[toast.type]} />
            </svg>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={toast.href}
                  onClick={() => dismissToast(toast.id)}
                  className="text-sm font-semibold text-navy-950 dark:text-slate-100 hover:text-accent-500 transition-colors"
                >
                  {toast.title}
                </Link>
                <button
                  onClick={() => dismissToast(toast.id)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">{toast.message}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
