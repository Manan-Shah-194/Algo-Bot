import type { Server as HTTPServer } from "http";
import { StreamingServer } from "./socket-server";

let _server: StreamingServer | null = null;

export function initStreamingServer(httpServer: HTTPServer): StreamingServer {
  if (!_server) {
    _server = new StreamingServer(httpServer);
    console.log("[streaming] WebSocket server initialized on /ws");
  }
  return _server;
}

export function getStreamingServer(): StreamingServer | null {
  return _server;
}
