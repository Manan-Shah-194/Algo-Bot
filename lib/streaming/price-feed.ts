import { getProvider } from "@/lib/data-providers";
import { getStreamingServer } from "./server-instance";

const MIN_CHANGE_PCT = 0.1;

class PriceFeedService {
  private interval: ReturnType<typeof setInterval> | null = null;
  private tickers = new Set<string>();
  private lastPrices = new Map<string, number>();

  subscribe(ticker: string) {
    this.tickers.add(ticker.toUpperCase());
  }

  unsubscribe(ticker: string) {
    this.tickers.delete(ticker.toUpperCase());
    this.lastPrices.delete(ticker.toUpperCase());
  }

  subscribeMany(tickers: string[]) {
    for (const t of tickers) this.subscribe(t);
  }

  start(intervalMs = 10_000) {
    if (this.interval) return;
    this.interval = setInterval(() => this.tick(), intervalMs);
    this.tick();
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private async tick() {
    const server = getStreamingServer();
    if (!server) return;

    const activeTickers = [...this.tickers];
    if (activeTickers.length === 0) return;

    const provider = getProvider();

    const results = await Promise.allSettled(
      activeTickers.map((t) => provider.getQuote(t))
    );

    for (let i = 0; i < activeTickers.length; i++) {
      const result = results[i];
      if (result.status !== "fulfilled") continue;

      const quote = result.value;
      const ticker = activeTickers[i];
      const lastPrice = this.lastPrices.get(ticker);

      if (lastPrice != null) {
        const changePct = Math.abs((quote.ltp - lastPrice) / lastPrice) * 100;
        if (changePct < MIN_CHANGE_PCT) continue;
      }

      this.lastPrices.set(ticker, quote.ltp);

      server.broadcastPriceUpdate({
        type: "price_update",
        ticker,
        price: quote.ltp,
        change_pct: quote.change_pct ?? 0,
        volume: quote.volume ?? 0,
        timestamp: Date.now(),
      });
    }
  }
}

let _instance: PriceFeedService | null = null;

export function getPriceFeedService(): PriceFeedService {
  if (!_instance) _instance = new PriceFeedService();
  return _instance;
}
