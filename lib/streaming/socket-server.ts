import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "http";
import type { Server as HTTPServer } from "http";

// ── Message Types ─────────────────────────────────────────────────────

export interface PriceUpdate {
  type: "price_update";
  ticker: string;
  price: number;
  change_pct: number;
  volume: number;
  timestamp: number;
}

export interface StreamAlert {
  type: "alert";
  ticker: string;
  alertType: string;
  priority: "critical" | "high" | "medium" | "low";
  title: string;
  message: string;
  timestamp: number;
}

interface SubscribeMsg {
  type: "subscribe";
  tickers: string[];
}

interface UnsubscribeMsg {
  type: "unsubscribe";
  tickers: string[];
}

type ClientMessage = SubscribeMsg | UnsubscribeMsg | { type: string };

interface ClientMeta {
  ws: WebSocket;
  tickers: Set<string>;
  connectedAt: number;
}

// ── Server ────────────────────────────────────────────────────────────

export class StreamingServer {
  private wss: WebSocketServer;
  private clients = new Map<WebSocket, ClientMeta>();
  private alertCooldowns = new Map<string, number>();

  constructor(server: HTTPServer) {
    this.wss = new WebSocketServer({ server, path: "/ws" });

    this.wss.on("connection", (ws: WebSocket, _req: IncomingMessage) => {
      const meta: ClientMeta = { ws, tickers: new Set(), connectedAt: Date.now() };
      this.clients.set(ws, meta);

      ws.on("message", (raw) => {
        try {
          const msg: ClientMessage = JSON.parse(raw.toString());
          this.handleMessage(ws, msg);
        } catch {}
      });

      ws.on("close", () => this.clients.delete(ws));
      ws.on("error", () => this.clients.delete(ws));

      ws.send(JSON.stringify({ type: "connected", timestamp: Date.now() }));
    });
  }

  private handleMessage(ws: WebSocket, msg: ClientMessage) {
    const meta = this.clients.get(ws);
    if (!meta) return;

    switch (msg.type) {
      case "subscribe": {
        const m = msg as SubscribeMsg;
        for (const t of m.tickers) meta.tickers.add(t.toUpperCase());
        ws.send(JSON.stringify({ type: "subscription_confirmed", tickers: [...meta.tickers] }));
        break;
      }
      case "unsubscribe": {
        const m = msg as UnsubscribeMsg;
        for (const t of m.tickers) meta.tickers.delete(t.toUpperCase());
        ws.send(JSON.stringify({ type: "subscription_confirmed", tickers: [...meta.tickers] }));
        break;
      }
    }
  }

  broadcastPriceUpdate(update: PriceUpdate) {
    const ticker = update.ticker.toUpperCase();
    const payload = JSON.stringify(update);
    for (const [, meta] of this.clients) {
      if (meta.tickers.has(ticker) && meta.ws.readyState === WebSocket.OPEN) {
        meta.ws.send(payload);
      }
    }
  }

  broadcastAlert(alert: StreamAlert, cooldownMs = 60_000) {
    const key = `${alert.ticker}:${alert.alertType}`;
    const last = this.alertCooldowns.get(key) || 0;
    if (Date.now() - last < cooldownMs) return;
    this.alertCooldowns.set(key, Date.now());

    const payload = JSON.stringify(alert);
    for (const [, meta] of this.clients) {
      if (meta.ws.readyState === WebSocket.OPEN) {
        meta.ws.send(payload);
      }
    }
  }

  getActiveTickers(): string[] {
    const tickers = new Set<string>();
    for (const [, meta] of this.clients) {
      for (const t of meta.tickers) tickers.add(t);
    }
    return [...tickers];
  }

  getMetrics() {
    return {
      connections: this.clients.size,
      activeTickers: this.getActiveTickers().length,
    };
  }

  close() {
    this.wss.close();
  }
}
