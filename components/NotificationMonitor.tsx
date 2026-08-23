"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSession } from "next-auth/react";

interface Notification {
  id: string;
  type: "buy_signal" | "sell_signal" | "stop_loss" | "target_hit" | "signal_change";
  priority: "critical" | "high" | "medium" | "low";
  ticker: string;
  title: string;
  message: string;
  action: string;
  timestamp: string;
}

interface Toast {
  id: string;
  title: string;
  message: string;
  type: "buy" | "sell" | "warning" | "info";
  ticker: string;
  timestamp: number;
}

const CHECK_INTERVAL = 10 * 60 * 1000; // 10 minutes
const TOAST_DURATION = 8000;

export default function NotificationMonitor() {
  const { data: session, status } = useSession();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [permissionState, setPermissionState] = useState<NotificationPermission>("default");
  const seenIds = useRef(new Set<string>());
  const intervalRef = useRef<ReturnType<typeof setInterval>>();

  const isApproved = status === "authenticated" && (session?.user as any)?.approved;

  useEffect(() => {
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

  const sendBrowserNotification = useCallback((title: string, body: string, ticker: string) => {
    if ("Notification" in window && Notification.permission === "granted") {
      const n = new Notification(title, {
        body,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: ticker,
        requireInteraction: true,
      });
      n.onclick = () => {
        window.focus();
        window.location.href = `/stock/${encodeURIComponent(ticker)}`;
        n.close();
      };
    }
  }, []);

  const addToast = useCallback((notification: Notification) => {
    const typeMap: Record<string, Toast["type"]> = {
      buy_signal: "buy",
      sell_signal: "sell",
      stop_loss: "warning",
      target_hit: "info",
      signal_change: "warning",
    };

    const toast: Toast = {
      id: notification.id,
      title: notification.title,
      message: notification.message,
      type: typeMap[notification.type] || "info",
      ticker: notification.ticker,
      timestamp: Date.now(),
    };

    setToasts(prev => [toast, ...prev].slice(0, 5));
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== toast.id));
    }, TOAST_DURATION);
  }, []);

  const checkNotifications = useCallback(async () => {
    if (!isApproved) return;

    try {
      const res = await fetch("/api/notify/check");
      if (!res.ok) return;

      const data = await res.json();
      const notifications: Notification[] = data.notifications || [];

      for (const n of notifications) {
        if (seenIds.current.has(n.id)) continue;
        seenIds.current.add(n.id);

        // Browser push for critical/high
        if (n.priority === "critical" || n.priority === "high") {
          sendBrowserNotification(n.title, n.message, n.ticker);
        }

        // In-app toast for all
        addToast(n);
      }
    } catch {}
  }, [isApproved, sendBrowserNotification, addToast]);

  // Request notification permission on first approved login
  useEffect(() => {
    if (isApproved && permissionState === "default") {
      const timer = setTimeout(requestPermission, 3000);
      return () => clearTimeout(timer);
    }
  }, [isApproved, permissionState, requestPermission]);

  // Start periodic checking
  useEffect(() => {
    if (!isApproved) return;

    // Initial check after 30s (let the page load first)
    const initialTimer = setTimeout(checkNotifications, 30_000);

    // Then every 10 minutes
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
                <a
                  href={`/stock/${encodeURIComponent(toast.ticker)}`}
                  className="text-sm font-semibold text-navy-950 dark:text-slate-100 hover:text-accent-500 transition-colors"
                >
                  {toast.title}
                </a>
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
