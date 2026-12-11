import { createServer } from "http";
import next from "next";
import { initStreamingServer } from "./lib/streaming/server-instance";
import { getPriceFeedService } from "./lib/streaming/price-feed";
import { startNextDayScheduler } from "./lib/next-day-picks/scheduler";

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res));

  const streamingEnabled = process.env.NODE_ENV !== "development" || process.env.ENABLE_DEV_STREAMING === "true";
  if (streamingEnabled) initStreamingServer(server);

  const feed = getPriceFeedService();
  feed.start(10_000);
  console.log("[streaming] Price feed started (10s interval)");

  startNextDayScheduler();
  console.log("[next-day-scheduler] 7:00 PM IST auto-scan scheduler active");

  server.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
