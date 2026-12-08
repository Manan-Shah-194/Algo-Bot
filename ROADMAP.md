# Stock Advisor — Master Execution Roadmap

Complete phase-wise plan to make **Stock Advisor** a 100% functional, accurate Indian-market research, prediction, and trading desk.

---

## Phase 1: Foundation — LLM Routing, News Sentiment & Test Types
- **Fix**:
  - `lib/chatbot/llm.ts`: Make Gemini model configurable via `GEMINI_MODEL` env var with automatic Gemini → Groq fallback and JSON-mode support.
  - `lib/sentiment.ts` & `lib/behavioral/diary-analysis.ts`: Route all LLM calls through `generateResponse()` in `lib/chatbot/llm.ts` instead of bypassing it with hardcoded direct `fetch` calls.
  - `lib/scoring.ts`: Log sentiment errors cleanly and add a keyword-based fallback scorer if both LLMs are offline so news sentiment never silently drops to 0% weight.
  - `tests/indicators.test.ts`, `tests/trade-plan.test.ts`, `tests/trade-setup.test.ts`: Fix the 3 TypeScript mock errors.
- **Verify**: `npx tsc --noEmit` (0 errors) and `npm run test` (all pass).

---

## Phase 2: Next-Day Movement Predictor (`lib/next-day-picks/` & `/next-day-picks`)
- **Fix & Upgrade**:
  - `lib/next-day-picks/scanner.ts`:
    - Fix the `medianVol` volume-surge bug to use each stock's own 20-day average volume from 6M OHLCV bars.
    - Integrate **Graph/Technical signals** (RSI, MACD, Bollinger squeeze/breakout, ATR%, chart patterns from `lib/patterns/pattern-detector.ts`, support/resistance proximity).
    - Integrate **News & Sentiment** (`lib/news.ts` + `lib/sentiment.ts`) and **Market Regime** (`lib/regime.ts`).
    - Add Indian market liquidity (min daily turnover) and circuit-limit / F&O flags.
  - `lib/next-day-picks/ai-picks.ts`: Pass news headlines/sentiment, chart patterns, technicals, and regime into `buildScanSummary()` and `SYSTEM_PROMPT`.
  - `lib/schema.ts` + `lib/next-day-picks/tracker.ts`: Persist daily predictions in Turso (`next_day_predictions`) and auto-grade them against next-day actual Open/High/Low/Close.
  - `app/next-day-picks/page.tsx`: Show News Catalysts, Graph/Chart Signals, and Live Accuracy Scorecard (Win Rate %, Avg Return, Total Graded).

---

## Phase 3: Fix Swing Analysis & Short Selling Accuracy
- **Swing (`lib/patterns/swing-scanner.ts` & `app/swing-analysis/page.tsx`)**:
  - Integrate Market Regime (`lib/regime.ts`) and News Sentiment (`lib/news.ts` + `lib/sentiment.ts`) into `setup_score` and warnings.
  - Separate **Confirmed Long Setups** and **Forming / Watchlist Setups** into distinct tabs.
  - Clearly label `<ChartPatterns />` (`app/stock/[symbol]/ChartPatterns.tsx`) as **Structural & Pattern Diagnostics** so bearish pattern warnings are not mistaken for short recommendations.
- **Short Selling (`lib/short-selling/index.ts` & `app/short-selling/page.tsx`)**:
  - Replace "already down 5% + oversold RSI < 30" chasing with resistance rejection, consolidation breakdown on rising volume, declining DMA structure, and negative news catalysts (penalize overextended `RSI < 28`).
  - Tag and filter **F&O-eligible stocks** (since positional shorting in India requires F&O).

---

## Phase 4: Trim Excess & Consolidate Pages (49 Pages → ~14-Page Desk)
- **Page Consolidations (`components/Navbar.tsx` + redirects)**:
  - Merge `/ai-assistant`, `/chat`, `/copilot`, `/multi-agent` → **`/ai-assistant`** (Unified AI Copilot with mode tabs).
  - Merge `/holdings`, `/portfolio-tracking`, `/analytics` → **`/portfolio-tracking`** (Portfolio Hub with tabs).
  - Merge `/portfolio-review`, `/exit-planning` → **`/exit-planning`** (Exit & Risk Review).
  - Merge `/discover`, `/screener`, `/opportunities`, `/ma-scanner`, `/strategy-builder` → **`/screener`** (Unified Screener, keeping Next-Day Picks, Swing Analysis, and Short Selling standalone).
  - Remove low-ROI clutter (`/research-notebook`, `/knowledge-base`, `/reports`, `/ipo`, `/behavioral-insights`, `/forecast`) from the primary sidebar.
- **Home Daily Action Center (`app/page.tsx`)**:
  - Surface **Portfolio Today** (day P&L, top mover, active SL/Target/Sell alerts), **Today's Signals** (top Next-Day Picks + Swing Setups + Market Regime), and **Quick Actions**.

---

## Phase 5: Alerts, Broker CSV Import & Paper-Trading / OpenAlgo Bridge
- **Alerts (`app/api/notify/check/route.ts` & `components/NotificationMonitor.tsx`)**:
  - Deduplicate alerts per `(user_id, ticker, type, date)` instead of `Date.now()` IDs.
  - Drive Stop-Loss / Target alerts from each stock's `thesis` `target_price` and `invalidation_price` instead of hardcoded `-15% / +30%`.
  - Fix `/icon-192.png` → `/icon.png`.
- **Broker CSV / Contract Note Import**:
  - Upload Zerodha Console / Groww / Upstox / CDSL CAS CSVs to auto-sync holdings, FIFO P&L, XIRR, and LTCG/STCG tax-harvesting boundaries.
- **Paper-Trading & OpenAlgo Execution Bridge (`lib/broker/`)**:
  - Paper Execution Engine modeling Indian brokerage, STT, stamp duty, GST, and slippage.
  - Optional OpenAlgo REST adapter (`OPENALGO_URL`, `OPENALGO_API_KEY`) for multi-broker live data and Sandbox/Live order execution with deterministic risk guardrails (max 1% risk/trade, daily max-loss kill switch, market-hours lock).

---

## Phase 6 (Final): Telegram Integration & Scheduled Daily Briefings
- **Per-User Notification Settings**: Store each user's Telegram chat ID and alert preferences in Turso (`notification_settings`).
- **Scheduled Briefings (`app/api/cron/digest/route.ts` + `vercel.json`)**:
  - **8:45 AM IST (Pre-Market)**: Market regime, index cues, holdings with upcoming earnings/dividends, watchlist triggers.
  - **3:45 PM IST (Post-Market / BTST)**: Portfolio day P&L, triggered thesis SL/Targets, top Next-Day Picks, and accuracy scorecard.
- **Real-Time Signal Push**: Instant Telegram alerts via `lib/telegram.ts` for high-conviction Next-Day/Swing/Short setups and portfolio SL/Target hits.
