# Algo Bot Stock Advisor — Architecture

## Purpose

A personal stock-holdings analysis and advisory tool focused on Indian markets
(NSE/BSE). Analyzes five factors — technical, fundamental, valuation, sentiment,
and risk — to produce horizon-aware Buy/Hold/Sell recommendations (Short/Medium/
Long term) with confidence scores. Tracks transactions with FIFO accounting,
computes XIRR and portfolio risk metrics, fires price/indicator alerts, and
provides AI-powered research and analysis through conversational interfaces.

**This is NOT an auto-trading bot.** It never places orders or connects to a
broker. It is advisory only — the user reads the recommendation and acts on it
manually.

## Complete Feature Inventory (DO NOT suggest these as new features — they already exist)

1. **5-Factor Scoring Engine** — Technical, Fundamental, Valuation, Sentiment, Risk scoring (0-100) with horizon-aware weights (Short/Medium/Long)
2. **Buy/Hold/Sell Recommendations** — Per-stock with confidence, reasoning, 3 horizons
3. **Entry Plan Engine** — 5 readiness levels, 10 signal categories, entry zones, accumulation milestones
4. **Exit Plan Engine** — Urgency classification (EXIT_NOW → ACCUMULATE), loss tolerance dampening, stop/target levels
5. **Exit Review** — Post-exit analysis with 9 evidence groups, trend classification, thesis invalidation
6. **Trade Plan Generator** — Entry zone, stop loss, targets, R:R ratio, horizon
7. **Trade Setup Builder** — Structured trade setup from technical intelligence
8. **Entry Readiness Scoring** — 10-factor weighted entry score
9. **Opportunity Scanner** — Two-stage discovery with 10 classification categories
10. **Stock Discovery Engine** — Unified scoring: recommendation 40% + opportunity 30% + entry readiness 30%
11. **Short Selling Scanner** — 11 bearish signals, 3 urgency levels (Flash/Candidate/Watch), nested filters
12. **NL Stock Screener** — Natural language stock screening with parsed filters
13. **Portfolio Holdings Tracking** — FIFO accounting, XIRR, P&L, legacy holdings migration
14. **Portfolio Analytics** — XIRR, Sharpe, Sortino, max drawdown, beta, alpha, sector allocation
15. **Portfolio Health Scores** — Weighted: recommendation 0.4 + trend 0.3 + fundamental 0.2 + sentiment 0.1
16. **Portfolio Snapshots** — Daily persistence with NIFTY benchmark
17. **Watchlist Management** — Folders, metadata, tags, priority, target prices
18. **Portfolio Rebalancing** — Optimizer with explainer
19. **Monte Carlo Forecasting** — Price forecasting via simulation
20. **Risk Simulator** — 8 preset stress scenarios, sector sensitivity matrices
21. **Correlation Matrix** — Pearson correlations, risk clusters, rolling 30/60/90d, diversification score
22. **Backtesting Engine** — Look-ahead-free signals, score buckets, regime-segmented stats, walk-forward calibration
23. **AI Chatbot** — 15 intents, context-builder, 12+ tools, guardrails
24. **AI Copilot** — 19 intents, persistent conversations
25. **Multi-Agent Consensus** — 10 specialized agents with confidence-weighted consensus
26. **Unified AI Assistant** — Intent routing (quick/deep/portfolio/stock/strategy), orchestrates all AI features
27. **Smart Alerts** — 10 alert categories, priority levels
28. **Unified Alert System** — Technical, recommendation, portfolio alerts with rule builder + feed
29. **Price/Indicator Alert Rules** — 9 rule types with cooldown + Telegram push
30. **Sentiment Analysis** — Gemini-powered headline scoring (positive/negative/neutral)
31. **Market Regime Detection** — NIFTY 50 OHLCV analysis (STRONG_BULL → STRONG_BEAR)
32. **Relative Strength** — vs NIFTY over 1M/3M/6M/12M
33. **Fundamental Intelligence** — 8 sub-scores: profitability, balance sheet, growth, valuation, consistency, business quality, earnings quality
34. **Sector Rotation Analysis** — 12 NSE sectors, momentum, market phase
35. **Moving Average Scanner** — 20/50/100/200 DMA crossover detection
36. **Earnings Intelligence** — Quality score, surprises, trends, signals
37. **Recommendation Explainer** — Visual breakdown of why a stock got its rating
38. **Economic Dashboard** — Alpha Vantage economic indicators
39. **News Aggregation** — 8 RSS sources (MoneyControl, ET, LiveMint, CNBC-TV18, BusinessLine, BSE, deals, ScoutQuest)
40. **Research Workspace** — 12 sections, peer comparison, summary, templates, report generation, export
41. **Research Hub** — Unified notes + documents with search
42. **Research Notebook** — Category/tag-based research notes
43. **Knowledge Base** — Document management with text chunking
44. **Report Generator** — 8 report types with section rendering
45. **Investment Journal** — CRUD, mood/confidence tracking, monthly reviews, behavior analysis
46. **Dividend Intelligence** — Analysis, portfolio income, screener, calendar, reinvestment projection
47. **Insider Activity Tracker** — Shareholding patterns, pledge data, signals (synthetic data)
48. **IPO Intelligence** — Triple-source scraping with fallback chain (ipocentral.in primary → ipowatch.in → investorgain.com), detail page financials/peer comparison with robust HTML extraction, AI-powered subscribe/avoid analysis (Gemini), SME/Mainboard classification, ticker autocomplete, refresh-to-update GMP & details
49. **Strategy Builder** — Visual rule builder, save, run against 50-stock universe
50. **AI Portfolio Analysis** — Analyzer, allocation (HHI), risk, insights, opportunities, alerts, summary
51. **Performance Analytics** — Metrics, calibration, diagnostics, factor analysis, confidence intervals
52. **Exit Intelligence** — Unified exit plan + exit review per position with urgency grid
53. **Telegram Notifications** — Push alerts on signal changes
54. **Real-time Streaming** — WebSocket server with price feeds, alert broadcasts, auto-reconnect client hook, live P&L updates
55. **Advanced Risk Management** — VaR/CVaR, Sharpe/Sortino/Calmar ratios, Kelly Criterion position sizing, drawdown recovery projections, 13 stress scenarios
56. **Tax Compliance (India)** — Capital gains (LTCG/STCG with FIFO), CII adjustment, ITR Schedule 112A CSV export, dividend income consolidation, tax-loss harvesting with wash-sale detection
57. **Statistical Forecasting** — Volatility-calibrated confidence cones (68%/95%), directional accuracy from rec_history, Z-score anomaly detection (pump/dump/volume spike/volatility spike/gaps)
58. **Behavioral Engine** — Trade logging with pattern detection (6 patterns), 4-axis behavior scoring, AI coaching insights, pre-trade behavioral checks, trade rules enforcement, peer comparison (simulated cohorts), leaderboard, diary sentiment analysis (Gemini), lesson extraction, monthly lesson reports, risk guards (stop-loss/position sizing suggestions)
59. **Chart Pattern Detection** — Head & Shoulders, Cup & Handle, Double Top/Bottom, Ascending/Descending Triangles, Flags/Pennants, Wedges with confidence scoring, target/stop-loss prices, backtesting
60. **Ichimoku Cloud** — 5-line indicator (Tenkan/Kijun/Senkou A&B/Chikou), cloud interpretation, Golden/Death Cross signals, dynamic S/R levels
61. **Elliott Wave Analysis** — 5-wave impulse + ABC corrective detection, Fibonacci retracement levels, wave projections, ratio analysis
62. **Volume Profile** — Price-volume histogram, POC (Point of Control), Value Area (70%), volume node detection (support/resistance/gap-fill), horizontal volume clustering
63. **~40 Technical Indicators** — SMA, EMA, RSI, MACD, ADX, ATR, Bollinger, ROC, OBV, S/R levels, volume analysis
64. **Candlestick Charts** — TradingView lightweight-charts with range buttons + real-time candle updates
65. **PWA Support** — Installable, offline-capable via manifest.json
66. **Next-Day Rally Predictions** — NSE bhavcopy + delivery % + bulk/block deals + FII/DII + candle pattern analysis → AI-curated bullish/bearish picks with date-aware targeting (shows picks for next trading day after 4 PM IST, handles weekends/holidays by showing previous trading day data), entry strategy, stop loss, targets

## Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | Next.js 14 (App Router) | TypeScript, server components |
| Language | TypeScript 5.5 | Strict mode |
| Database | Turso (libSQL) | `@libsql/client`, server-external in next.config.js |
| UI | React 18.3, Tailwind CSS 3.4 | Galaxy navy/gold theme, dark mode |
| Charting | lightweight-charts 5.2.x | TradingView OSS, candlestick + line |
| WebSocket | ws 8.21.x | Real-time price/alert streaming |
| AI (primary) | Google Gemini 2.5 Flash | Sentiment, chat, analysis |
| AI (fallback) | Groq / Llama 3.3 70B | Auto-fallback when Gemini fails |
| RSS | rss-parser | News aggregation |
| Testing | Vitest 4.x | 153+ tests |
| TypeScript Runner | tsx 4.23.x | Custom server for WebSocket |
| PWA | manifest.json | Installable, offline-capable |
| Hosting | Vercel | Serverless, cron for snapshots |

## Data Sources

| Source | Usage | Auth |
|--------|-------|------|
| Yahoo Finance | Primary market data (quotes, OHLCV, fundamentals, financials, calendar) | No key — cookie+crumb session |
| Alpha Vantage | Supplementary (PEG, analyst consensus, earnings, economic indicators) | `ALPHA_VANTAGE_API_KEY` (optional) |
| Google News RSS | News aggregation (MoneyControl, ET, LiveMint, CNBC-TV18, BusinessLine) | None |
| NSE India | Stock universe lists, bulk/block deals | Web scraping |
| Google Gemini | Sentiment analysis, AI chat/copilot, report enhancement | `GEMINI_API_KEY` |
| Groq | LLM fallback | `GROQ_API_KEY` (optional) |
| Telegram Bot API | Push notifications on signal changes | Optional tokens |
| investorgain.com | Live IPO GMP data | Web scraping |
| ipowatch.in | IPO dates, type, status, detail pages (financials, peer comparison, valuations) | Web scraping |
| NSE India APIs | Bhavcopy (OHLCV), delivery %, bulk/block deals, FII/DII activity, gainers/losers, most active | Cookie-session scraping |
| Turso/libSQL | Application database | `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` |

## Pages (43 pages)

### Consolidated Pages (unified from multiple features)

| Route | Name | Merges | Description |
|-------|------|--------|-------------|
| `/portfolio-tracking` | Portfolio Tracking | `/holdings` | Dashboard: summary (invested, current, P&L, signals), allocation chart, P&L history, holdings cards, transactions, upcoming events, buy ideas |
| `/watchlist` | Watchlist Manager | `/watchlist`, `/watchlist-manager` | Add form with autocomplete + live rec preview. Summary stats, health scores, AI insights, stock list with detail panel, sector exposure. |
| `/discover` | Stock Discovery Engine | `/recommendations`, `/opportunities` | Multi-filter UI with unified scoring (recommendation 40% + opportunity 30% + entry readiness 30%). |
| `/ai-assistant` | AI Research Assistant | `/chat`, `/copilot`, `/multi-agent` | Single conversational interface with intent routing (quick_query, deep_analysis, portfolio_question, stock_research, strategy_question). Deep analysis orchestrates 10 specialized agents. |
| `/alerts` | Intelligent Alert System | `/smart-alerts` + price alerts | Three categories: technical, recommendation, portfolio. Rule builder + alert feed. |
| `/exit-planning` | Position Exit Intelligence | exit review + exit planning | Holdings grid colored by urgency + deep dive analysis. |
| `/research` | Research Hub | `/research-notebook`, `/knowledge-base` | Two-pane: library sidebar + editor. Notes + documents unified. |

### Intelligence Pages

| Route | Name | Module | Description |
|-------|------|--------|-------------|
| `/screener` | NL Stock Screener | `lib/screener/` | Natural language stock screening with parsed filters |
| `/explain` | Recommendation Explainer | `lib/explainability/` | Visual breakdown of why a stock got its rating |
| `/earnings` | Earnings Intelligence | `lib/earnings/` | Quality score, surprises, trends, signals |
| `/short-selling` | Short Selling Scanner | `lib/short-selling/` | 11 bearish signals, nested filters (price/category/sort), 3 urgency levels |

### Portfolio Tools

| Route | Name | Module | Description |
|-------|------|--------|-------------|
| `/risk-management` | Risk Management | `lib/risk/` | 4-tab dashboard: VaR/CVaR/Sharpe/Sortino/Calmar metrics, Kelly Criterion position sizing, drawdown recovery projector, 13 stress scenarios |
| `/rebalance` | Portfolio Rebalancing | `lib/rebalancing/` | Rebalancing optimizer |
| `/forecast` | Monte Carlo Forecasting | `lib/forecast/` | Price forecasting via simulation |
| `/risk-simulator` | Risk Simulation | `lib/risk-simulator/` | 8 preset stress scenarios, per-holding impact |
| `/correlation` | Correlation Matrix | `lib/correlation/` | Pearson correlations, risk clusters, diversification score |
| `/portfolio-review` | Portfolio Health Review | — | Holdings grouped by exit severity |
| `/analytics` | Portfolio Analytics | — | XIRR, Sharpe, drawdown, sector allocation |

### Research Pages

| Route | Name | Module | Description |
|-------|------|--------|-------------|
| `/economic` | Economic Intelligence | `lib/economic/` | Alpha Vantage economic indicators |
| `/sector-rotation` | Sector Rotation | `lib/sector-rotation/` | 12 NSE sectors, momentum, market phase |
| `/ma-scanner` | Moving Average Scanner | — | 20/50/100/200 DMA crossover detection |
| `/backtesting` | Strategy Backtesting | `lib/backtesting.ts` | Score bucket validation, walk-forward calibration |

### Investor Tools

| Route | Name | Module | Description |
|-------|------|--------|-------------|
| `/journal` | Investment Journal | `lib/investment-journal/` | CRUD entries, mood/confidence tracking, AI summary |
| `/dividends` | Dividend Intelligence | `lib/dividend-intelligence/` | Analysis, portfolio income, screener, calendar |
| `/insider` | Insider Activity | `lib/insider-activity/` | Shareholding patterns, pledge data, signals |
| `/ipo` | IPO Intelligence | `lib/ipo-intelligence/` | SME/Mainboard + status filters, live GMP with refresh, expandable cards with lot size/allocations/financials/peer comparison from ipocentral.in detail pages |
| `/next-day-picks` | Tomorrow's Picks | `lib/next-day-picks/` | AI-powered next-day rally predictions from NSE bhavcopy, delivery %, bulk/block deals, FII/DII, candle patterns |
| `/reports` | Report Generator | `lib/report-generator/` | 8 report types with section rendering |
| `/strategy-builder` | Strategy Builder | `lib/strategy-builder/` | Visual rule builder, save, run, results |
| `/compliance` | Tax Compliance | `lib/compliance/` | Capital gains, ITR 112A CSV, dividend income, tax-loss harvesting |
| `/behavioral-insights` | Behavioral Insights | `lib/behavioral/`, `lib/social/` | Behavior score, monthly report, peer percentile, coaching, leaderboard, lessons |

### Stock Detail

| Route | Description |
|-------|-------------|
| `/stock/[symbol]` | Dynamic page: price chart, fundamentals, recommendation, entry plan, exit plan (with loss tolerance), trade setup, technicals (simple+advanced), MA section, news sentiment |

### Other Pages

| Route | Description |
|-------|-------------|
| `/` | Landing page: index strip (6 indices), movers, headlines, nav cards |
| `/news` | General market news + per-ticker sentiment search |

### Legacy Pages (still accessible, superseded by consolidated versions)

| Legacy Route | Replaced By |
|-------------|-------------|
| `/holdings` | `/portfolio-tracking` |
| `/watchlist`, `/watchlist-manager` | `/watchlist` |
| `/recommendations`, `/opportunities` | `/discover` |
| `/chat`, `/copilot`, `/multi-agent` | `/ai-assistant` |
| `/smart-alerts` | `/alerts` |
| `/research-notebook`, `/knowledge-base` | `/research` |

## Consolidation Map

| Before | After | What Changed |
|--------|-------|-------------|
| `/holdings` | `/portfolio-tracking` | Portfolio dashboard (kept separate from watchlist per user preference) |
| `/watchlist` + `/watchlist-manager` | `/watchlist` | Add form + manager's summary stats, health scores, AI insights, detail panel, sector exposure |
| `/recommendations` + `/opportunities` | `/discover` | Unified scoring: recommendation 40% + opportunity 30% + entry readiness 30% |
| `/chat` + `/copilot` + `/multi-agent` | `/ai-assistant` | Single conversational interface with intent routing; deep_analysis triggers 10-agent orchestration |
| `/smart-alerts` + price alert rules | `/alerts` | Three alert categories (technical, recommendation, portfolio) with rule builder + feed |
| Exit review + exit planning | `/exit-planning` | Holdings grid colored by urgency + deep dive per position |
| `/research-notebook` + `/knowledge-base` | `/research` | Two-pane layout: library sidebar + editor, notes and documents unified |

## Lib Modules

### Core Infrastructure

| Module | Purpose |
|--------|---------|
| `lib/db.ts` | Turso/libSQL client singleton (`TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`) |
| `lib/cache.ts` | In-memory TTL cache (Map-based, process-local). Key TTLs: quotes 2min, history 5min, sentiment 15min, fundamentals 30min, financials 1hr, universe 24hr |
| `lib/schema.ts` | 18 SQLite tables created via `ensureTables()` |
| `lib/types.ts` | Core domain types (Holding, Quote, Recommendation, FactorScore, Transaction, etc.) |
| `lib/format.ts` | INR formatting utilities (`formatINR`, `signPrefix`, `CALL_COLORS`) |

### Real-time Streaming (`lib/streaming/`)

| File | Purpose |
|------|---------|
| `socket-server.ts` | WebSocket server (ws library): handles client connections, subscribe/unsubscribe, broadcasts price updates + alerts with cooldown system |
| `server-instance.ts` | Singleton manager: `initStreamingServer()`, `getStreamingServer()` |
| `price-feed.ts` | Price feed service: fetches quotes every 10s from `getProvider()`, broadcasts only if price changed ≥0.1% |
| `alert-engine.ts` | Alert trigger evaluation: `evaluatePriceUpdate()`, `evaluateRecommendationChange()`, integrates with `evaluateAlertRules()`, handles priority + cooldown |
| `index.ts` | Public API re-exports |

### Data Providers (`lib/data-providers/`)

| File | Purpose |
|------|---------|
| `types.ts` | Standardized data types (Quote, OHLCVBar, Fundamentals, etc.) |
| `provider.ts` | `MarketDataProvider` interface |
| `yahoo-provider.ts` | YahooProvider: getQuote, getHistory, getHistoryOHLCV, getOHLC, getFundamentals, getFinancials, getCalendar, searchSymbols, getCrypto |
| `alpha-client.ts` | Alpha Vantage HTTP client with rate limiting (5 req/60s) |
| `alpha-provider.ts` | Supplementary: company overview, earnings, economic indicators |
| `models.ts` | Unified normalized models (NormalizedQuote, NormalizedFundamentals, etc.) |
| `normalizers.ts` | Conversion functions: provider-specific to normalized models |
| `index.ts` | `getProvider()`/`setProvider()` + re-exports |

### Market Data

| Module | Purpose |
|--------|---------|
| `lib/markets.ts` | Yahoo Finance symbol resolution (.NS suffix for NSE), index aliases, quote/history/crypto fetch |
| `lib/yahoo.ts` | Yahoo Finance detailed data (quoteSummary, timeseries), cookie/crumb session |
| `lib/indicators.ts` | ~40 technical indicators: SMA, EMA, RSI, MACD, ADX, ATR, Bollinger, ROC, OBV, S/R levels, volume analysis, `computeAllIndicators()` |
| `lib/universe.ts` | Stock universes: Nifty 50, Next 50, Midcap Select, Midcap 100, Smallcap 100, Bank Nifty, plus dynamic (watchlist, holdings, all_nse via NSE API) |
| `lib/news.ts` | RSS news aggregation from 8 Google News sources (MoneyControl, ET, LiveMint, CNBC-TV18, BusinessLine, BSE, Bulk/Block Deals, ScoutQuest) |

### Scoring & Analysis

| Module | Purpose |
|--------|---------|
| `lib/scoring.ts` | 5-factor engine: technical (6 signal families), fundamental, valuation, sentiment, risk. Horizon weights, regime adjustment, RS integration, MA integration |
| `lib/recommend.ts` | Thin wrapper — `computeScoring()` → medium-horizon `Recommendation` |
| `lib/sentiment.ts` | Gemini-powered headline sentiment scoring (positive/negative/neutral, 0-100 confidence) |
| `lib/regime.ts` | Market regime detection from NIFTY 50 OHLCV (STRONG_BULL → STRONG_BEAR) |
| `lib/relative-strength.ts` | Relative strength vs NIFTY over 1M/3M/6M/12M → MARKET_LEADER/IMPROVING/NEUTRAL/WEAKENING/LAGGARD |

### Fundamental Intelligence (`lib/fundamentals/`)

| File | Purpose |
|------|---------|
| `common.ts` | Shared `FundamentalSubScore` type + statement helpers |
| `profitability.ts` | ROE, ROA, ROCE, operating & net margins |
| `balance-sheet.ts` | Debt/equity, current ratio, debt trend, stability |
| `business-growth.ts` | Revenue/earnings growth, growth trend & stability |
| `valuation-quality.ts` | PE/PB/PEG/earnings yield with sector thresholds |
| `consistency.ts` | Multi-year earnings/revenue/FCF/margin stability |
| `business-quality.ts` | Long-term business quality (growth/efficiency/BS/stability) |
| `earnings-quality.ts` | Cash-earnings alignment (CFO/PAT, cash gen, FCF, conversion) |
| `index.ts` | `computeFundamentalIntelligence()` — combines sub-scores |

### Trading & Opportunities

| Module | Purpose |
|--------|---------|
| `lib/transactions.ts` | Transaction CRUD, FIFO position computation, XIRR (Newton-Raphson), holdings migration |
| `lib/entry-plan.ts` | Entry plan with 5 readiness levels (BUY_NOW → AVOID), 10 signal categories, zones, accumulation milestones |
| `lib/exit-plan.ts` | Exit plan with urgency classification (EXIT_NOW → ACCUMULATE), loss tolerance dampening |
| `lib/exit-review.ts` | Post-exit review: 9 evidence groups, trend classification, thesis invalidation |
| `lib/trade-plan.ts` | Trade plan generation (entry zone, stop loss, targets, R:R, horizon) |
| `lib/trade-setup.ts` | Structured trade setup from technical intelligence |
| `lib/trade-types.ts` | Shared types: EntryZone, StopLoss, Target, HoldingHorizon, TradePlan |
| `lib/entry-readiness.ts` | 10-factor weighted entry score (STRONG_ENTRY → AVOID_ENTRY), used by discovery engine |
| `lib/opportunities.ts` | Opportunity Scanner 2.0: two-stage discovery (eligibility filter + ranking) |
| `lib/opportunity-types.ts` | Opportunity domain types with fundamental summary |
| `lib/opportunity-rules.ts` | 10 classification categories as independent rules |
| `lib/opportunity-classifier.ts` | Registry-based opportunity classification |

### Consolidated Modules (NEW)

| Module | Purpose |
|--------|---------|
| `lib/ai-assistant/` | Unified AI engine: intent detection + copilot routing + multi-agent orchestration |
| `lib/ai-assistant/conversations.ts` | Conversation persistence for unified AI assistant |
| `lib/discovery/` | Unified stock discovery: scoring (recommendation + opportunity + entry readiness) |
| `lib/portfolio-tracking/` | Health scores, tracked stocks aggregation across holdings + watchlist |
| `lib/alert-system/` | Unified alert engine: rules CRUD + event feed + smart alert generation. Own tables (`unified_alert_rules`, `unified_alert_events`) |
| `lib/exit-intelligence/` | Unified exit analysis: exit plan + exit review merged |
| `lib/research/hub.ts` | Research items CRUD: notes + documents unified. Own table (`research_items`) |
| `lib/streaming/` | Real-time WebSocket server, price feeds, alert broadcasts, singleton management |
| `lib/risk/` | Advanced risk metrics (VaR/CVaR/Sharpe/Sortino/Calmar), position sizing (Kelly), drawdown recovery projections |
| `lib/compliance/` | India tax compliance: capital gains (FIFO), CII adjustment, ITR 112A CSV, dividend reports, tax-loss harvesting |
| `lib/forecasting/` | Statistical forecasting: volatility cones (±1σ/±2σ), directional accuracy from rec_history, Z-score anomaly detection |
| `lib/behavioral/` | Full behavioral engine: trade tracking, pattern detection, coaching, diary analysis, behavior guards, trade rules |
| `lib/social/` | Peer comparison: simulated cohort benchmarks, leaderboard, percentile rankings |
| `lib/patterns/` | Chart pattern detection, Elliott Waves, volume profile, pattern backtesting |
| `lib/indicators/` | Technical indicators including Ichimoku Cloud |

### Feature Modules

| Module | Purpose |
|--------|---------|
| `lib/screener/` | NL stock screener (parser + filter engine) |
| `lib/short-selling/` | Short selling scanner: 11 bearish signals, batched processing (10 at a time), 15-min cache |
| `lib/smart-alerts/` | Smart alert generation (10 categories, priority levels) |
| `lib/forecast/` | Monte Carlo price forecasting |
| `lib/correlation/` | Portfolio correlation matrix (Pearson, risk clusters, rolling 30/60/90d) |
| `lib/risk-simulator/` | Risk simulation (8 preset stress scenarios, sector sensitivity matrices) |
| `lib/rebalancing/` | Portfolio rebalancing optimizer |
| `lib/sector-rotation/` | Sector rotation analysis (12 NSE sectors, ~75 tickers) |
| `lib/economic/` | Economic dashboard (Alpha Vantage indicators) |
| `lib/earnings/` | Earnings intelligence (quality score, surprises, trends) |
| `lib/explainability/` | Recommendation explainer |
| `lib/dividend-intelligence/` | Dividend analysis, screening, calendar, reinvestment projection |
| `lib/insider-activity/` | Insider trading analysis (uses synthetic data — no free API) |
| `lib/ipo-intelligence/` | IPO tracking + dual-source scraping (investorgain.com GMP + ipowatch.in dates/details/financials), detail page parsing |
| `lib/next-day-picks/` | Next-day stock rally predictions: NSE data fetcher (bhavcopy, delivery, bulk/block deals, FII/DII), 6-factor scanner, AI pick generator |
| `lib/report-generator/` | Report generation (8 types) |
| `lib/strategy-builder/` | Custom strategy CRUD + execution against 50-stock universe |
| `lib/investment-journal/` | Journal CRUD + monthly reviews + behavior analysis |
| `lib/backtesting.ts` | Historical backtesting: look-ahead-free signals, score buckets, regime-segmented stats, walk-forward calibration |

### AI/Chat

| Module | Purpose |
|--------|---------|
| `lib/chatbot/` | Full AI chatbot (7 files): router (15 intents), context-builder, tools (12+), LLM abstraction (Gemini primary, Groq fallback), prompts (8 templates), guardrails |
| `lib/copilot/` | AI Copilot (3 files): 19 intents, intent router, persistent conversations |
| `lib/multi-agent/` | Multi-agent consensus (4 files): 10 specialized agents, orchestrator with confidence-weighted consensus |

### Legacy Feature Modules (still functional, superseded by consolidated versions)

| Module | Replaced By |
|--------|-------------|
| `lib/chatbot/` | `lib/ai-assistant/` (unified AI engine) |
| `lib/copilot/` | `lib/ai-assistant/` (unified AI engine) |
| `lib/multi-agent/` | `lib/ai-assistant/` (deep_analysis mode) |
| `lib/research-notebook/` | `lib/research/hub.ts` |
| `lib/knowledge-base/` | `lib/research/hub.ts` |
| `lib/watchlist-manager/` | `lib/portfolio-tracking/` |

### Portfolio Intelligence

| Module | Purpose |
|--------|---------|
| `lib/portfolio-ai/` | AI portfolio analysis suite (8 files): analyzer, allocation (HHI), risk scoring, insight engine, proactive insights, opportunities, alerts, summary |
| `lib/snapshots.ts` | Daily portfolio snapshot persistence |
| `lib/alerts.ts` | Signal-change alert tracking + in-app alerts |
| `lib/rec-history.ts` | Recommendation history persistence (on call change, score delta >= 5, or 4h interval) |
| `lib/alert-rules.ts` | Alert rule evaluation (9 types) with cooldown + Telegram push |
| `lib/telegram.ts` | Telegram push notifications (optional) |

### Performance Analytics (`lib/performance/`, 11 files)

| File | Purpose |
|------|---------|
| `metrics.ts` | XIRR, Sharpe, Sortino, max drawdown, beta, alpha, Calmar |
| `statistics.ts` | Win rate, avg gain/loss, profit factor, expectancy |
| `analyzer.ts` | Full portfolio performance analysis orchestrator |
| `calibration.ts` | Score bucket calibration (do recommendations beat random?) |
| `diagnostics.ts` | Performance diagnostics and health checks |
| `evaluator.ts` | Recommendation outcome evaluator |
| `factor-analysis.ts` | Factor attribution (which factor drove returns) |
| `confidence.ts` | Confidence interval calculations |
| `history.ts` | Historical performance tracking |
| `utils.ts` | Shared performance utilities |
| `types.ts` | Performance domain types |

### Research Workspace (`lib/research/`, 9 files)

| File | Purpose |
|------|---------|
| `workspace.ts` | Research workspace manager (create, load, save) |
| `sections.ts` | 12 research sections (overview, technicals, fundamentals, valuation, risks, catalysts, etc.) |
| `peers.ts` | Peer comparison analysis |
| `summary.ts` | AI-powered research summary generation |
| `templates.ts` | Research report templates |
| `report.ts` | Report rendering and formatting |
| `export.ts` | Research export (markdown, PDF-ready) |
| `hub.ts` | Unified research items CRUD (notes + documents). Own table (`research_items`) |
| `types.ts` | Research domain types |

## Database Tables (21)

### Core Tables (created manually in Turso)

| Table | Key Columns | Purpose |
|-------|-------------|---------|
| `fin_watchlist` | symbol, kind, added_at; UNIQUE(symbol, kind) | Saved stock/crypto symbols |
| `holdings` | ticker, exchange, quantity, avg_buy_price, date_added | Portfolio positions (synced via `syncHolding()`) |

### Auto-created Tables (via `lib/schema.ts` → `ensureTables()`)

| Table | Key Columns | Purpose |
|-------|-------------|---------|
| `portfolio_snapshots` | date (UNIQUE), invested, current, pnl, nifty, breakdown | Daily portfolio value + NIFTY benchmark |
| `signal_state` | ticker (PK), call, combined_score, updated_at | Last Buy/Hold/Sell per ticker (change detection) |
| `alerts` | ticker, kind, message, read, created_at | Signal-change + alert-rule feed |
| `transactions` | ticker, exchange, type (BUY/SELL/DIVIDEND), quantity, price, fees, date, notes | Full transaction ledger (FIFO source of truth) |
| `rec_history` | ticker, call, scores (5 factors), confidence, horizons (JSON), reasoning | Recommendation snapshots |
| `thesis` | ticker (UNIQUE), content, tags | Per-ticker investment thesis notes |
| `alert_rules` | ticker, rule_type, threshold, cooldown_minutes, enabled | User-defined price/indicator alert rules (9 types) |
| `research_notes` | title, content, category, tags (JSON), linked_tickers (JSON) | Research notes with categories and tags |
| `knowledge_docs` | filename, doc_type, content, chunks (JSON), linked_tickers (JSON) | Documents with text chunking for search |
| `saved_strategies` | name, description, rules (JSON), last_run_at | Stock screening strategies |
| `copilot_conversations` | title, messages (JSON) | AI Copilot conversation history |
| `journal_entries` | title, content, entry_type, mood, confidence_before/after, linked_tickers (JSON) | Investment journal with behavior tracking |
| `watchlist_folders` | name, description, color | Organizational folders for watchlist |
| `watchlist_metadata` | symbol (PK), folder_id, tags (JSON), notes, priority, target_price | Per-stock metadata and alert preferences |
| `ipo_watchlist` | company_name, symbol, issue_size, price_band, status, gmp, subscriptions | IPO tracking with performance data |
| `agent_results` | ticker, agent_type, result (JSON), confidence | Cached multi-agent analysis results |
| `ai_conversations` | (conversation data) | Unified AI assistant conversations |

### Module-managed Tables (created by individual modules)

| Table | Created By | Purpose |
|-------|-----------|---------|
| `unified_alert_rules` | `lib/alert-system/index.ts` | Unified alert rules (technical, recommendation, portfolio) |
| `unified_alert_events` | `lib/alert-system/index.ts` | Unified alert event feed |
| `research_items` | `lib/research/hub.ts` | Unified research items (notes + documents) |

## Hooks

| Hook | Purpose |
|------|---------|
| `hooks/useStreamingSocket.ts` | React hook for WebSocket client: auto-connect/disconnect, subscribe/unsubscribe, exponential backoff reconnect (max 5), message callback |

## Components (18)

| Component | Purpose |
|-----------|---------|
| `Navbar.tsx` | Top nav + hamburger sidebar. 6 sections: Core, Intelligence, Portfolio Tools, Research, AI & Productivity, Investor Tools. Theme toggle. |
| `AddHoldingForm.tsx` | Form with symbol autocomplete (800ms debounced), live recommendation preview |
| `AnalysisProgress.tsx` | Floating progress bar during recommendation analysis |
| `AllocationChart.tsx` | Donut chart SVG for portfolio allocation |
| `AlertsBell.tsx` | Navbar bell icon with unread badge, dropdown feed (live + DB alerts), mark-all-read, WebSocket-powered |
| `BuyIdeas.tsx` | Watchlist scanner — ranked Buy/Hold/Sell ideas list |
| `ErrorBanner.tsx` | Reusable error message with optional retry button |
| `EventsCalendar.tsx` | Upcoming earnings + dividend dates for holdings/watchlist |
| `HoldingCard.tsx` | Expandable card: price, P&L, 5-factor grid, recommendation |
| `PnlHistoryChart.tsx` | Portfolio P&L history chart with NIFTY benchmark toggle |
| `PortfolioSummary.tsx` | 4-card grid: invested, current, P&L, signal counts |
| `PriceChart.tsx` | Candlestick + line chart toggle (lightweight-charts) with range buttons + real-time candle updates via WebSocket |
| `ScoreBar.tsx` | Reusable progress bar for scores |
| `SearchBox.tsx` | Debounced stock search dropdown → `/stock/[symbol]` |
| `Sparkline.tsx` | SVG sparkline for holding cards |
| `TransactionSection.tsx` | Transaction table with BUY/SELL/DIVIDEND badges, add form, migration |
| `LivePnL.tsx` | Portfolio P&L component with real-time price updates via WebSocket, flash animations on value changes |
| `TickerAutocomplete.tsx` | Reusable ticker search dropdown with debounced `/api/markets/search`, keyboard nav, single/multi-ticker mode |

### Chat Components (`components/chat/`, 14 files)

ChatHeader, ChatWindow, ChatInput, ChatMessage, MessageActions, SuggestedPrompts, TypingIndicator, ChatSidebar, StockCard, ComparisonCard, RecommendationCard, OpportunityCard, TradePlanCard, PortfolioCard.

## API Routes (56)

### Market Data

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/markets/quote?sym=X` | GET | Stock quote via Yahoo Finance |
| `/api/markets/crypto?sym=X` | GET | Crypto quote (CoinGecko, INR) |
| `/api/markets/scenario?sym=X` | GET | Probability scenario (EMA + RSI) |
| `/api/markets/search?q=X` | GET | Symbol search (NSE ranked first) |
| `/api/markets/fundamentals?sym=X` | GET | Key stats & ratios |
| `/api/markets/financials?sym=X` | GET | Annual income/balance/cashflow (4 years) |
| `/api/markets/ohlc?sym=X&range=` | GET | OHLCV candles (1d to max) |
| `/api/markets/calendar?sym=X` | GET | Earnings date + dividend dates |
| `/api/markets/watchlist` | GET/POST/DELETE | Watchlist CRUD |

### Portfolio

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/holdings` | GET/POST/PATCH/DELETE | Holdings CRUD |
| `/api/transactions` | GET/POST/DELETE | Transaction ledger + migrate action |
| `/api/analytics` | GET | XIRR, drawdown, Sharpe, beta, sector allocation |
| `/api/snapshots` | GET | Portfolio history (captures today if missing) |
| `/api/portfolio-tracking` | GET | Unified portfolio tracking data |

### Recommendations & Scoring

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/recommend` | GET | Recommendations (per-ticker, portfolio, or universe) |
| `/api/rec-history` | GET | Recommendation history with change diffs |
| `/api/opportunities` | GET | Opportunity scanner with filters |
| `/api/discover` | GET | Unified discovery (recommendation + opportunity + entry readiness) |

### Analysis & Intelligence

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/exit-plan?ticker=X` | GET | Exit planning with urgency classification |
| `/api/entry-plan?ticker=X` | GET | Entry plan with readiness levels |
| `/api/exit-planning` | GET | Unified exit intelligence |
| `/api/exit-review` | GET | Portfolio exit review for all holdings |
| `/api/earnings?ticker=X` | GET | Earnings intelligence report |
| `/api/sector-rotation` | GET | 12-sector rotation analysis |
| `/api/risk-simulator?scenario=X` | GET | Stress test simulation (8 presets) |
| `/api/correlation` | GET | Portfolio correlation report |
| `/api/ma-scanner` | GET | MA crossover scanner (universe or single ticker) |
| `/api/backtesting` | GET | Historical backtest (max 10 tickers) |
| `/api/screener` | GET/POST | NL stock screener |
| `/api/explain` | GET | Recommendation explainer |
| `/api/forecast` | GET | Monte Carlo forecasting |
| `/api/economic` | GET | Economic indicators (Alpha Vantage) |
| `/api/short-selling` | GET | Short selling scanner |
| `/api/risk-management` | GET | Advanced risk metrics, position sizing, drawdown recovery, stress testing (tab-based) |
| `/api/compliance` | GET | Capital gains, ITR 112A CSV, dividend income, tax-loss harvesting (tab-based, ?fy= for FY) |
| `/api/forecasting` | GET | Volatility cones, directional accuracy, anomaly detection, combined forecast (tab-based, ?ticker= required) |
| `/api/rebalance` | GET | Portfolio rebalancing |
| `/api/behavioral` | GET/POST | Behavioral engine: scores, coaching, peer stats, leaderboard, pre-trade checks, trade rules, lessons |
| `/api/patterns` | GET | Chart patterns, Ichimoku, Elliott Waves, volume profile, backtesting (tab-based, ?ticker= required) |

### AI & Chat

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/chat` | POST | AI chatbot (orchestrate query) |
| `/api/copilot` | POST/GET/DELETE | AI Copilot queries + conversations |
| `/api/multi-agent?ticker=X` | GET/POST | 10-agent parallel analysis |
| `/api/ai-assistant` | POST/GET | Unified AI assistant with intent routing |

### Alerts & Notes

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/alerts` | GET/PATCH | Alert feed + mark read |
| `/api/alert-rules` | GET/POST/PATCH/DELETE | Price/indicator alert rules |
| `/api/smart-alerts` | GET | Smart alert generation |
| `/api/thesis` | GET/POST/DELETE | Per-ticker investment thesis |
| `/api/news` | GET | Market news + ticker sentiment |

### Research & Productivity

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/research-notes` | GET/POST/PUT/DELETE | Research notes CRUD + summarize |
| `/api/knowledge-base` | GET/POST/DELETE | Document management + search |
| `/api/research` | GET/POST | Unified research hub |
| `/api/reports?type=X` | GET | Report generation (8 types) |
| `/api/strategies` | GET/POST/PUT/DELETE | Strategy CRUD + execution |
| `/api/journal` | GET/POST/PUT/DELETE | Journal CRUD + summary + monthly review |

### Investor Tools

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/dividends` | GET | Dividend analysis (ticker, portfolio, calendar, screener) |
| `/api/insider?ticker=X` | GET | Insider activity analysis |
| `/api/ipo` | GET/POST/PUT/DELETE | IPO CRUD + dashboard + analysis + AI analysis |
| `/api/next-day-picks` | GET | Tomorrow's rally predictions (mode: ai/raw/deals/fii) |
| `/api/watchlist-manager` | GET/POST/DELETE | Watchlist analysis + folder/metadata CRUD |

## Data Flows

### Recommendation Engine (`/api/recommend`)

1. `getRecommendation(ticker)` calls `computeScoring(ticker)` → medium-horizon result
2. `computeScoring()` runs 6 parallel fetches: history, OHLCV, news, fundamentals, financials, regime+RS
3. **Five factor scores** (each 0-100):
   - **Technical** (6 signal families): Trend 30%, Momentum 20%, Trend Strength 15%, Volume 15%, S/R 10%, Volatility 10%
   - **Fundamental**: ROE, margins, growth, D/E, FCF yield
   - **Valuation**: Sector-aware P/E, P/B, earnings yield, PEG
   - **Sentiment**: Recency-weighted + confidence-weighted Gemini scores
   - **Risk**: Beta, volatility, drawdown, leverage (inverted)
4. Missing factors score 50 (neutral), weight redistributes proportionally
5. Three horizon weight sets:

   | Factor | Short | Medium | Long |
   |--------|-------|--------|------|
   | Technical | 55% | 35% | 15% |
   | Fundamental | 5% | 25% | 40% |
   | Valuation | 5% | 15% | 25% |
   | Sentiment | 25% | 15% | 5% |
   | Risk | 10% | 10% | 15% |

6. Thresholds: Buy >= 65, Sell <= 35, Hold 36-64
7. Post-adjustments: regime context (+-3-8 pts), relative strength, MA integration
8. Reasoning: deterministic template strings (no LLM)
9. Fires `recordRecHistory(rec)` after each call

### AI Assistant Intent Routing (`/api/ai-assistant`)

1. User query received
2. Intent detection classifies: quick_query, deep_analysis, portfolio_question, stock_research, strategy_question
3. For quick queries: routes to copilot-style handler
4. For deep_analysis: orchestrates 10 specialized agents (technical, fundamental, valuation, risk, macro, portfolio, dividend, research, news, sentiment)
5. Confidence-weighted consensus produces final recommendation
6. Response validated through guardrails (never fabricate scores/recommendations)

### Exit Planning (`/api/exit-plan`)

1. Fetches 1-year OHLCV, computes all indicators
2. `detectSignals()`: 10 signal categories (RSI, MACD, MA, volume, BB, divergence, etc.)
3. `computeLevels()`: stops (ATR/MA/support), targets (resistance/BB/R:R), re-entry levels
4. `classifyUrgency()`: EXIT_NOW (>=75), BOOK_PARTIAL (>=55), TIGHTEN_STOP (>=35), ACCUMULATE (<=10), HOLD
5. Loss tolerance dampening: `0.5 + 0.5 * (|pnlPct| / tolerance)` — halves urgency at 0% loss

## Environment Variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `TURSO_DATABASE_URL` | Yes | libSQL connection URL |
| `TURSO_AUTH_TOKEN` | Yes | Auth token for Turso DB |
| `GEMINI_API_KEY` | Yes | Google Gemini 2.5 Flash for sentiment/chat |
| `ALPHA_VANTAGE_API_KEY` | Optional | Supplementary market data (PEG, analyst, earnings, economic) |
| `GROQ_API_KEY` | Optional | Groq API for LLM fallback (llama-3.3-70b-versatile) |
| `TELEGRAM_BOT_TOKEN` | Optional | Telegram push alerts on signal changes |
| `TELEGRAM_CHAT_ID` | Optional | Telegram chat to receive alerts |

Never commit `.env.local` — it is in `.gitignore`. The `.env.example` file
contains placeholder values showing the expected format.

## Running Locally

```bash
npm install
cp .env.example .env.local
# Edit .env.local — fill in Turso URL, Turso auth token, and Gemini API key
npm run dev
# App runs at http://localhost:3000
```

## Key Decisions

| Decision | Rationale |
|----------|-----------|
| Personal Turso instance | Clean separation, own billing |
| Manual holdings entry (no broker API) | Avoids broker OAuth complexity; holdings change infrequently |
| On-demand refresh (no real-time streaming) | Yahoo/CoinGecko are free-tier, rate-limited |
| 8-source news aggregation | Free, no API key, comprehensive Indian market coverage |
| Gemini 2.5 Flash (not Pro) | Cost-effective for high-volume sentiment classification |
| Deterministic reasoning strings | Fast, predictable, no extra API call |
| 5-factor engine | Full picture with missing-data weight redistribution |
| Horizon-aware weight sets | Different horizons need different factor emphasis |
| FIFO transaction accounting | Correct per Indian tax rules; `syncHolding()` keeps UI working |
| Newton-Raphson XIRR | Handles irregular cash flows (SIPs, partial exits, dividends) |
| Consolidated pages | Reduced navigation complexity; unified scoring; single AI entry point |
| Legacy pages preserved | Backward compatibility; gradual migration |

## Testing

Test framework: [Vitest](https://vitest.dev/) 4.x (`npm test` / `npm run test:watch`).

| Test File | Module(s) Covered | Tests |
|-----------|-------------------|-------|
| `tests/indicators.test.ts` | Technical indicator library | 29 |
| `tests/fundamentals.test.ts` | Fundamental Intelligence Engine (7 sub-scores) | 42 |
| `tests/performance-metrics.test.ts` | Performance metrics + utils | 21 |
| `tests/calibration.test.ts` | Calibration dashboard | 18 |
| `tests/guards.test.ts` | Chatbot guardrails | 17 |
| `tests/trade-setup.test.ts` | Trade setup builder | 11 |
| `tests/trade-plan.test.ts` | Trade planning engine | 10 |
| `tests/exit-review.test.ts` | Exit review trend classification | 7 |
| `tests/cache.test.ts` | In-memory TTL cache | 5 |
| `tests/format.test.ts` | Formatting utilities | 7 |
| `tests/phase23-streaming.test.ts` | WebSocket server, client message handling, broadcasts, cooldowns | 7 |

**Total: 160+ tests, all passing.**

## Known Data Limitations

| Source | Issue |
|--------|-------|
| MoneyControl (general + ticker news) | Google News RSS site-search can return articles months/years old (cache lag) |
| NSE Bulk/Block Deals | NSE API blocks server requests; falls back to Google News RSS |
| ScoutQuest RSS | Feed may be unreachable; falls back to Google News site search |
| Insider Activity | No free real-time API for Indian markets; uses synthetic data |
| Alpha Vantage | Free tier: 25 calls/day; data may be missing for lesser-known stocks |

---

## Changelog

### 2026-08-13 — IPO Scraper Rewrite: ipocentral.in as Primary Source

**Problem**: Both original IPO data sources broke — investorgain.com returns empty (client-rendered Next.js), ipowatch.in blocked by Cloudflare. IPO page showed "No IPOs tracked yet" even after refresh.

**IPO Scraper Rewrite** (`lib/ipo-intelligence/scraper.ts`):
- Added `scrapeIPOCentral()` — new primary data source (ipocentral.in, server-rendered HTML)
  - Parses 3 main tables: Upcoming Mainboard, SME, Mega IPOs
  - Extracts: company name, detail URL, dates, price band, issue size, SME/Mainboard type
  - Date range parser handles ipocentral format ("19 – 21 Aug")
- Added `issue_size` field to `LiveIPO` interface — flows through `liveIPOToEntry()`
- Rewrote `fetchLiveIPOData()` with 3-source fallback chain: ipocentral.in → ipowatch.in → investorgain.com
  - Primary source used for structure, secondary sources for GMP enrichment via fuzzy name matching
- Updated `fetchIPODetail()` to try ipocentral.in URLs first, with fallback to ipowatch.in
  - Returns first source that yields meaningful data (lot_size, issue_size, financials, or dates)
- Enhanced `parseIPODetailHTML()` with multi-strategy HTML parsing (3 strategies for key-value extraction)

**IPO Refresh Functionality** (`app/api/ipo/route.ts`, `lib/cache.ts`, `app/ipo/page.tsx`):
- `clearCache(keyPrefix?)` clears specific or all cached entries
- `/api/ipo?action=refresh` clears cache and re-fetches from all sources
- Refresh button now calls refresh action instead of just live fetch

**Files changed**: `lib/ipo-intelligence/scraper.ts`, `lib/cache.ts`, `app/api/ipo/route.ts`, `app/ipo/page.tsx`, `architecture.md`

### 2026-08-11 — Next-Day Picks: Date-Aware Targeting, NSE Fetch Robustness

- **nse-data.ts**: Added `isTradingDay()` (weekends + NSE holidays 2026), `getLastTradingDate()`, `getTargetDate()` (switches to next trading day after 4 PM IST). NSE fetch now has retry logic (3 attempts) with session cookie caching/refresh on 401/403. Fixed broken `equity-stockIndices` endpoints (NSE removed them) — now uses multi-strategy fallback prioritizing equity market: pre-open ALL (full equity coverage) → gainers/losers (best OHLCV) → most-active-by-volume/value. No F&O-specific endpoints used — purely equity market data. Fixed `prevClose` computation from `pChange`/`perChange` when NSE doesn't return `previousClose`. Extracted `mapToEntry()` helper with fallback OHLC (uses close when open/high/low missing).
- **scanner.ts**: `NextDayScanResult` now includes `target_date`, `data_from_date`, `fetch_error`. Gracefully handles stocks without full OHLCV (skips candle/closing/volume analysis for pre-open-only data). Removed minimum volume filter to include pre-open data stocks.
- **ai-picks.ts**: `AINextDayReport` propagates `target_date`/`data_from_date`. Changed "market closed" message to "NSE data could not be fetched" on empty data.
- **page.tsx**: Header shows "Picks for [target date]", subline shows data source date when different. Market outlook banner uses target date. Footer shows both dates.
- **route.ts**: Added `mode=test` diagnostic endpoint for NSE connectivity debugging.

**Files changed**: `lib/next-day-picks/{nse-data,scanner,ai-picks}.ts`, `app/next-day-picks/page.tsx`, `app/api/next-day-picks/route.ts`

### 2026-08-09 — Next-Day Rally Predictions, IPO AI Analysis, IPO Detail Scraping, Ticker Autocomplete, Backtesting Fix

**Next-Day Rally Predictions** (`lib/next-day-picks/`):
- `nse-data.ts` — NSE India data fetcher with cookie-session auth:
  - `fetchBhavcopy()` — OHLCV for F&O + NIFTY 500 stocks
  - `fetchDeliveryData()` — delivery % for all stocks
  - `fetchBulkDeals()` / `fetchBlockDeals()` — institutional large deals
  - `fetchFIIDIIActivity()` — FII/FPI and DII buy/sell net values
  - `fetchMostActive()` — top 30 by volume
  - `fetchGainersLosers()` — day's gainers and losers
- `scanner.ts` — 6-factor scoring engine for next-day prediction:
  - Closing pattern (close near high = bullish, near low = bearish, recovery/fading patterns)
  - Delivery conviction (high delivery + price up = accumulation, high delivery + price down = institutional selling)
  - Volume surge (vs median volume across dataset)
  - Momentum (price change %)
  - Candle pattern (hammer, shooting star, marubozu, doji detection)
  - Institutional activity (bulk/block deal direction)
  - Score range: -100 to +100, top 20 bullish/bearish picks
- `ai-picks.ts` — Gemini-powered final pick curation:
  - Sends full scan summary (all 6 factors for top candidates + FII/DII + breadth) to AI
  - Returns max 5 bullish + 5 bearish picks with conviction (high/medium/low)
  - Entry strategy, stop loss %, target %, R:R ratio per pick
  - Market outlook for tomorrow, FII/DII impact summary
  - Falls back to deterministic picks if AI unavailable
- UI page: Market breadth bar, FII/DII card, signal counts, AI outlook banner
  - Bullish/Bearish tabs with expandable pick cards
  - Expected move range (bear/expected/bull), trade setup (SL/target/R:R), entry strategy, AI reasoning
  - Link to full stock analysis page
- Navbar: added under Intelligence section

**Files created**: `lib/next-day-picks/{nse-data,scanner,ai-picks,index}.ts`, `app/api/next-day-picks/route.ts`, `app/next-day-picks/page.tsx`
**Files modified**: `components/Navbar.tsx`, `architecture.md`

---

### 2026-08-09 — IPO Detail Scraping, Ticker Autocomplete, Backtesting Fix

**IPO Detail Page Scraping** (`lib/ipo-intelligence/scraper.ts`):
- `parseIPODetailHTML(html)` — scrapes individual IPO detail pages from ipowatch.in using robust multi-strategy HTML parsing (table rows, div/span pairs, bold labels)
- Extracts: all dates (open/close/allotment/listing), lot size, min amount, issue size, listing location, allocations (QIB/NII/Retail), promoter holding (pre/post IPO), registrar, lead managers, company description
- `parseFinancialTable()` — parses revenue, PAT, assets, expenses across fiscal years
- `parsePeerTable()` — parses peer comparison (EPS, P/E, RoNW, NAV)
- Valuation metrics: EPS, NAV, ROE, ROCE, PAT margin, EBITDA margin, Debt/Equity
- `fetchIPODetail(url)` — cached (1hr) fetcher for detail pages
- Dual-source fetch: ipowatch.in (dates/type/status/detail URLs) + investorgain.com (GMP), merged by fuzzy name matching via `normalizeName()`

**IPO Types** (`lib/ipo-intelligence/types.ts`):
- New interfaces: `IPOFinancials`, `IPOPeerComparison`, `IPODetailData`, `IPOAIAnalysis`
- `IPOEntry` now includes `allotment_date` field
- `IPODashboard` now includes `closed: IPOEntry[]` array

**IPO API** (`app/api/ipo/route.ts`):
- New `action=detail` endpoint: `GET /api/ipo?action=detail&url=<ipowatch-detail-url>`

**IPO Page Rewrite** (`app/ipo/page.tsx`):
- Status filter tabs: All / Open / Upcoming / Closed / Listed with counts
- Board filter: All Types / Mainboard / SME
- Expandable IPO cards with: IPO timeline visualization, all dates, lot size, allocations, promoter holding
- On expand: fetches detail from `/api/ipo?action=detail&url=...` and renders financials table (Revenue/PAT/Assets/Expenses by FY), valuation metrics (EPS/ROE/ROCE/NAV/margins/D:E), peer comparison table with IPO company highlighted
- Company description, lead managers, registrar displayed
- Dark mode styling with proper colors

**Ticker Autocomplete** (`components/TickerAutocomplete.tsx`):
- Reusable component: debounced search (300ms) against `/api/markets/search`
- Dropdown with keyboard navigation (ArrowUp/Down/Enter/Escape)
- `multiple` prop for comma-separated multi-ticker input
- Integrated into 10 pages: backtesting, insider, multi-agent, explain, earnings, reports, dividends, alerts, risk-management, news

**Backtesting Fix** (`app/api/backtesting/route.ts`, `lib/markets.ts`, `lib/data-providers/`):
- Root cause: Yahoo Finance `range=1y` returned ~252 bars but engine needs MIN_LOOKBACK(200) + 120 = 320 bars minimum
- Fix: added optional `range` parameter to `fetchHistoryOHLCV()` and `MarketDataProvider.getHistoryOHLCV()`, backtesting API now uses `range=2y`

**AI IPO Analyzer** (`lib/ipo-intelligence/ai-analyzer.ts`):
- `analyzeIPOWithAI(entry)` — sends all available data (financials, GMP, peers, valuations, promoter holding) to Gemini for subscribe/avoid verdict
- Builds comprehensive data summary from IPOEntry + IPODetailData (fetches detail page automatically)
- 6 factor scores: Financials, Valuation, GMP & Sentiment, Promoter Quality, Business Quality, Risk (safety)
- Listing gain estimates (bear/expected/bull case)
- Verdict: strong_subscribe / subscribe / neutral / avoid / strong_avoid with confidence %
- Allotment probability estimate, category recommendation (retail/HNI/both)
- Deterministic fallback analysis if Gemini unavailable
- 30-minute cache per IPO

**IPO Page UI** — AI analysis button on each expanded card:
- "AI Analysis — Should I Apply?" gradient button
- Verdict banner with score/100, confidence %, listing gain estimates
- 6 factor score bars with color coding
- Strengths/risks split view, allotment probability, detailed AI reasoning
- Re-analyze button for fresh analysis

**Files created**: `components/TickerAutocomplete.tsx`, `lib/ipo-intelligence/ai-analyzer.ts`
**Files modified**: `lib/ipo-intelligence/scraper.ts`, `lib/ipo-intelligence/types.ts`, `lib/ipo-intelligence/index.ts`, `app/api/ipo/route.ts`, `app/ipo/page.tsx`, `app/api/backtesting/route.ts`, `lib/markets.ts`, `lib/data-providers/provider.ts`, `lib/data-providers/yahoo-provider.ts`, `app/backtesting/page.tsx`, `app/insider/page.tsx`, `app/multi-agent/page.tsx`, `app/explain/page.tsx`, `app/earnings/page.tsx`, `app/reports/page.tsx`, `app/dividends/page.tsx`, `app/alerts/page.tsx`, `app/risk-management/page.tsx`, `app/news/page.tsx`, `architecture.md`

---

### 2026-08-02 — Chart Patterns & Technical Analysis

**Pattern Detector** (`lib/patterns/pattern-detector.ts`):
- `detectPatterns(ticker)` — Scans 180-day OHLCV for 7 pattern types: Head & Shoulders, Cup & Handle, Double Top/Bottom, Ascending/Descending Triangles, Bull/Bear Flags, Rising/Falling Wedges
- Each pattern returns confidence %, target price, stop loss, breakout price, formation date, days in formation
- Uses local extrema detection with configurable window for swing point identification

**Ichimoku Cloud** (`lib/indicators/ichimoku.ts`):
- `calculateIchimoku()` — 5 lines: Tenkan (9), Kijun (26), Senkou A/B (cloud), Chikou (26-back)
- `interpretCloud()` — Cloud color, price position, strength assessment
- `generateSignals()` — Golden/Death Cross, cloud breakout, Chikou confirmation
- `getSupportResistance()` — Major + dynamic S/R from cloud edges

**Elliott Waves** (`lib/patterns/elliott-waves.ts`):
- `detectElliottWaves()` — 5-wave impulse (with rule validation: W3 not shortest, W4 no overlap) + ABC corrective
- `getFibonacciLevels()` — 8 key levels (23.6% to 261.8%)
- `waveProjection()` — Target price based on current wave position + Fibonacci extensions
- `waveStats()` — Wave ratio analysis (W3/W1, W5/W1, retracement depths)

**Volume Profile** (`lib/patterns/volume-profile.ts`):
- `calculateVolumeProfile()` — Price-binned volume histogram from OHLCV
- `identifyPOC()` — Point of Control (highest volume price level)
- `identifyValueArea()` — 70% volume range (Value Area High/Low)
- `detectVolumeNodes()` — Support/resistance/gap-fill nodes by volume concentration
- `horizontalVolume()` — Volume clusters (breakout/reversal/consolidation zones)

**Pattern Backtester** (`lib/patterns/pattern-backtest.ts`):
- `backTestPattern()` — Scans historical data for pattern instances, tracks target hit rate, avg move, avg days
- `riskRewardAnalysis()` — Avg win/loss, R:R ratio, expectancy
- `accuracyByMarketCondition()` — Estimated accuracy in bull/bear/ranging markets

**UI**: `ChartPatterns.tsx` component on stock detail page — 4 tabs (Patterns, Ichimoku, Elliott, Volume Profile)
**API**: `/api/patterns` — GET with 9 tab options including `all` for combined data
**DB tables**: `detected_patterns`, `elliott_waves`, `pattern_backtest_results`

**Files created**: `lib/patterns/{pattern-detector,elliott-waves,volume-profile,pattern-backtest,index}.ts`, `lib/indicators/ichimoku.ts`, `app/stock/[symbol]/ChartPatterns.tsx`, `app/api/patterns/route.ts`
**Files modified**: `app/stock/[symbol]/page.tsx`, `lib/schema.ts`, `architecture.md`

---

### 2026-08-02 — Behavioral Engine

**Behavior Tracker** (`lib/behavioral/behavior-tracker.ts`):
- `trackTrade()`, `analyzeBehavior()`, 6 pattern detection (overtrading, FOMO, panic selling, loss aversion, disposition effect, revenge trading)
- `calculateBehaviorScore()` — 4-axis: Discipline (30%), FOMO (25%), Patience (25%), Loss Aversion (20%)

**Coaching Engine** (`lib/behavioral/coaching-engine.ts`):
- `generateCoachingInsights()` — Up to 8 insights sorted by severity (critical/warning/info)
- `coachOnTrade(ticker, action)` — Pre-trade warning system checking ticker history, FOMO, overtrading, streaks
- `generateMonthlyBehaviorReport()` — Month-over-month comparison with improvements and success stories
- `getSimilarTradesOutcome()` — Historical success rate on similar trades

**Diary Analysis** (`lib/behavioral/diary-analysis.ts`):
- `analyzeDiaryEntry()` — Sentiment analysis via Gemini API (bullish/neutral/bearish), emotion detection, conviction scoring
- `extractLessons()` — Cross-references journal entries with trade outcomes, detects overconfidence patterns
- `generateMonthlyLessonReport()` — Cost breakdown by mistake category, success stories, suggestions
- `recallRelevantLessons()` — Retrieves past lessons for a ticker before trading

**Behavior Guards** (`lib/behavioral/behavior-guards.ts`):
- `checkBeforeTrade()` — 7 pre-trade checks: FOMO, overtrading, revenge trading, panic selling, concentration, losing streak, poor ticker history + trade rule enforcement
- `suggestRiskGuards()` — Behavior-aware stop-loss and position sizing recommendations
- `setTradeRule()` / `getTradeRules()` — Custom trade rules (max trades/week, max concentration, no buying on up days)

**Peer Comparison** (`lib/social/peer-comparison.ts`):
- `getUserPeerStats()` — Percentile rankings vs simulated cohorts (₹1L/₹10L/₹50L+ buckets)
- `generateLeaderboard()` — Simulated leaderboard with timeframe scaling
- `peerBenchmarking()` — 4-metric comparison with strengths/weaknesses analysis
- `optInLeaderboard()` — Opt in/out toggle

**Dashboard**: `/behavioral-insights` — 6-tab page (Behavior Score, Monthly Report, Peer Percentile, Coaching, Leaderboard, Lessons)
**API**: `/api/behavioral` — GET (12 tabs) + POST (6 actions)
**DB tables**: `behavior_trades`, `behavior_scores`, `diary_analysis`, `lessons_learned`, `user_trade_rules`, `peer_stats`

**Files created**: `lib/behavioral/{behavior-tracker,coaching-engine,diary-analysis,behavior-guards,index}.ts`, `lib/social/peer-comparison.ts`, `app/behavioral-insights/page.tsx`, `app/api/behavioral/route.ts`
**Files modified**: `components/Navbar.tsx`, `lib/schema.ts`, `architecture.md`

---

### 2026-08-02 — Statistical Forecasting

**Volatility-Calibrated Cones** (`lib/forecasting/statistical-forecast.ts` → `volatilityCalibrated`):
- Computes mean price and standard deviation from last 60 days
- Scales volatility for 30-day horizon (σ√t)
- Returns 68% cone (±1σ) and 95% cone (±2σ)
- Persists results to `forecast_cones` table

**Directional Accuracy** (`getDirectionalAccuracy`):
- Backtests all BUY/SELL/HOLD signals from `rec_history` against actual 30-day price outcomes
- Per-type accuracy: buy_accuracy, sell_accuracy, hold_accuracy with hit/miss counts
- Caches per-ticker price data to minimize API calls (caps at 30 tickers)
- Persists to `signal_accuracy` table
- Honestly notes "Realistic 50-55% directional accuracy"

**Anomaly Detection** (`detectAnomalies`):
- Price pump/dump: Z-score > ±3σ from 60-day mean
- Volume spike: > 3x 20-day average
- Volatility spike: daily move > 2x rolling average return
- Gap detection: open vs prior close > 2%
- Severity levels: low/medium/high/critical with action recommendations

**Statistical Forecast UI** (`app/stock/[symbol]/StatisticalForecast.tsx`):
- Confidence cone visualization with visual bar (68%/95% bands)
- Signal accuracy cards (buy/sell/hold) from rec_history
- Anomaly alerts with severity dots, date, type, description
- Integrated below PriceChart on stock detail page

**DB tables**: `forecast_cones` (ticker, date, cones, volatility), `signal_accuracy` (type, accuracy, hits, misses)

**Files created**: `lib/forecasting/{statistical-forecast,index}.ts`, `app/stock/[symbol]/StatisticalForecast.tsx`, `app/api/forecasting/route.ts`
**Files modified**: `app/stock/[symbol]/page.tsx`, `lib/schema.ts`, `architecture.md`

---

### 2026-08-02 — Tax Compliance (India)

**Capital Gains Calculator** (`lib/compliance/capital-gains.ts`):
- FIFO-based gain/loss computation across all SELL transactions
- LTCG (>12 months, 12.5% tax) vs STCG (≤12 months, 20% tax) classification
- Includes fees in cost basis, handles partial sells
- Filterable by financial year (April–March)

**Cost Inflation Index Adjuster** (`lib/compliance/cost-inflation-index.ts`):
- CII table from FY 2002 to 2026
- Adjusts LTCG cost basis: `costBasis × (CII_current / CII_acquisition)`
- FY detection from date (April boundary)

**ITR Schedule 112A Generator** (`lib/compliance/itr-annexure.ts`):
- CSV export matching ITR e-filing format
- LTCG section with CII-adjusted costs, STCG section
- Columns: S.No, Nature, Ticker, Dates, Consideration, Cost, CII Cost, Expenses, Income/Loss

**Dividend Income Report** (`lib/compliance/dividend-report.ts`):
- Groups DIVIDEND transactions by ticker and FY
- Computes per-share, total dividend, TDS (10% if >₹5,000)
- Net dividend after TDS deduction

**Tax-Loss Harvesting** (`lib/compliance/tax-harvesting.ts`):
- Identifies unrealized losses across active positions (live prices)
- Categories: minor (<5%), moderate (5-20%), severe (>20%)
- Estimated tax savings at STCG rate
- Wash-sale detection: flags if BUY within 30 days of potential sell date

**Compliance Dashboard** (`app/compliance/page.tsx`):
- 4-tab UI: Capital Gains, ITR Annexure (CSV download), Dividend Income, Tax Optimization
- FY selector (last 5 years)
- Navbar link added under Investor Tools

**Files created**: `lib/compliance/{capital-gains,cost-inflation-index,itr-annexure,dividend-report,tax-harvesting,index}.ts`, `app/compliance/page.tsx`, `app/api/compliance/route.ts`
**Files modified**: `components/Navbar.tsx`, `architecture.md`

---

### 2026-08-02 — Advanced Risk Management

**Risk Metrics Module** (`lib/risk/advanced-metrics.ts`):
- VaR (95%), CVaR (Expected Shortfall), Sharpe Ratio, Sortino Ratio, Calmar Ratio
- Max drawdown, daily & annualized volatility
- Computed from portfolio snapshots (historical daily returns)

**Position Sizing Engine** (`lib/risk/position-sizing.ts`):
- Kelly Criterion, Half Kelly (conservative), volatility-based sizing, risk parity allocation
- Safeguards: max 5% per position, min 1%
- Estimates stock volatility from 52-week range

**Drawdown Recovery Projector** (`lib/risk/recovery.ts`):
- Projects recovery days from current drawdown at 3 return scenarios (8%/12%/18% annual)
- Preset tables for -10%, -20%, -30%, -40%, -50% drawdown levels
- Shows current drawdown, peak value, max historical drawdown

**Enhanced Stress Scenarios** (`lib/risk-simulator/types.ts`):
- Added 5 new scenarios: 2008 Financial Crisis (-57%), COVID Crash (-35%), Rising Rates, Geopolitical Crisis, Prolonged Recession (-25%)
- Sector sensitivities added for all new scenarios
- Total: 13 stress test scenarios (was 8)

**Risk Management Dashboard** (`app/risk-management/page.tsx`):
- 4-tab UI: Risk Metrics, Position Sizing, Drawdown Recovery, Stress Testing
- Navbar link added under Portfolio Tools

**Files created**: `lib/risk/{advanced-metrics,position-sizing,recovery,index}.ts`, `app/risk-management/page.tsx`, `app/api/risk-management/route.ts`
**Files modified**: `lib/risk-simulator/types.ts`, `lib/risk-simulator/index.ts`, `components/Navbar.tsx`, `architecture.md`

---

### 2026-08-02 — Real-time Streaming with WebSocket

**Real-time Price & Alert Streaming** (`lib/streaming/`, `hooks/useStreamingSocket.ts`):
- `StreamingServer` (socket-server.ts): WebSocket server with client connection lifecycle, subscribe/unsubscribe message handling, targeted price/alert broadcasts
- `PriceFeedService` (price-feed.ts): Polls market data every 10s, broadcasts only if price changed ≥0.1%, batches tickers from active subscriptions
- `AlertTriggerEngine` (alert-engine.ts): Evaluates price movements + recommendation changes, fires alerts with priority levels (critical/high/medium/low), 60s cooldown per alert type
- `useStreamingSocket` React hook: Auto-connect on mount with exponential backoff reconnect (5 retries max), subscribe/unsubscribe methods, callback-based message handling
- Custom server (server.ts): Next.js custom HTTP server + WebSocket init, runs via `npm run dev:server`

**Component Enhancements**:
- `AlertsBell.tsx`: Now uses WebSocket for real-time alerts (live + DB alerts merged), subscribes to holdings + watchlist tickers
- `PriceChart.tsx`: Candles update in real-time (close/high/low) via price_update messages, no polling needed
- `LivePnL.tsx` (new): Live portfolio P&L component with flash animations on value changes, connection status indicator

**Testing**:
- `tests/phase23-streaming.test.ts`: 7 tests covering subscribe/unsubscribe, targeted broadcast, cooldown enforcement, cleanup, malformed JSON, 100+ concurrent connections
- Vitest with hoisted MockWebSocket/MockWSServer for WebSocket protocol testing

**Dependencies**:
- Added `ws` 8.21.x (runtime), `@types/ws` 8.18.x (dev), `tsx` 4.23.x (dev) to package.json
- Updated vitest.config.ts to include streaming test suite

**Files created**: `lib/streaming/{socket-server,server-instance,price-feed,alert-engine,index}.ts`, `hooks/useStreamingSocket.ts`, `app/portfolio-tracking/LivePnL.tsx`, `server.ts`, `tests/phase23-streaming.test.ts`
**Files modified**: `components/AlertsBell.tsx`, `components/PriceChart.tsx`, `package.json`, `vitest.config.ts`

---

### 2026-08-01 — Architecture documentation rewrite

- Complete rewrite of `architecture.md` to cover all 40 pages, 53 API routes, 21 database tables, consolidated modules, and full feature inventory
- Added Consolidation Map section documenting before/after page merges
- Added consolidated module documentation (ai-assistant, discovery, portfolio-tracking, alert-system, exit-intelligence, research hub)
- Documented 3 module-managed tables (unified_alert_rules, unified_alert_events, research_items)
- Updated page count from ~30 to 40 (including legacy)
- All existing changelog entries preserved below

---

### 2026-07-31 — Short Selling Scanner, IPO SME/Mainboard sections

**Short Selling Scanner** (`lib/short-selling/index.ts`, `app/api/short-selling/route.ts`, `app/short-selling/page.tsx`):
- `scanShortCandidates()` — scans full stock universe for bearish setups
- 11 bearish signal categories: price drop, below 20/50/200 DMA, RSI, MACD histogram + crossover, volume surge on down day, death cross, negative 1M/3M momentum, 52-week low proximity, breakdown pattern, below lower Bollinger Band, declining 50 DMA slope
- Scores 0–100 with urgency classification: FLASH_SHORT (≥75), SHORT_CANDIDATE (≥55), WATCH_FOR_SHORT (≥40)
- Key levels: resistance, support, stop loss, target with risk:reward ratio
- Processes stocks in batches of 10 with `Promise.allSettled`, 15-minute TTL cache
- Page has nested dropdown filters: Price range (6 presets), Category (urgency level), Sort (6 options)
- Grouped display (Flash/Candidate/Watch) when unfiltered, flat grid when filtered
- Navbar: placed in Intelligence section (not Investor Tools)

**IPO SME/Mainboard sections** (`app/ipo/page.tsx`, `lib/ipo-intelligence/scraper.ts`):
- Filter tabs: All IPOs / Mainboard / SME — applied across all status sections (Open, Upcoming, Listed)
- Board classification: from `ipo_type` field (ipowatch.in), inferred from issue size when unavailable (≥100Cr = Mainboard)
- `liveIPOToEntry()` now passes `ipo_type` as a direct field instead of embedding in `notes`
- Board badges on each IPO card (purple for SME, blue for Mainboard)
- IPO type selector added to Add IPO form
- Data Sources section at bottom of page documenting investorgain.com (primary GMP), ipowatch.in (fallback), classification logic, GMP disclaimer

---

### 2026-07-30 — Entry Plan, Exit Plan tolerance, IPO auto-fetch, portfolio fixes

**Entry Plan Engine** (`lib/entry-plan.ts`, `app/api/entry-plan/route.ts`):
- `computeEntryPlan(ticker)` — mirrors Exit Plan with inverted signal polarity
- 5 readiness levels: BUY_NOW, SCALE_IN, WAIT_FOR_PULLBACK, WAIT_FOR_CONFIRMATION, AVOID
- 10 signal categories (MA crossovers, RSI, MACD, volume, support/resistance, etc.)
- Entry zones (aggressive/ideal/conservative), position sizing guide, accumulation milestones
- `EntryPlanCard` UI component in stock detail page with collapsible sections

**Exit Plan tolerance** (`lib/exit-plan.ts`, `app/api/exit-plan/route.ts`):
- `classifyUrgency()` now accepts `lossTolerance` parameter (default 15%)
- Dampening factor: `0.5 + 0.5 * (|pnlPct| / tolerance)` — halves urgency at 0% loss, full at tolerance limit
- UI: configurable tolerance input in stock detail Exit Plan section
- Prevents premature EXIT NOW alerts for small unrealized losses within user's risk appetite

**IPO auto-fetch with live GMP** (`lib/ipo-intelligence/scraper.ts`):
- Scrapes investorgain.com for live IPO data (current, upcoming, listed)
- Fallback to ipowatch.in if primary source fails
- GMP (Grey Market Premium) rates with color coding in IPO dashboard
- `?action=live` API endpoint, 30-minute TTL cache

**Recommendations page enhancements** (`app/recommendations/page.tsx`):
- Ownership badges: "In Portfolio" / "In Watchlist" for each stock
- "Hold" relabeled to "Neutral" for stocks not in portfolio
- "+ Watchlist" quick-add button for unowned stocks
- "Consider adding to portfolio" hint for Buy-rated unowned stocks

**Portfolio access unification** (`lib/transactions.ts`, `lib/exit-plan.ts`):
- `getAllPositions()` now merges legacy `holdings` table entries that lack transactions
- Exit Plan falls back to `getPosition()` (transactions-based) when `holdings` table has no match
- Ensures all features (correlation, risk-simulator, smart-alerts, dividends, etc.) see complete portfolio

**Stock autocomplete with live recommendations** (`components/AddHoldingForm.tsx`, `app/watchlist/page.tsx`):
- Symbol autocomplete dropdown using `/api/markets/search` with keyboard navigation
- 800ms debounced live recommendation preview (Buy/Hold/Sell badge with score and reasoning)
- Applied to both portfolio Add Holding form and watchlist Add Symbol form

**PWA icon setup** (`public/manifest.json`, `app/layout.tsx`):
- PWA manifest with icon configuration
- Explicit `<head>` tags for favicon, apple-touch-icon, manifest link, theme-color

---

### 2026-07-19 — Architecture documentation update

- Corrected Copilot intent count from 13 → 19 in lib/ tree, Built section, and Tier 3 changelog
- Expanded Copilot handler list to include all 6 new Tier 3/4 intents
- Updated Navbar description: 6 sections (was 5), includes Investor Tools
- Added **Known data limitations** section documenting MoneyControl staleness,
  NSE Bulk/Block deal gaps, Insider Activity placeholder data, Alpha Vantage constraints

---

### 2026-07-19 — MoneyControl RSS fix

MoneyControl's native RSS feeds (`MCtopnews.xml`, `marketreports.xml`) were
abandoned circa October 2016 and return stale data ~817 days old.

**`lib/news.ts`**:
- Removed dead `GENERAL_FEEDS` entries for the two MoneyControl RSS URLs
- Added `MONEYCONTROL_GOOGLE_FEEDS` — 2 Google News RSS searches scoped to
  `site:moneycontrol.com` (markets and stock market india queries)
- `fetchGeneralMarketNews()` now fetches these alongside existing RSS feeds
- `fetchMoneyControlSearch(ticker)` switched from `moneycontrol.com/rss/news.xml?query=`
  (also dead) to `news.google.com/rss/search?q=site:moneycontrol.com <ticker>`

**Files modified**: `lib/news.ts`

---

### 2026-07-19 — Tier 2 & Tier 3: Advanced Market Intelligence + AI Research & Productivity

Added 10 new modules across two tiers. All modules follow the global rule: never
duplicate recommendation/scoring/technical-analysis logic — every module consumes
existing engine outputs only.

**Tier 2 — Advanced Market Intelligence Layer (5 modules):**

**Earnings Intelligence Engine** (`lib/earnings/`, `app/earnings/`):
- `generateEarningsReport(ticker)` consumes financials, fundamentals, recommendation
- Quality score (0–100), quarterly history, surprise detection (beat/miss/inline)
- Trend analysis (linear slope, stddev), signal classification, recommendation impact
- UI: Ticker input, quality score breakdown, surprise cards, trend mini-charts, signals

**Sector Rotation Intelligence** (`lib/sector-rotation/`, `app/sector-rotation/`):
- `generateSectorRotation()` tracks 12 NSE sectors (~75 tickers)
- Momentum scoring (1W/1M/3M/6M returns), rotation signal detection
- Market phase (risk-on/risk-off/rotation/consolidation), sector outlooks
- UI: Auto-loads, phase banner, heatmap table, momentum cards, industry rankings

**Portfolio Risk Simulator** (`lib/risk-simulator/`, `app/risk-simulator/`):
- `runSimulation(scenarioId, overrides?)` with 8 preset scenarios
- Sector sensitivity matrices for per-holding impact calculation
- Stress scores, recovery estimates, diversification effectiveness
- UI: Scenario cards with icons, parameter inputs, impact dashboard, holdings table

**Correlation Intelligence Engine** (`lib/correlation/`, `app/correlation/`):
- `generateCorrelationReport()` computes Pearson correlations across holdings
- Risk cluster detection (threshold 0.6), rolling correlations (30/60/90d windows)
- Diversification insights with actionable suggestions
- UI: Color-coded matrix, highly/least correlated pairs, risk clusters, sector correlations

**Smart Alert Engine** (`lib/smart-alerts/`, `app/smart-alerts/`):
- `generateSmartAlerts()` detects 10 alert categories across portfolio
- Priority levels (critical/high/medium/low) with affected tickers, suggested actions
- UI: Summary cards, category filter chips, priority-sorted alert list

**Tier 3 — AI Research & Productivity Layer (5 modules):**

**AI Copilot** (`lib/copilot/`, `app/copilot/`):
- `processQuery(query, conversationId?)` with regex-based intent routing (19 intents)
- Handlers orchestrate: portfolio, stock analysis, comparison, risk, sectors, alerts,
  earnings, correlations, diversification, research notes, macro, opportunities,
  watchlist analysis, journal query, dividend analysis, insider activity, IPO query, multi-agent analysis
- Persistent conversation history in `copilot_conversations` table
- UI: Chat interface, suggestion chips, conversation sidebar, message history

**AI Research Notebook** (`lib/research-notebook/`, `app/research-notebook/`):
- CRUD operations with 9 note categories, tags, linked tickers, favorite/archive
- `summarizeNote(content)` extracts key_points, action_items, sentiment
- UI: Split-pane (list + detail), create/edit modal, search/filter/sort

**RAG Knowledge Base** (`lib/knowledge-base/`, `app/knowledge-base/`):
- `addDocument` with text chunking (500 chars, paragraph-aware)
- `searchKnowledge` with BM25-style term frequency scoring across chunks
- 8 document types, linked tickers for filtering
- UI: Add document form, search with results, document list with detail viewer

**AI Report Generator** (`lib/report-generator/`, `app/reports/`):
- `generateReport(type, ticker?)` dispatches to 8 report generators
- Report types: company analysis, portfolio review, sector review, opportunity report,
  risk assessment, earnings review, watchlist review, market outlook
- Sections: text, tables, metrics grids, lists
- UI: Type selection cards, ticker input, rendered report with formatted sections

**Strategy Builder** (`lib/strategy-builder/`, `app/strategy-builder/`):
- CRUD + `runStrategy(id)` scanning 50-stock universe
- 13 rule fields, 5 operators, condition groups with AND/OR logic
- Evaluates against live quote, fundamentals, and recommendation data
- UI: Visual rule builder with groups, saved strategies list, run results table

**Database** (`lib/schema.ts`): 4 new tables — `research_notes`, `knowledge_docs`,
`saved_strategies`, `copilot_conversations`.

**Navigation** (`components/Navbar.tsx`): Added "AI & Productivity" sidebar section
with 5 links (AI Copilot, Research Notebook, Knowledge Base, Report Generator,
Strategy Builder). Left-side hamburger/sidebar preserved.

**Files created**: 20 type/service files in `lib/`, 10 API routes in `app/api/`,
10 UI pages in `app/`, schema additions.
**Files modified**: `lib/schema.ts`, `components/Navbar.tsx`.

### 2026-07-19 — Tier 3 Investor Productivity Layer + Tier 4 Multi-Agent AI System

Implemented 5 new Tier 3 productivity modules and a Tier 4 Multi-Agent AI system.
All modules are pure orchestration/intelligence layers — they consume existing
services and never duplicate recommendation, scoring, or analytics logic.

**Tier 3 — Investor Productivity Layer:**

**AI Watchlist Manager** (`lib/watchlist-manager/`, `app/watchlist-manager/`):
- `getWatchlistAnalysis()` consumes `getRecommendation()`, `getProvider().getQuote()`
- Stock classification (momentum/value/growth/dividend/turnaround/speculative/defensive)
- Priority ranking, health scoring (diversification 30% + quality 40% + opportunities 30%)
- Folder/metadata CRUD with tags, target prices, alert toggles
- Sector exposure analysis
- UI: 5 summary cards, filter strip, stock list with detail panel, sector bars

**Investment Journal** (`lib/investment-journal/`, `app/journal/`):
- Full CRUD with `createEntry`, `updateEntry`, `deleteEntry`, `searchEntries`
- 7 entry types, 6 moods, 8 categories, confidence before/after tracking
- `generateSummary()` — common mistakes, lessons, mood distribution, behavior insights
- `generateMonthlyReview(year, month)` — monthly performance summaries
- UI: Entry list with search/filter, editor with all fields, AI summary panel

**Dividend Intelligence** (`lib/dividend-intelligence/`, `app/dividends/`):
- `analyzeDividend(ticker)` consumes `getFundamentals()`, `getQuote()`, `getRecommendation()`
- Consistency, sustainability, growth rating estimation
- `analyzePortfolioDividends()` consumes `fetchPortfolioSnapshot()`, `buildHoldingInsights()`
- `screenDividendStocks()` scans 15 known high-yield Indian stocks
- 10-year reinvestment projection at 8% growth
- UI: 3 tabs — Stock Analysis, Portfolio Income, Dividend Screener

**Insider Activity Intelligence** (`lib/insider-activity/`, `app/insider/`):
- `analyzeInsiderActivity(ticker)` consumes `getFundamentals()`, `getQuote()`, `getRecommendation()`
- Shareholding pattern, ownership trends, pledge data, insider signals
- Bullish/bearish/neutral signal generation with significance levels
- Uses synthetic data as placeholder (free insider data APIs unavailable)
- UI: Shareholding bars, ownership trends table, pledge data, signals list

**IPO Intelligence Platform** (`lib/ipo-intelligence/`, `app/ipo/`):
- Full CRUD for IPO entries with all key fields
- `getIPODashboard()` groups by status, calculates YTD performance stats
- `analyzeIPO(id)` — listing gain, subscription, allotment probability, AI verdict
- UI: Add form, analysis modal with verdict badge, dashboard sections

**Tier 4 — Multi-Agent AI System:**

**Multi-Agent System** (`lib/multi-agent/`, `app/multi-agent/`):
- 10 specialized agents, each delegating to existing services:
  - Technical/Fundamental/Valuation/Risk → `computeScoring()` + `factors`
  - Macro → `computeScoring()` + `market_context.regime`
  - Portfolio → `buildHoldingInsights()`
  - Dividend → `analyzeDividend()`
  - Research → `getRecommendation()`
  - News/Sentiment → `computeScoring()` + `factors.sentiment`
- `orchestrate(config)` runs all agents in parallel via `Promise.all`
- Conflict detection: finds agent pairs with opposing signals
- Confidence-weighted consensus scoring
- Recommended action (BUY/SELL/HOLD) based on signal + confidence threshold
- UI: Ticker input, consensus banner, 10-agent grid, expanded detail, conflicts, key findings/risks

**AI Copilot Enhancement** (`lib/copilot/`):
- Added 6 new intents: `watchlist_analysis`, `journal_query`, `dividend_analysis`,
  `insider_analysis`, `ipo_query`, `multi_agent_analysis`
- Updated `CopilotIntent` type (13 → 19 intents)
- Updated `intent-router.ts` with regex patterns for all new intents
- New handler functions consuming the new Tier 3/4 services

**Navigation** (`components/Navbar.tsx`): Added new "Investor Tools" sidebar section
with 5 links (Watchlist Manager, Investment Journal, Dividend Intelligence,
Insider Activity, IPO Intelligence). Added Multi-Agent Analysis to AI & Productivity section.

**Database** (`lib/schema.ts`): 5 new tables — `journal_entries`, `watchlist_folders`,
`watchlist_metadata`, `ipo_watchlist`, `agent_results`.

**Files created**: 14 type/service files in `lib/`, 6 API routes in `app/api/`,
6 UI pages in `app/`.
**Files modified**: `lib/schema.ts`, `lib/copilot/types.ts`, `lib/copilot/intent-router.ts`,
`lib/copilot/index.ts`, `components/Navbar.tsx`.

### 2026-07-18 — Moving Average Scanner & MA-Aware Recommendations

Added a Moving Average Scanner page and integrated MA crossover signals into
the recommendation engine's per-horizon scoring.

**New page: `app/ma-scanner/page.tsx`** — Moving Average crossover scanner:
- Tabs for 20 DMA / 50 DMA / 100 DMA / 200 DMA
- Universe selector: Watchlist, Holdings, Nifty 50, Nifty Next 50, Midcap Select, NSE Liquid 50
- Per-stock display: LTP, SMA value, distance from MA (%), crossover badges (Crossed Above / Below)
- Visual proximity bars showing how far price is from each MA
- Filter strip: All, Crossed Above, Crossed Below, Near MA (within 2%)
- Summary counts: above/below/crossed above/crossed below/near
- Sorted by crossovers first, then proximity (nearest to MA first)
- Crossed stocks highlighted with yellow background

**New API: `app/api/ma-scanner/route.ts`** — MA crossover scanner endpoint:
- `GET /api/ma-scanner?universe=nifty50` — scans a stock universe
- Computes SMA 20/50/100/200 from 1-year OHLCV data
- Detects recent crossovers within last 5 trading sessions (above/below)
- Returns distance from each MA as percentage
- Bounded concurrency (4 parallel) to respect rate limits

**Modified: `lib/scoring.ts`** — MA crossover integration into horizon scoring:
- New `integrateMASignals()` function adjusts combined score per horizon:
  - **Short-term**: 20-day SMA primary signal (up to ±12 pts), 50-day SMA secondary (±4 pts),
    20/50 crossover (±3 pts)
  - **Medium-term**: 50-day SMA primary (up to ±10 pts), 200-day SMA support (±3 pts)
  - **Long-term**: 200-day SMA dominant signal (up to ±15 pts), 200 SMA slope (±3 pts)
- Adjustments proportional to distance from MA (not just above/below)
- Applied after weight redistribution and relative strength, before Buy/Hold/Sell threshold

**Modified: `components/Navbar.tsx`** — Added "MA" nav link.

**Modified: `app/api/ma-scanner/route.ts`** — Added single-ticker mode via `?ticker=SYMBOL`
for use on stock detail pages without scanning a full universe.

**Modified: `app/stock/[symbol]/page.tsx`** — Added Moving Averages section:
- Fetches MA data on page load via `/api/ma-scanner?ticker=SYMBOL`
- Shows 20/50/100/200 DMA values with price, distance %, above/below badges
- "Near" badge when price is within 2% of a MA
- "Crossed ▲/▼" badge for recent crossovers (within 5 sessions)
- Visual proximity bars showing distance from each MA

**Files created**: `app/ma-scanner/page.tsx`, `app/api/ma-scanner/route.ts`
**Files modified**: `lib/scoring.ts`, `components/Navbar.tsx`, `app/api/ma-scanner/route.ts`, `app/stock/[symbol]/page.tsx`

### 2026-07-14 — Post-V2: Feature Enhancements & Bug Fixes

Full market recommendations, expanded stock universes, LLM fallback, chart
improvements, and several bug fixes.

**New page: `app/recommendations/page.tsx`** — Full market recommendation scanner:
- Universe selector: Watchlist, Holdings, Nifty 50, Nifty Next 50, Midcap Select, NSE Liquid 50
- Ranked results with score bars, confidence, rank numbers
- Clickable Buy/Hold/Sell summary strip for filtering
- Expandable cards with reasoning, strengths, concerns, "View full analysis" link
- Default universe: Nifty 50

**Expanded universes** (`lib/universe.ts`):
- Added `NIFTY_NEXT_50` (50 stocks) and `MIDCAP_SELECT` (50 stocks) arrays
- New `UniverseSource` types: `nifty_next50`, `midcap`
- All universe-consuming pages updated (Recommendations, Opportunities, Recommend API)

**LLM fallback** (`lib/chatbot/llm.ts`):
- Added `groqProvider` implementing `LLMProvider` interface
- Groq uses `https://api.groq.com/openai/v1/chat/completions` with Bearer auth
- Default model: `llama-3.3-70b-versatile`
- `generateResponse()` now auto-falls back: if primary fails and fallback key exists, tries the other provider
- New env var: `GROQ_API_KEY` (optional)

**Chart line mode** (`components/PriceChart.tsx`):
- Added AreaSeries for Google Finance-style line chart alongside CandlestickSeries
- Toggle buttons with SVG icons for line vs candle mode
- Default mode: line. Both series always loaded, visibility toggled via `applyOptions()`

**Dashboard enhancements** (`app/page.tsx`):
- 6 index cards: NIFTY 50, SENSEX, BANK NIFTY, FIN NIFTY, NIFTY MIDCAP, NIFTY IT
- Added `NIFTYIT: "^CNXIT"` and `NIFTYNEXT50` to index aliases
- 30-second refresh (was 120s)
- 6 nav cards: Recommendations, Portfolio, Watchlist, Scan, News, Explore
- Absolute change display alongside percentage

**Watchlist inline recs** (`app/watchlist/page.tsx`):
- "Analyse All" button calls `/api/recommend?universe=watchlist`
- Each stock card shows colored Buy/Hold/Sell badge with score inline

**Portfolio Review history** (`app/portfolio-review/page.tsx`):
- Loads past recommendation history from `/api/rec-history` for each holding on mount
- Shows "Past Signals" section in expanded review cards
- Shows "Past Recommendation History" section before running a review

**Stock detail auto-refresh** (`app/stock/[symbol]/page.tsx`):
- 30-second auto-refresh for quote data via `setInterval`

**Bug fixes**:
- **Analytics "No holdings yet"**: API now merges `holdings` table with `transactions`-based positions. Previously only read from `transactions` table, missing stocks added via simple holdings POST.
- **NaN sanitization**: Analytics API response sanitized with `safe()` helper for NaN/Infinity values.
- **TCS notification spam**: `lib/alerts.ts` now filters alerts to only watchlist + holdings tickers.
- **Recommend API**: Replaced hardcoded watchlist/holdings logic with `getUniverse(source)` supporting all universe types.

**Navigation**: Added "Recs" link to Navbar.

**Files created**: `app/recommendations/page.tsx`
**Files modified**: `lib/universe.ts`, `lib/chatbot/llm.ts`, `lib/markets.ts`,
`lib/alerts.ts`, `components/PriceChart.tsx`, `components/Navbar.tsx`,
`app/page.tsx`, `app/watchlist/page.tsx`, `app/portfolio-review/page.tsx`,
`app/stock/[symbol]/page.tsx`, `app/opportunities/page.tsx`,
`app/api/analytics/route.ts`, `app/api/recommend/route.ts`,
`.env.local`, `.env.example`

### 2026-07-14 — V2 Stabilization: Production Release Preparation

Comprehensive code quality, performance, reliability, and testing pass across the
entire codebase. No new features — focus on optimization, stabilization, and polish.

**Type consolidation** — eliminated 11 duplicated type definitions:
- `lib/scoring.ts`: 7 types (`FactorScore`, `FactorBreakdown`, `Horizon`,
  `HorizonResult`, `TechnicalDetails`, `MarketContext`, `RelativeStrengthOutput`)
  now re-exported from `lib/types.ts` instead of redefined.
- `lib/recommend.ts`: `Recommendation` interface now imported from `lib/types.ts`.
- `lib/markets.ts` and `lib/data-providers/types.ts`: `OHLCVBar` now re-exported
  from `lib/indicators.ts` (single source of truth).

**Performance module deduplication** — extracted shared utilities:
- New file `lib/performance/utils.ts`: `round()`, `avg()`, `capitalize()`, `stdDev()`
  consolidated from 6 files where they were duplicated.
- All performance modules updated to import from `./utils`.

**Caching improvements** — `lib/performance/history.ts` rewritten:
- Deduplicated two nearly-identical Yahoo price fetch functions into single
  `fetchYahooDailyCloses()`.
- Added `cached()` wrapper with 10-minute TTL for `fetchPriceHistory()` and
  `fetchNiftyHistory()`.

**Dead code removal**:
- `lib/markets.ts`: removed `inrFmt()` and `compactNum()` (duplicated `lib/format.ts`).

**Error handling improvements**:
- `lib/snapshots.ts`: descriptive comment on empty NIFTY quote catch block.
- `lib/portfolio-ai/insights.ts`: descriptive comments on two empty catch blocks.
- `lib/research/report.ts`: added error logging to LLM enhancement catch block.

**Bug fix** — `lib/performance/diagnostics.ts`: added missing `buildRecommendationSummary()`
function that was called but never defined (TypeScript caught this at compile time).

**Testing infrastructure** — comprehensive test suite:
- Added Vitest 4.x as dev dependency with `npm test` / `npm run test:watch` scripts.
- `vitest.config.ts`: Node environment, `@/` path alias, explicit include list.
- 10 test files covering: Technical Intelligence, Fundamental Intelligence,
  Performance Metrics, Calibration Dashboard, Chatbot Guards, Trade Setup,
  Trade Plan, Exit Review, Cache, and Format utilities.
- **153 tests, all passing.** Zero TypeScript errors (`npx tsc --noEmit` clean).

**Files created**: `lib/performance/utils.ts`, `vitest.config.ts`, 10 test files
in `tests/`.

**Files modified**: `lib/scoring.ts`, `lib/recommend.ts`, `lib/markets.ts`,
`lib/data-providers/types.ts`, `lib/performance/history.ts`, `lib/performance/evaluator.ts`,
`lib/performance/metrics.ts`, `lib/performance/statistics.ts`,
`lib/performance/factor-analysis.ts`, `lib/performance/confidence.ts`,
`lib/performance/diagnostics.ts`, `lib/snapshots.ts`, `lib/portfolio-ai/insights.ts`,
`lib/research/report.ts`, `package.json`.

### 2026-07-14 — Phase 23: AI Recommendation Calibration Dashboard

Built a calibration diagnostics layer on top of the Performance Analytics Engine.
Analyzes why recommendations succeeded or failed, identifies strongest and weakest
factors, generates explainable calibration suggestions. Advisory only — never
modifies scoring weights automatically.

**New files in `lib/performance/`:**

**`lib/performance/factor-analysis.ts`** — Deep factor diagnostics:
- `analyzeFactors(recs)` → `FactorAnalysisResult`
- `FactorReliability`: per-factor sample size, avg score when correct vs wrong,
  score spread, correlation, false positive/negative rates, reliability grade (A–F)
- `FactorInteraction`: pairwise factor analysis — agreement rate, synergy score,
  both-high success vs disagreement success
- `FactorByHorizon`: per-factor correlation and avg return across short/medium/long
- `FactorByCallType`: per-factor score spread for Buy/Hold/Sell signals
- `FalseSignal`: detects factors that score high but fail (false positive) or
  score low but succeed (false negative), with common tickers

**`lib/performance/confidence.ts`** — Confidence analytics:
- `analyzeConfidence(recs)` → `ConfidenceAnalysisResult`
- `ConfidenceBucket`: 5-bucket distribution (0-20, 20-40, ..., 80-100) with
  success rate, failure rate, avg return per bucket
- `ConfidenceCalibration`: expected vs actual success rate at 7 confidence levels,
  gap measurement, overall calibration error
- `DataQualityImpact`: 5-bucket analysis of how data quality affects outcomes
- `ConfidenceByContext`: high vs low confidence performance by horizon and call type,
  with `confidence_adds_value` boolean
- `ConsistencyMetrics`: per-ticker recommendation stability — call changes,
  score volatility, dominant signal

**`lib/performance/diagnostics.ts`** — Calibration suggestions engine:
- `generateDiagnostics(recs, factorReliability, ...)` → `DiagnosticsSummary`
- `CalibrationSuggestion`: structured recommendations with id, category
  (weight/threshold/confidence/data_quality/regime/factor), severity (high/medium/low),
  evidence, current behavior, suggested direction, affected horizon
- Generates suggestions for: weak factors, high false positive rates, high false
  negative rates, unpredictive confidence, poor calibration, weak horizons,
  low data quality correlation with failure
- `RegimePerformance`: success rate and best/worst call type per score regime
- `ScoreThresholdAnalysis`: compares current Buy (65) and Sell (35) thresholds
  against empirically optimal thresholds
- `WorstMiss`: top 10 worst failures with per-factor scores and diagnosed cause

**`lib/performance/calibration.ts`** — Orchestrator:
- `generateCalibrationDashboard(options?)` → `CalibrationDashboard`
- Chains: analyzePerformance → analyzeFactors → analyzeConfidence → generateDiagnostics
- Returns unified dashboard with performance, factor analysis, confidence analysis,
  and diagnostics in a single call

**Modified: `lib/performance/index.ts`** — Added exports for all 4 new modules + types.

### 2026-07-14 — Phase 22: Recommendation Performance Analytics Engine

Built a performance evaluation engine that tracks recommendation outcomes across
investment horizons. Consumes recommendation history from `rec_history` table and
market price data to compute accuracy, returns, factor contributions, and benchmark
comparisons. Analytical only — does not modify recommendation logic.

**New directory: `lib/performance/`** — 7 files:

**`lib/performance/types.ts`** — Type definitions:
- `PerformanceAnalysis` — top-level result: overall accuracy, horizon performance,
  factor contributions, score bucket performance, benchmark comparison, summary
- `EvaluatedRecommendation` — single rec with price outcome, return, benchmark delta
- `CallAccuracy` — success/failure/neutral rates, avg return, max gain/loss
- `HorizonPerformance` — per-horizon breakdown with per-call-type accuracy
- `FactorContribution` — avg score in success vs failure, correlation with returns
- `ScoreBucketPerformance` — 6 score ranges with avg return and success rate
- `BenchmarkComparison` — portfolio vs NIFTY alpha and outperformance rate
- `PerformanceSummary` — headline, strengths, weaknesses, insights

**`lib/performance/history.ts`** — Data retrieval:
- `getAllRecHistory(tickers?, horizon?, from?, to?)` — filtered rec history from DB
- `getDistinctTickers()` — all tickers with recommendation history
- `fetchPriceHistory(symbol)` — 1-year daily closes from Yahoo Finance
- `fetchNiftyHistory()` — NIFTY 50 benchmark prices for relative return

**`lib/performance/evaluator.ts`** — Outcome evaluation:
- `evaluateRecommendations(history, priceMap, benchmarkPrices)` — maps each rec
  to its price outcome using horizon-appropriate forward windows (30d/90d/365d)
- Computes absolute return, benchmark return, relative return (alpha)
- Finds closest trading day within tolerance for weekends/holidays

**`lib/performance/metrics.ts`** — Core metrics:
- `computeCallAccuracy(recs)` — success/failure rates, avg/max return
- `classifyOutcome(call, return)` — Buy success if >2%, Sell success if <-2%,
  Hold success if within ±4%
- `computeCorrelation(xs, ys)` — Pearson correlation for factor analysis

**`lib/performance/statistics.ts`** — Aggregated analytics:
- `computeHorizonPerformance(recs)` — per-horizon with per-call breakdown
- `computeFactorContributions(recs)` — 5 factors: avg in success vs failure,
  correlation with returns, predictive value score
- `computeScoreBucketPerformance(recs)` — 6 buckets (0-20, 20-35, ..., 80-100)
- `computeBenchmarkComparison(recs)` — alpha vs NIFTY, outperformance rate
- `computeRecommendationStatistics(recs)` — call distribution, confidence, quality
- `generatePerformanceSummary(...)` — natural language strengths/weaknesses/insights

**`lib/performance/analyzer.ts`** — Main orchestrator:
- `analyzePerformance(options?)` → `PerformanceAnalysis` — full pipeline
- `analyzeTickerPerformance(ticker, horizon?)` — single-ticker convenience
- Fetches prices with bounded concurrency (3 parallel), handles missing data

**`lib/performance/index.ts`** — Public API re-exporting all modules + types.

### 2026-07-13 — Phase 21: AI Research Report Generator

Built a report generation pipeline that converts the structured Research Workspace
into professional investment reports. Supports markdown, structured JSON, and
print-ready (PDF-optimized) output. Optional LLM enhancement for readability
(with strict guardrails: never invent data, never change scores/calls).

**New files in `lib/research/`:**

**`lib/research/templates.ts`** — 14 section renderers:
- `renderSection(workspace, sectionId)` → `SectionOutput` (title, content, availability)
- `renderAllSections(workspace, sections?)` → renders all or selected sections
- Sections: executive_summary, business_overview, competitive_position, fundamental_analysis,
  technical_analysis, valuation, risk_analysis, opportunity_analysis, trade_plan,
  exit_strategy, peer_comparison, news_summary, investment_thesis, final_recommendation

**`lib/research/report.ts`** — Report generator:
- `generateReport(workspace, options?)` → `GeneratedReport`
- Options: sections selection, table of contents, disclaimer, LLM enhancement, format
- LLM enhancement: optional Gemini pass for readability (strict prompt: never invent data)

**`lib/research/export.ts`** — Export pipeline:
- `exportResearchReport(symbol, options?)` → `ExportResult`
- Formats: markdown, structured_json, print_ready (PDF-optimized)

### 2026-07-13 — Phase 20: Investment Research Workspace

Built a comprehensive research workspace that consolidates all platform
intelligence into a single structured research report for any stock.

**New directory: `lib/research/`** — 6 files:
- `types.ts` — 12 research section types
- `workspace.ts` — `generateResearchWorkspace(symbol)` orchestrator
- `sections.ts` — 12 section builder functions
- `peers.ts` — Peer comparison with sector-based matching
- `summary.ts` — Text summary generator
- `index.ts` — Public API

### 2026-07-12 — Phase 19: Proactive Portfolio Insights Engine

- `lib/portfolio-ai/insight-engine.ts` — `generateProactiveInsights()`: strengths, risks, alerts, opportunities
- `lib/portfolio-ai/alerts.ts` — Intelligent alert generation (risk, allocation, recommendation, exit, opportunity, performance)
- `lib/portfolio-ai/opportunities.ts` — 6 opportunity types within existing holdings

### 2026-07-12 — Phase 18: Portfolio AI Engine

- `lib/portfolio-ai/` — 7 files: analyzer, insights, allocation (HHI), risk, summary
- Health scoring from recommendation quality, diversification, risk, win rate
- Chatbot integration via `getPortfolioHealth()` tool

### 2026-07-12 — Phase 17: Chatbot UI

- `app/chat/page.tsx` — Full chat page with session management
- `components/chat/` — 14 components (header, window, input, message, actions, prompts, indicator, sidebar, 6 rich cards)
- `app/api/chat/route.ts` — Chat endpoint

### 2026-07-12 — Phase 16: Chatbot Orchestration Layer

- `lib/chatbot/router.ts` — 14 intents with keyword + regex matching
- `lib/chatbot/context-builder.ts` — Maps intents to backend tools
- `lib/chatbot/prompts.ts` — 8 prompt templates
- `lib/chatbot/llm.ts` — Provider-independent LLM abstraction (Gemini primary)
- `lib/chatbot/guards.ts` — 6 guardrail rules, fallback responses

### 2026-07-12 — Phase 15: Chatbot Tool Layer

- `lib/chatbot/` — 11 tools: analyzeStock, compareStocks, explainRecommendation, getOpportunityScan, getTradePlan, getExitReview, getRecommendationHistory, getPortfolioSummary, getPortfolioRisk, getPortfolioAllocation, getMarketContext

### 2026-07-12 — Phase 14: Trade Planning Engine

- `lib/trade-plan.ts` — Entry zone, stop loss, targets, R:R, horizon suggestion, confidence
- `lib/trade-types.ts` — EntryZone, StopLoss, Target, HoldingHorizon, TradePlan

### 2026-07-12 — Phase 13: Entry Readiness Engine

- `lib/trade-setup.ts` — Structured trade setup snapshot
- `lib/entry-readiness.ts` — 10-factor weighted entry score, STRONG_ENTRY → AVOID_ENTRY

### 2026-07-12 — Phase 12: Opportunity Classification Engine

- `lib/opportunity-rules.ts` — 10 classification categories as independent rules
- `lib/opportunity-classifier.ts` — Registry-based classification

### 2026-07-12 — Phase 11: Opportunity Scanner 2.0

- `lib/opportunities.ts` rewritten — Two-stage discovery (eligibility + ranking)
- `lib/opportunity-types.ts` — Expanded types with fundamental summary

### 2026-07-12 — Phase 10B: Long-term Business & Earnings Quality

- `lib/fundamentals/business-quality.ts` — Multi-year quality analysis (4 dimensions)
- `lib/fundamentals/earnings-quality.ts` — Cash-earnings alignment (4 dimensions)

### 2026-07-12 — Phase 10: Modular Fundamental Intelligence Engine

- `lib/fundamentals/` — 8 sub-modules: profitability, balance-sheet, growth, valuation-quality, consistency, business-quality, earnings-quality, common

### 2026-07-11 — Phase 9C: Unified Normalization Layer

- `lib/data-providers/models.ts` — Unified normalized models
- `lib/data-providers/normalizers.ts` — Provider → normalized conversion + merge functions

### 2026-07-11 — Phase 9B: Alpha Vantage Integration

- `lib/data-providers/alpha-client.ts` — Rate-limit-aware HTTP client
- `lib/data-providers/alpha-provider.ts` — Company overview, earnings, economic indicators

### 2026-07-11 — Phase 9: Market Data Provider Abstraction

- `lib/data-providers/` — MarketDataProvider interface, YahooProvider, centralized access

### 2026-07-11 — Phase 8C: Backtesting and Model Validation

- `lib/backtesting.ts` — Look-ahead-free backtesting, score buckets, regime-segmented stats, walk-forward calibration

### 2026-07-10 — Phase 8B: Opportunities Scanner + Portfolio Exit Review

- `lib/opportunities.ts` — Deterministic Opportunity Score (0-100), 15 setup tags, entry readiness
- `lib/exit-review.ts` — 9 evidence groups, 4 classifications (HOLD → EXIT_REVIEW)
- `lib/universe.ts` — Configurable stock universe

### 2026-07-10 — Phase 8A: Advanced Technical Intelligence, Market Regime, and Relative Strength

- `lib/indicators.ts` — ~40 indicators across 6 categories
- `lib/regime.ts` — NIFTY-based market regime detection
- `lib/relative-strength.ts` — RS vs NIFTY benchmark
- `lib/scoring.ts` rewritten — 6 signal families with context-aware interpretation

---

### 2026-07-10 — Phase 7.1: Accuracy and consistency pass

- Recommendation history persistence fix (await before response)
- Sentiment deduplication (Jaccard similarity)
- Insufficient-coverage fallback (< 3 articles → neutral)
- Mobile responsiveness improvements

---

### 2026-07-08 — Phase 7: 5-factor engine, horizons, transactions, analytics, thesis, alerts

- `lib/scoring.ts` — 5-factor engine replacing 60/40 model
- `lib/transactions.ts` — FIFO accounting, XIRR
- `lib/rec-history.ts` — Recommendation history persistence
- `lib/alert-rules.ts` — 9 rule types with cooldowns
- `app/analytics/page.tsx` — Portfolio analytics page
- `app/stock/[symbol]/page.tsx` — Horizon tabs, factor grid, thesis, alerts

---

### 2026-07-05 — Phase 6: P&L history, NIFTY benchmark, alerts, market overview, calendar

- `lib/schema.ts` — Auto-migration (portfolio_snapshots, signal_state, alerts)
- `lib/snapshots.ts` — Daily portfolio snapshots
- `lib/alerts.ts` — Signal-change alerts + Telegram push
- `components/AlertsBell.tsx` — Bell icon with unread badge
- `components/PnlHistoryChart.tsx` — P&L chart with NIFTY benchmark toggle
- `components/EventsCalendar.tsx` — Upcoming earnings/dividend dates

### 2026-07-05 — Phase 5: Universal stock terminal, multi-source news, Buy Ideas

- `lib/yahoo.ts` — Cookie/crumb session, searchSymbols, fetchFundamentals, fetchFinancials, fetchOHLC
- `app/stock/[symbol]/page.tsx` — Universal stock detail page
- `components/PriceChart.tsx` — Candlestick + volume chart
- `components/SearchBox.tsx` — Debounced search in navbar
- `lib/news.ts` — Multi-source RSS aggregation
- `components/BuyIdeas.tsx` — Proactive watchlist recommendations

### 2026-06-28 — Phase 4: Auto-refresh, sorting, charts, dark mode

- Dark mode toggle (class-based, localStorage persistence)
- Auto-refresh (holdings 2min, watchlist 2min, news 5min)
- Sorting (5 options on holdings), filtering (All/Stocks/Crypto on watchlist)
- `components/Sparkline.tsx`, `components/AllocationChart.tsx`

### 2026-06-28 — Phase 3: Error handling, navigation, watchlist & news UI

- `components/Navbar.tsx`, `components/ErrorBanner.tsx`
- `app/watchlist/page.tsx`, `app/news/page.tsx`

---

### 2026-06-28 — Phase 2: Reliability & performance

- `lib/cache.ts` — In-memory TTL cache
- Gemini structured output (`responseMimeType: "application/json"`)

---

### 2026-06-28 — Phase 1: Unified portfolio dashboard + holdings edit

- Card-based portfolio dashboard with live P&L and recommendations
- Component architecture: HoldingCard, PortfolioSummary, AddHoldingForm, ScoreBar, AnalysisProgress
- `lib/types.ts`, `lib/format.ts`
- Holdings PATCH endpoint

---

### 2026-06-21 — Initial build (full session)

- Project setup (cleanup from Galaxy CMO dashboard)
- Market data APIs (Yahoo Finance, CoinGecko)
- Holdings CRUD, watchlist CRUD
- `lib/news.ts` — RSS aggregation
- `lib/sentiment.ts` — Gemini sentiment scoring
- `lib/recommend.ts` — Initial recommendation engine (60/40 technical/sentiment)
