import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: [
      "tests/indicators.test.ts",
      "tests/performance-metrics.test.ts",
      "tests/guards.test.ts",
      "tests/calibration.test.ts",
      "tests/cache.test.ts",
      "tests/format.test.ts",
      "tests/trade-setup.test.ts",
      "tests/trade-plan.test.ts",
      "tests/exit-review.test.ts",
      "tests/fundamentals.test.ts",
      "tests/phase23-streaming.test.ts",
      "tests/sentiment.test.ts",
      "tests/next-day-picks.test.ts",
      "tests/phase3-swing-short.test.ts",
      "tests/phase4-navigation.test.ts",
      "tests/long-term-radar.test.ts",
      "tests/ma-scanner.test.ts",
      "tests/telegram.test.ts",
      "tests/ongoing-momentum.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
