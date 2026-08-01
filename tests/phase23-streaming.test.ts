import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { MockWebSocket, MockWSServer } = vi.hoisted(() => {
  class MockWebSocket {
    static OPEN = 1;
    readyState = 1;
    sent: string[] = [];
    private _listeners = new Map<string, ((...args: unknown[]) => void)[]>();

    on(event: string, cb: (...args: unknown[]) => void) {
      const list = this._listeners.get(event) || [];
      list.push(cb);
      this._listeners.set(event, list);
    }

    send(data: string) { this.sent.push(data); }

    close() {
      this.readyState = 3;
      for (const cb of this._listeners.get("close") || []) cb();
    }

    simulateMessage(data: string) {
      for (const cb of this._listeners.get("message") || []) cb(Buffer.from(data));
    }
  }

  class MockWSServer {
    private _connCb: ((ws: InstanceType<typeof MockWebSocket>, req: unknown) => void) | null = null;
    on(event: string, cb: (...args: unknown[]) => void) {
      if (event === "connection") this._connCb = cb as never;
    }
    close() {}
    simulateConnection(): InstanceType<typeof MockWebSocket> {
      const ws = new MockWebSocket();
      this._connCb?.(ws, {});
      return ws;
    }
  }

  return { MockWebSocket, MockWSServer };
});

vi.mock("ws", () => ({
  WebSocketServer: class {
    constructor() {
      const wss = new MockWSServer();
      (globalThis as Record<string, unknown>).__mockWss = wss;
      return wss as never;
    }
  },
  WebSocket: MockWebSocket,
}));

import { StreamingServer, type PriceUpdate, type StreamAlert } from "../lib/streaming/socket-server";

function makeServer() {
  const server = new StreamingServer({} as never);
  const wss = (globalThis as Record<string, unknown>).__mockWss as InstanceType<typeof MockWSServer>;
  return { server, wss };
}

describe("StreamingServer", () => {
  let server: StreamingServer;
  let wss: InstanceType<typeof MockWSServer>;

  beforeEach(() => {
    ({ server, wss } = makeServer());
  });
  afterEach(() => server.close());

  it("sends connected message on new connection", () => {
    const ws = wss.simulateConnection();
    expect(ws.sent.length).toBe(1);
    expect(JSON.parse(ws.sent[0]).type).toBe("connected");
  });

  it("handles subscribe and unsubscribe", () => {
    const ws = wss.simulateConnection();
    ws.simulateMessage(JSON.stringify({ type: "subscribe", tickers: ["RELIANCE", "TCS"] }));
    const c1 = JSON.parse(ws.sent[ws.sent.length - 1]);
    expect(c1.type).toBe("subscription_confirmed");
    expect(c1.tickers).toContain("RELIANCE");
    expect(c1.tickers).toContain("TCS");

    ws.simulateMessage(JSON.stringify({ type: "unsubscribe", tickers: ["TCS"] }));
    expect(JSON.parse(ws.sent[ws.sent.length - 1]).tickers).toEqual(["RELIANCE"]);
  });

  it("broadcasts price updates only to subscribed clients", () => {
    const ws1 = wss.simulateConnection();
    const ws2 = wss.simulateConnection();
    ws1.simulateMessage(JSON.stringify({ type: "subscribe", tickers: ["INFY"] }));
    ws2.simulateMessage(JSON.stringify({ type: "subscribe", tickers: ["TCS"] }));

    server.broadcastPriceUpdate({
      type: "price_update", ticker: "INFY", price: 1500, change_pct: 1.2, volume: 100000, timestamp: Date.now(),
    });

    expect(ws1.sent.some((s) => JSON.parse(s).type === "price_update")).toBe(true);
    expect(ws2.sent.some((s) => JSON.parse(s).type === "price_update")).toBe(false);
  });

  it("enforces alert cooldown", () => {
    const ws = wss.simulateConnection();
    ws.simulateMessage(JSON.stringify({ type: "subscribe", tickers: ["HDFC"] }));

    const alert: StreamAlert = {
      type: "alert", ticker: "HDFC", alertType: "price_movement",
      priority: "high", title: "HDFC up 3%", message: "HDFC up 3%", timestamp: Date.now(),
    };

    server.broadcastAlert(alert, 60_000);
    expect(ws.sent.filter((s) => JSON.parse(s).type === "alert").length).toBe(1);

    server.broadcastAlert(alert, 60_000);
    expect(ws.sent.filter((s) => JSON.parse(s).type === "alert").length).toBe(1);
  });

  it("cleans up on disconnect", () => {
    const ws = wss.simulateConnection();
    ws.simulateMessage(JSON.stringify({ type: "subscribe", tickers: ["SBIN"] }));
    expect(server.getActiveTickers()).toContain("SBIN");
    ws.close();
    expect(server.getActiveTickers()).not.toContain("SBIN");
  });

  it("handles malformed JSON gracefully", () => {
    const ws = wss.simulateConnection();
    expect(() => ws.simulateMessage("not json {{{")).not.toThrow();
  });

  it("supports 100+ concurrent connections", () => {
    const clients: ReturnType<typeof wss.simulateConnection>[] = [];
    for (let i = 0; i < 110; i++) clients.push(wss.simulateConnection());
    expect(server.getMetrics().connections).toBe(110);

    clients[0].simulateMessage(JSON.stringify({ type: "subscribe", tickers: ["TEST"] }));
    server.broadcastPriceUpdate({
      type: "price_update", ticker: "TEST", price: 100, change_pct: 0, volume: 0, timestamp: Date.now(),
    });
    expect(clients[0].sent.filter((s) => JSON.parse(s).type === "price_update").length).toBe(1);
  });
});
