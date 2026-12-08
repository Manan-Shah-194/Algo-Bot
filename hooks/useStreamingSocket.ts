"use client";

import { useEffect, useRef, useCallback, useState } from "react";

export interface StreamMessage {
  type: string;
  ticker?: string;
  [key: string]: unknown;
}

interface UseStreamingSocketOptions {
  tickers: string[];
  onMessage?: (msg: StreamMessage) => void;
  enabled?: boolean;
}

export function useStreamingSocket({
  tickers,
  onMessage,
  enabled = true,
}: UseStreamingSocketOptions) {
  const devStreamingEnabled = process.env.NEXT_PUBLIC_ENABLE_DEV_STREAMING === "true";
  const canStream = enabled && (process.env.NODE_ENV !== "development" || devStreamingEnabled);
  const wsRef = useRef<WebSocket | null>(null);
  const retriesRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const onMessageRef = useRef(onMessage);
  const [connected, setConnected] = useState(false);

  onMessageRef.current = onMessage;

  const connect = useCallback(() => {
    if (!canStream) return;

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws`;

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      retriesRef.current = 0;
      if (tickers.length > 0) {
        ws.send(JSON.stringify({ type: "subscribe", tickers }));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg: StreamMessage = JSON.parse(ev.data);
        onMessageRef.current?.(msg);
      } catch {}
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      if (retriesRef.current < 5) {
        const delay = Math.min(1000 * 2 ** retriesRef.current, 30_000);
        retriesRef.current++;
        timerRef.current = setTimeout(connect, delay);
      }
    };

    ws.onerror = () => ws.close();
  }, [canStream, tickers]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(timerRef.current);
      retriesRef.current = 5;
      wsRef.current?.close();
    };
  }, [connect]);

  const subscribe = useCallback((newTickers: string[]) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "subscribe", tickers: newTickers }));
    }
  }, []);

  const unsubscribe = useCallback((removeTickers: string[]) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "unsubscribe", tickers: removeTickers }));
    }
  }, []);

  return { connected, subscribe, unsubscribe };
}
