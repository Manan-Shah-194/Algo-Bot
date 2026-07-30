# Stock Advisor — Architecture

## Purpose

A personal stock-holdings analysis and advisory tool focused on Indian markets
(NSE/BSE). Analyzes five factors — technical, fundamental, valuation, sentiment,
and risk — to produce horizon-aware Buy/Hold/Sell recommendations (Short/Medium/
Long term) with confidence scores for each holding. Tracks transactions with FIFO
accounting, computes XIRR and portfolio risk metrics, and fires price/indicator
alerts.

**This is NOT an auto-trading bot.** It never places orders or connects to a
broker. It is advisory only — the user reads the recommendation and acts on it
manually.

## Tech stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 14.2.x |
| Language | TypeScript | 5.5 |
| Database | Turso (libSQL) | `@libsql/client` 0.14.x |
| RSS parsing | rss-parser | latest |
| Sentiment LLM | Google Gemini 2.5 Flash (primary), Groq llama-3.3-70b (fallback) | via REST API |
| Charting | lightweight-charts (TradingView OSS) | 5.2.x |
| UI library | React | 18.3 |
| Styling | Tailwind CSS | 3.4 |
| Testing | Vitest | 4.1.x |
| Build tooling | PostCSS, Autoprefixer | — |

`@libsql/client` is marked as a server-external package in `next.config.js`
so it stays out of the client bundle.

## File structure

```
.
├── app/
│   ├── globals.css                 # Tailwind directives + base body styles
│   ├── layout.tsx                  # Root layout (imports globals.css, includes Navbar)
│   ├── page.tsx                    # Landing page — index strip, movers, headlines, nav cards
│   ├── analytics/page.tsx          # Portfolio analytics — XIRR, Sharpe, drawdown, sector allocation
│   ├── holdings/page.tsx           # Portfolio dashboard — orchestrates components + data fetching
│   ├── watchlist/page.tsx          # Watchlist UI — stocks & crypto with live prices
│   ├── news/page.tsx               # News UI — general headlines + per-ticker sentiment search
│   ├── opportunities/page.tsx      # Opportunities scanner — ranked stock opportunities with
│   │                               #   classification, setup tags, entry readiness
│   ├── recommendations/page.tsx    # Full market recommendations — universe selector
│   │                               #   (Nifty 50/Next 50/Midcap/Liquid 50), ranked results
│   │                               #   with score bars, Buy/Hold/Sell filter strip
│   ├── portfolio-review/page.tsx   # Portfolio exit review — holdings grouped by severity
│   │                               #   (Exit Review / Reduce / Watch / Hold)
│   ├── backtesting/page.tsx        # Backtesting dashboard — score bucket performance tables,
│   │                               #   regime breakdown, signal family validation, threshold calibration
│   ├── ma-scanner/page.tsx          # Moving Average Scanner — 20/50/100/200 DMA crossover
│   │                               #   detection, proximity bars, filter by crossed/near
│   ├── chat/page.tsx               # AI Chat — conversational interface over platform engines
│   ├── earnings/page.tsx           # Earnings Intelligence — quality score, surprises, trends, signals
│   ├── sector-rotation/page.tsx    # Sector Rotation — market phase, leaders/laggards, heatmap, momentum
│   ├── risk-simulator/page.tsx     # Risk Simulator — 8 preset scenarios, impact analysis, recovery
│   ├── correlation/page.tsx        # Correlation — matrix, risk clusters, diversification score
│   ├── smart-alerts/page.tsx       # Smart Alerts — priority-filtered alerts with category chips
│   ├── copilot/page.tsx            # AI Copilot — conversational chat with intent routing
│   ├── research-notebook/page.tsx  # Research Notebook — CRUD notes with categories, tags, tickers
│   ├── knowledge-base/page.tsx     # Knowledge Base — document upload, search, chunk viewer
│   ├── reports/page.tsx            # Report Generator — 8 report types with section rendering
│   ├── strategy-builder/page.tsx   # Strategy Builder — visual rule builder, save, run, results
│   ├── watchlist-manager/page.tsx  # AI Watchlist Manager — folder/tag/priority, health score, sector exposure
│   ├── journal/page.tsx            # Investment Journal — CRUD entries, mood/confidence tracking, AI summary
│   ├── dividends/page.tsx          # Dividend Intelligence — stock analysis, portfolio income, screener
│   ├── insider/page.tsx            # Insider Activity Intelligence — shareholding, pledge, FII/DII, signals
│   ├── ipo/page.tsx                # IPO Intelligence — dashboard, analysis, CRUD, verdict engine
│   ├── multi-agent/page.tsx        # Multi-Agent AI Analysis — 10 agents, orchestrator, consensus
│   ├── stock/[symbol]/page.tsx     # Universal stock detail — chart, fundamentals, financials,
│   │                               #   news, horizon tabs, factor breakdown, thesis, alerts,
│   │                               #   MA section, exit plan with urgency/signals/stops/targets
│   └── api/
│       ├── chat/route.ts           # POST — AI chatbot endpoint (orchestrate query)
│       ├── holdings/route.ts       # GET/POST/PATCH/DELETE — portfolio holdings CRUD
│       ├── news/route.ts           # GET              — market news + ticker sentiment
│       ├── recommend/route.ts      # GET              — 5-factor recommendations (fires rec history)
│       ├── transactions/route.ts   # GET/POST/DELETE  — transaction ledger + migrate action
│       ├── thesis/route.ts         # GET/POST/DELETE  — per-ticker investment thesis notes
│       ├── alert-rules/route.ts    # GET/POST/PATCH/DELETE — price & indicator alert rules
│       ├── rec-history/route.ts    # GET              — recommendation history with change diffs
│       ├── analytics/route.ts      # GET              — XIRR, max drawdown, Sharpe, beta, sector %
│       ├── opportunities/route.ts # GET              — opportunity scanner (universe, filters, ranked)
│       ├── exit-review/route.ts   # GET              — portfolio exit review for all holdings
│       ├── backtesting/route.ts  # GET ?tickers=    — historical backtest (bounded concurrency 2)
│       ├── exit-plan/route.ts   # GET ?ticker=X    — exit planning (urgency, signals, stops, targets)
│       ├── ma-scanner/route.ts  # GET ?universe=   — MA crossover scanner (20/50/100/200 DMA)
│       ├── earnings/route.ts   # GET ?ticker=X    — earnings intelligence report
│       ├── sector-rotation/route.ts # GET          — sector rotation analysis (12 NSE sectors)
│       ├── risk-simulator/route.ts  # GET ?scenario=X — stress test simulation (8 presets)
│       ├── correlation/route.ts     # GET          — portfolio correlation report
│       ├── smart-alerts/route.ts    # GET          — intelligent alert generation
│       ├── copilot/route.ts         # POST (query), GET (conversations), DELETE
│       ├── research-notes/route.ts  # GET/POST/PUT/DELETE — research notes CRUD + summarize
│       ├── knowledge-base/route.ts  # GET/POST/DELETE — document management + search
│       ├── reports/route.ts         # GET ?type=X   — report generation (8 types)
│       ├── strategies/route.ts      # GET/POST/PUT/DELETE + GET ?run=ID — strategy CRUD + execution
│       ├── watchlist-manager/route.ts # GET (analysis, folders, metadata), POST (folder, metadata), DELETE
│       ├── journal/route.ts         # GET/POST/PUT/DELETE — journal CRUD + summary + monthly review
│       ├── dividends/route.ts       # GET ?ticker= or ?action=portfolio|calendar|screener
│       ├── insider/route.ts         # GET ?ticker= — insider activity analysis
│       ├── ipo/route.ts             # GET/POST/PUT/DELETE — IPO CRUD + dashboard + analysis
│       ├── multi-agent/route.ts     # GET/POST ?ticker= — 10-agent orchestrated analysis
│       └── markets/
│           ├── quote/route.ts      # GET ?sym=X       — stock quote (Yahoo Finance)
│           ├── crypto/route.ts     # GET ?sym=X       — crypto quote (CoinGecko)
│           ├── scenario/route.ts   # GET ?sym=X       — technical scenario analysis
│           ├── search/route.ts     # GET ?q=X         — symbol search (any listed stock)
│           ├── fundamentals/route.ts # GET ?sym=X     — key stats & ratios (P/E, ROE, mcap…)
│           ├── financials/route.ts # GET ?sym=X       — annual income/balance/cashflow statements
│           ├── ohlc/route.ts       # GET ?sym=X&range= — candlestick data for charts
│           └── watchlist/route.ts  # GET/POST/DELETE   — symbol watchlist CRUD
├── components/
│   ├── chat/                       # AI Chat UI components
│   │   ├── ChatHeader.tsx          #   Header with status + clear button
│   │   ├── ChatWindow.tsx          #   Scrollable message list
│   │   ├── ChatInput.tsx           #   Auto-resizing input with send/stop
│   │   ├── ChatMessage.tsx         #   Message bubble with markdown rendering
│   │   ├── MessageActions.tsx      #   Copy + regenerate actions
│   │   ├── SuggestedPrompts.tsx    #   8 clickable prompt cards
│   │   ├── TypingIndicator.tsx     #   Animated loading dots
│   │   ├── ChatSidebar.tsx         #   Session info panel
│   │   ├── StockCard.tsx           #   Stock analysis summary card
│   │   ├── ComparisonCard.tsx      #   Multi-stock comparison table
│   │   ├── RecommendationCard.tsx  #   Recommendation with strengths/weaknesses
│   │   ├── OpportunityCard.tsx     #   Opportunity scan results card
│   │   ├── TradePlanCard.tsx       #   Trade plan with entry/stop/targets
│   │   └── PortfolioCard.tsx       #   Portfolio summary metrics card
│   ├── AddHoldingForm.tsx          # Form to add a new holding (ticker, exchange, qty, price)
│   ├── AnalysisProgress.tsx        # Floating progress bar during recommendation analysis
│   ├── BuyIdeas.tsx                # Watchlist scanner — ranked Buy/Hold/Sell ideas list
│   ├── ErrorBanner.tsx             # Reusable error message with optional retry button
│   ├── HoldingCard.tsx             # Expandable card: price, P&L, 5-factor grid, recommendation
│   ├── Navbar.tsx                  # Top navigation bar (Portfolio, Analytics, Watchlist, News)
│   ├── PortfolioSummary.tsx        # 4-card grid: invested, current, P&L, signal counts
│   ├── PriceChart.tsx              # Candlestick + line chart toggle (lightweight-charts) with ranges
│   ├── ScoreBar.tsx                # Reusable progress bar for technical/sentiment/combined scores
│   ├── SearchBox.tsx               # Debounced stock search dropdown → /stock/[symbol]
│   └── TransactionSection.tsx      # Transaction table with BUY/SELL/DIVIDEND badges, add form
├── lib/
│   ├── db.ts                       # Turso client singleton
│   ├── cache.ts                    # In-memory TTL cache for external API responses
│   ├── data-providers/             # Market data provider abstraction layer
│   │   ├── types.ts                #   Standardized data types (Quote, OHLCVBar, Fundamentals, etc.)
│   │   ├── provider.ts             #   MarketDataProvider interface (getQuote, getOHLCV, etc.)
│   │   ├── yahoo-provider.ts       #   YahooProvider — delegates to existing Yahoo/CoinGecko logic
│   │   ├── alpha-client.ts         #   Alpha Vantage HTTP client with rate limiting + error handling
│   │   ├── alpha-provider.ts       #   Alpha Vantage supplementary data (earnings, overview, econ)
│   │   ├── models.ts              #   Unified normalized models (NormalizedQuote, NormalizedFundamentals, etc.)
│   │   ├── normalizers.ts         #   Conversion functions: provider-specific → normalized models
│   │   └── index.ts                #   getProvider()/setProvider() + re-exports all types & normalizers
│   ├── fundamentals/               # Fundamental Intelligence Engine (modular, explainable)
│   │   ├── common.ts               #   Shared FundamentalSubScore type + statement helpers
│   │   ├── business-growth.ts      #   Revenue/earnings growth, growth trend & stability
│   │   ├── profitability.ts        #   ROE, ROA, ROCE, operating & net margins
│   │   ├── balance-sheet.ts        #   Debt/equity, current ratio, debt trend, stability
│   │   ├── valuation-quality.ts    #   PE/PB/PEG/earnings yield with sector thresholds
│   │   ├── consistency.ts          #   Multi-year earnings/revenue/FCF/margin stability
│   │   ├── business-quality.ts     #   Long-term business quality (growth/efficiency/BS/stability)
│   │   ├── earnings-quality.ts     #   Earnings quality (CFO/PAT, cash gen, FCF, conversion)
│   │   └── index.ts                #   computeFundamentalIntelligence() — combines sub-scores
│   ├── format.ts                   # INR formatting, sign prefix, call color mappings
│   ├── indicators.ts               # Reusable technical indicator library (~40 indicators):
│   │                               #   SMA, EMA, RSI, MACD, ADX, ATR, Bollinger Bands, ROC,
│   │                               #   OBV, volume ratio/trend, realized volatility, S/R levels
│   ├── regime.ts                   # Market regime detection from NIFTY 50 OHLCV data;
│   │                               #   classifies: STRONG_BULL/BULL/SIDEWAYS/BEAR/STRONG_BEAR/HIGH_VOLATILITY
│   ├── relative-strength.ts        # Relative strength vs NIFTY over 1M/3M/6M/12M;
│   │                               #   classifies: MARKET_LEADER/IMPROVING/NEUTRAL/WEAKENING/LAGGARD
│   ├── markets.ts                  # Yahoo Finance quotes, CoinGecko crypto,
│   │                               #   EMA/RSI scenario engine, fetchHistoryOHLCV() (cached)
│   ├── news.ts                     # News aggregation (MoneyControl via Google News search,
│   │                               #   ET, LiveMint, CNBC-TV18, BusinessLine, BSE announcements,
│   │                               #   Bulk/Block Deals, ScoutQuest, Google News) + dedupe
│   ├── exit-plan.ts                # Exit planning engine: signal detection (RSI, MACD,
│   │                               #   MA, volume, BB, divergence), ATR-based stops,
│   │                               #   profit milestones, re-entry levels, urgency scoring
│   ├── opportunity-types.ts         # Type definitions for Opportunity Scanner 2.0
│   ├── opportunity-rules.ts         # Modular classification rules (10 categories)
│   ├── opportunity-classifier.ts    # Registry-based classification engine
│   ├── opportunities.ts             # Opportunity Scanner 2.0: two-stage discovery engine
│   ├── entry-readiness.ts           # Entry Readiness Engine — timing analysis (WHEN to buy)
│   ├── trade-setup.ts               # Structured trade setup from technical intelligence
│   ├── trade-types.ts               # Trade plan type definitions (EntryZone, StopLoss, Target, etc.)
│   ├── trade-plan.ts                # Trade Planning Engine — actionable execution plans (HOW to trade)
│   ├── chatbot/                     # AI Chatbot — tool layer + orchestration
│   │   ├── types.ts                 #   Response types for all chatbot tools
│   │   ├── tools.ts                 #   Tool implementations (12 functions)
│   │   ├── router.ts                #   Intent router — keyword + pattern matching (15 intents)
│   │   ├── context-builder.ts       #   Context builder — executes tools, merges outputs
│   │   ├── prompts.ts               #   Prompt templates — system/user prompt builders
│   │   ├── llm.ts                   #   LLM abstraction — Gemini primary, Groq fallback
│   │   ├── guards.ts                #   Response guardrails — validates LLM output
│   │   └── index.ts                 #   Public API — re-exports tools + orchestration
│   ├── earnings/                    # Earnings Intelligence Engine (Tier 2)
│   │   ├── types.ts                 #   QuarterlyResult, EarningsSurprise, EarningsTrend,
│   │   │                            #   EarningsSignal, EarningsQuality, EarningsReport
│   │   └── index.ts                 #   generateEarningsReport(ticker) — consumes financials,
│   │                                #   fundamentals, recommendation; builds quarterly history,
│   │                                #   surprises, trends, signals, quality score (0–100)
│   ├── sector-rotation/             # Sector Rotation Intelligence (Tier 2)
│   │   ├── types.ts                 #   SectorPerformance, SectorMomentum, RotationSignal,
│   │   │                            #   SectorLeadership, SectorHeatmapEntry, SectorRotationReport
│   │   └── index.ts                 #   generateSectorRotation() — tracks 12 NSE sectors (~75 tickers),
│   │                                #   momentum scoring, rotation signals, market phase detection
│   ├── risk-simulator/              # Portfolio Risk Simulator (Tier 2)
│   │   ├── types.ts                 #   ScenarioDefinition, HoldingImpact, StressScore,
│   │   │                            #   SimulationResult, PRESET_SCENARIOS (8 scenarios)
│   │   └── index.ts                 #   runSimulation(scenarioId, overrides?) — stress-tests
│   │                                #   portfolio against scenarios using sector sensitivity matrices
│   ├── correlation/                 # Correlation Intelligence Engine (Tier 2)
│   │   ├── types.ts                 #   CorrelationPair, CorrelationMatrix, DiversificationInsight,
│   │   │                            #   RollingCorrelation, CorrelationReport
│   │   └── index.ts                 #   generateCorrelationReport() — Pearson correlations,
│   │                                #   risk clusters (threshold 0.6), rolling windows 30/60/90d
│   ├── smart-alerts/                # Smart Alert Engine (Tier 2)
│   │   ├── types.ts                 #   SmartAlert, SmartAlertPriority, SmartAlertCategory (10),
│   │   │                            #   SmartAlertSummary, SmartAlertResponse
│   │   └── index.ts                 #   generateSmartAlerts() — detects recommendation changes,
│   │                                #   confidence shifts, fundamental deterioration, valuation
│   │                                #   opportunities, risk alerts, diversification warnings
│   ├── copilot/                     # AI Copilot (Tier 3)
│   │   ├── types.ts                 #   CopilotMessage, CopilotIntent (19 intents),
│   │   │                            #   CopilotConversation, IntentMatch
│   │   ├── intent-router.ts         #   detectIntent(query) — regex-based intent classification
│   │   │                            #   with ticker entity extraction
│   │   └── index.ts                 #   processQuery(query, conversationId?) — routes to 13
│   │                                #   intent handlers orchestrating existing services
│   ├── research-notebook/           # AI Research Notebook (Tier 3)
│   │   ├── types.ts                 #   ResearchNote, NoteCategory (9), NoteSummary
│   │   └── index.ts                 #   CRUD + summarizeNote() — extracts key_points,
│   │                                #   action_items, sentiment from markdown content
│   ├── knowledge-base/              # RAG Knowledge Base (Tier 3)
│   │   ├── types.ts                 #   KnowledgeDoc, DocType (8), DocChunk, SearchResult
│   │   └── index.ts                 #   addDocument, searchKnowledge — text chunking (500 chars),
│   │                                #   BM25-style keyword search with term frequency scoring
│   ├── report-generator/            # AI Report Generator (Tier 3)
│   │   ├── types.ts                 #   ReportType (8), ReportSection, GeneratedReport
│   │   └── index.ts                 #   generateReport(type, ticker?) — 8 report types
│   │                                #   orchestrating existing services into formatted reports
│   ├── strategy-builder/            # Strategy Builder (Tier 3)
│   │   ├── types.ts                 #   RuleField (13), StrategyRule, ConditionGroup (AND/OR),
│   │   │                            #   SavedStrategy, StrategyResult, StrategyRunResult
│   │   └── index.ts                 #   CRUD + runStrategy(id) — scans 50-stock universe
│   │                                #   evaluating condition groups against live market data
│   ├── watchlist-manager/           # AI Watchlist Manager (Tier 3)
│   │   ├── types.ts                 #   WatchlistPriority, WatchlistCategory, WatchlistStockAnalysis,
│   │   │                            #   WatchlistHealthScore, WatchlistSummary, WatchlistManagerResponse
│   │   └── index.ts                 #   getWatchlistAnalysis() — stock classification, priority ranking,
│   │                                #   health scoring, sector exposure. Folder/metadata CRUD.
│   │                                #   Consumes getRecommendation(), getProvider().getQuote()
│   ├── investment-journal/          # Investment Journal (Tier 3)
│   │   ├── types.ts                 #   JournalEntryType (7), JournalMood (6), JournalCategory (8),
│   │   │                            #   JournalEntry, JournalSummary, MonthlyReview
│   │   └── index.ts                 #   CRUD + generateSummary() + generateMonthlyReview(year, month)
│   │                                #   Behavior analysis, common mistakes/lessons, mood distribution
│   ├── dividend-intelligence/       # Dividend Intelligence (Tier 3)
│   │   ├── types.ts                 #   DividendRecord, DividendAnalysis, DividendCalendar,
│   │   │                            #   DividendPortfolioAnalysis, DividendScreenerResult
│   │   └── index.ts                 #   analyzeDividend(ticker) — yield, payout, consistency, sustainability.
│   │                                #   analyzePortfolioDividends() — income tracking, reinvestment projection.
│   │                                #   screenDividendStocks() — 15 high-yield Indian stocks.
│   │                                #   Consumes getFundamentals(), getQuote(), getRecommendation()
│   ├── insider-activity/            # Insider Activity Intelligence (Tier 3)
│   │   ├── types.ts                 #   InsiderCategory (6), ShareholdingEntry, InsiderTransaction,
│   │   │                            #   OwnershipTrend, PledgeData, InsiderAnalysis, InsiderSignal
│   │   └── index.ts                 #   analyzeInsiderActivity(ticker) — shareholding pattern,
│   │                                #   ownership trends, pledge data, insider signals.
│   │                                #   Consumes getFundamentals(), getQuote(), getRecommendation()
│   ├── ipo-intelligence/            # IPO Intelligence Platform (Tier 3)
│   │   ├── types.ts                 #   IPOStatus (5), IPOEntry, IPOAnalysis, IPODashboard
│   │   └── index.ts                 #   CRUD + getIPODashboard() + analyzeIPO(id).
│   │                                #   Listing gain, subscription, allotment probability, AI verdict
│   ├── multi-agent/                 # Multi-Agent AI System (Tier 4)
│   │   ├── types.ts                 #   AgentType (10), AgentOutput, AgentConflict, OrchestratorResult,
│   │   │                            #   MultiAgentConfig
│   │   ├── agents.ts                #   10 agent runners (technical, fundamental, valuation, risk, macro,
│   │   │                            #   portfolio, dividend, research, news, sentiment). Each consumes
│   │   │                            #   existing services — never computes business logic independently.
│   │   ├── orchestrator.ts          #   orchestrate(config) — runs agents in parallel, detects conflicts,
│   │   │                            #   builds confidence-weighted consensus, merges findings/risks,
│   │   │                            #   produces recommended_action (BUY/SELL/HOLD)
│   │   └── index.ts                 #   Re-exports orchestrate, runAgent, ALL_AGENTS, all types
│   ├── research/                    # Investment Research Workspace + Report Generator
│   │   ├── types.ts                 #   Type definitions (ResearchWorkspace, 12 section types)
│   │   ├── workspace.ts             #   Main orchestrator: generateResearchWorkspace()
│   │   ├── sections.ts              #   Section builders (12 functions, one per section)
│   │   ├── peers.ts                 #   Peer comparison with sector-based peer matching
│   │   ├── summary.ts              #   Text summary generator from workspace data
│   │   ├── templates.ts             #   Section renderers — workspace data → formatted markdown
│   │   ├── report.ts                #   Report generator — assembles sections into full reports
│   │   ├── export.ts                #   Export pipeline — markdown, structured JSON, print-ready
│   │   └── index.ts                 #   Public API — re-exports all modules + types
│   ├── performance/                 # Recommendation Performance Analytics + Calibration Dashboard
│   │   ├── types.ts                 #   Type definitions (PerformanceAnalysis, EvaluatedRecommendation, etc.)
│   │   ├── history.ts               #   Recommendation history queries + price data fetching
│   │   ├── evaluator.ts             #   Evaluates recs against actual price outcomes
│   │   ├── metrics.ts               #   Call accuracy, outcome classification, correlation
│   │   ├── statistics.ts            #   Horizon performance, factor contributions, score buckets
│   │   ├── analyzer.ts              #   Main entry: analyzePerformance() → PerformanceAnalysis
│   │   ├── factor-analysis.ts       #   Factor reliability, interactions, false signals, per-horizon/call
│   │   ├── confidence.ts            #   Confidence distribution, calibration, data quality impact
│   │   ├── diagnostics.ts           #   Calibration suggestions, regime analysis, worst misses
│   │   ├── calibration.ts           #   Orchestrator: generateCalibrationDashboard() → full dashboard
│   │   ├── utils.ts                 #   Shared utilities (round, avg, capitalize, stdDev)
│   │   └── index.ts                 #   Public API — re-exports all modules + types
│   ├── portfolio-ai/                # Portfolio AI Engine — intelligent portfolio analysis
│   │   ├── types.ts                 #   Type definitions (HealthRating, HoldingInsight, etc.)
│   │   ├── analyzer.ts              #   Main entry: analyzePortfolio() → PortfolioHealthResult
│   │   ├── insights.ts              #   Per-holding scoring via Recommendation + Exit Review
│   │   ├── allocation.ts            #   Diversification, HHI, concentration analysis
│   │   ├── risk.ts                  #   Risk scoring, high-risk/weak-R:R identification
│   │   ├── summary.ts              #   Portfolio snapshot fetcher (reuses chatbot tools)
│   │   ├── insight-engine.ts        #   Proactive insight generation (strengths/risks/alerts/opportunities)
│   │   ├── alerts.ts                #   Intelligent alert generation from portfolio state
│   │   ├── opportunities.ts         #   Opportunity identification within existing holdings
│   │   └── index.ts                 #   Public API — re-exports all modules + types
│   │                               #   Stage 1: eligibility filtering (data quality, fundamentals)
│   │                               #   Stage 2: opportunity ranking (rec score + fundamental intel
│   │                               #   + technical + RS + regime + risk + valuation + sentiment)
│   ├── exit-review.ts              # Exit review engine: 9 evidence groups, trend classification,
│   │                               #   thesis invalidation, HOLD/WATCH/REDUCE/EXIT
│   ├── universe.ts                 # Stock universe: watchlist, holdings, nifty50, nifty_next50,
│   │                               #   midcap, nse_liquid, all — dedup, exclude crypto/indices
│   ├── backtesting.ts              # Historical backtesting engine: look-ahead-free signal generation,
│   │                               #   score bucket validation (7 buckets × 4 forward horizons),
│   │                               #   regime-segmented stats, signal family validation,
│   │                               #   walk-forward threshold calibration, limitation reporting
│   ├── recommend.ts                # Thin wrapper — calls computeScoring(), returns medium-horizon
│   ├── scoring.ts                  # 5-factor engine with signal-family technical scoring:
│   │                               #   6 signal families (Trend/Momentum/TrendStrength/Volatility/
│   │                               #   Volume/S&R), regime context, RS integration, horizon weights
│   ├── transactions.ts             # FIFO accounting, position computation, xirr() Newton-Raphson,
│   │                               #   migrateHoldingsToTransactions(), syncHolding()
│   ├── rec-history.ts              # recordRecHistory() — stores on call change or score Δ≥5;
│   │                               #   explainChange() returns deterministic diff strings
│   ├── alert-rules.ts              # evaluateAlertRules() — checks 9 rule types with cooldown,
│   │                               #   fires in-app alerts + Telegram
│   ├── sentiment.ts                # Gemini-powered headline sentiment scoring
│   ├── yahoo.ts                    # Yahoo data layer: cookie/crumb session, symbol search,
│   │                               #   fundamentals, financial statements, OHLC candles
│   └── types.ts                    # Shared TypeScript interfaces: Holding, Quote, Recommendation,
│                                   #   FactorScore, FactorBreakdown, Horizon, HorizonResult,
│                                   #   TechnicalDetails, MarketContext, RelativeStrengthOutput,
│                                   #   Transaction, Thesis, AlertRule, AlertRuleType
├── tests/
│   ├── indicators.test.ts          # Technical indicator library tests (29 tests)
│   ├── fundamentals.test.ts        # Fundamental Intelligence Engine tests (42 tests)
│   ├── performance-metrics.test.ts # Performance metrics + utils tests (21 tests)
│   ├── calibration.test.ts         # Calibration dashboard tests (18 tests)
│   ├── guards.test.ts              # Chatbot guardrails tests (17 tests)
│   ├── trade-setup.test.ts         # Trade setup builder tests (11 tests)
│   ├── trade-plan.test.ts          # Trade planning engine tests (10 tests)
│   ├── exit-review.test.ts         # Exit review trend classification tests (7 tests)
│   ├── cache.test.ts               # In-memory TTL cache tests (5 tests)
│   └── format.test.ts              # Formatting utilities tests (7 tests)
├── .env.local                      # Live credentials (not committed — in .gitignore)
├── .env.example                    # Placeholder template for env vars
├── package.json                    # Project: "stock-advisor"
├── vitest.config.ts                # Vitest configuration (Node environment, path aliases)
├── tsconfig.json
├── tailwind.config.ts
├── next.config.js
└── postcss.config.js
```

## Database tables (Turso)

| Table | Columns | Purpose |
|-------|---------|---------|
| `fin_watchlist` | id, symbol, kind, added_at; UNIQUE(symbol, kind) | Saved stock/crypto symbols for monitoring |
| `holdings` | id, ticker, exchange, quantity, avg_buy_price, date_added | Portfolio positions; kept in sync with the transactions ledger via `syncHolding()` |
| `portfolio_snapshots` | id, date UNIQUE, invested, current, pnl, nifty, breakdown, created_at | Daily portfolio value for P&L history + NIFTY benchmark |
| `signal_state` | ticker PK, call, combined_score, updated_at | Last known Buy/Hold/Sell per ticker (for change detection) |
| `alerts` | id, ticker, kind, message, created_at, read | Signal-change + alert-rule alert feed (bell icon) |
| `transactions` | id, ticker, exchange, type (BUY/SELL/DIVIDEND), quantity, price, fees, date, notes, created_at | Full transaction ledger; FIFO accounting source of truth |
| `rec_history` | id, ticker, call, combined_score, technical_score, fundamental_score, valuation_score, sentiment_score, risk_score, confidence, horizons (JSON), reasoning, recorded_at | Recommendation snapshots stored on call change, score Δ≥5, or 4h interval |
| `thesis` | id, ticker PK, content, tags, updated_at | Personal investment thesis notes per ticker (UNIQUE on ticker) |
| `alert_rules` | id, ticker, rule_type, threshold, cooldown_minutes, enabled, last_triggered_at, created_at | User-defined price/indicator alert rules (9 types supported) |
| `research_notes` | id, title, content, category, tags (JSON), linked_tickers (JSON), favorite, archived, created_at, updated_at | Persistent research notes with categories, tags, and ticker links |
| `knowledge_docs` | id, filename, doc_type, content, chunks (JSON), linked_tickers (JSON), size_bytes, created_at | Uploaded research documents with text chunking for search |
| `saved_strategies` | id, name, description, rules (JSON), last_run_at, last_result_count, created_at, updated_at | Stock screening strategies with visual condition groups |
| `copilot_conversations` | id, title, messages (JSON), created_at, updated_at | AI Copilot conversation history with message persistence |
| `journal_entries` | id, title, content, entry_type, mood, confidence_before/after, expected_return, actual_return, linked_tickers (JSON), tags (JSON), category, lessons (JSON), mistakes (JSON), favorite, archived, timestamps | Investment journal with behavior tracking |
| `watchlist_folders` | id, name, description, color, created_at | Organizational folders for watchlist stocks |
| `watchlist_metadata` | symbol (PK), folder_id, tags (JSON), notes, priority, added_reason, target_price, alert_enabled, timestamps | Per-stock metadata, tags, and alert preferences |
| `ipo_watchlist` | id, company_name, symbol, issue_size, price_band, dates, status, gmp, subscriptions, listing/current price, notes, ai_summary, timestamps | IPO tracking with subscription and performance data |
| `agent_results` | id, ticker, agent_type, result (JSON), confidence, created_at | Cached multi-agent analysis results |

`fin_watchlist` and `holdings` were created manually in Turso. All other tables
are created automatically at runtime by `lib/schema.ts → ensureTables()`
(`CREATE TABLE IF NOT EXISTS`) — no manual migration needed.

## API endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/markets/quote?sym=X` | GET | Real-time stock quote via Yahoo Finance |
| `/api/markets/crypto?sym=X` | GET | Crypto quote via CoinGecko (INR) |
| `/api/markets/scenario?sym=X` | GET | Probability scenario (bullish/neutral/bearish) using EMA + RSI |
| `/api/markets/watchlist` | GET | List all watchlist symbols |
| `/api/markets/watchlist` | POST | Add symbol `{symbol, kind}` |
| `/api/markets/watchlist` | DELETE | Remove symbol `{symbol, kind}` |
| `/api/holdings` | GET | List all portfolio holdings |
| `/api/holdings` | POST | Add holding `{ticker, exchange, quantity, avg_buy_price}` |
| `/api/holdings` | PATCH | Update holding `{id, quantity?, avg_buy_price?}` |
| `/api/holdings` | DELETE | Remove holding `{id}` |
| `/api/news` | GET | General market news (MoneyControl via Google News, ET, LiveMint, CNBC-TV18, BusinessLine, BSE announcements, Bulk/Block Deals, ScoutQuest) |
| `/api/news?ticker=X` | GET | Ticker news (Google News + MoneyControl via Google News + ET Stocks + BSE + ScoutQuest) with Gemini sentiment scores + general news |
| `/api/recommend?ticker=X` | GET | Buy/Hold/Sell recommendation for one ticker |
| `/api/recommend` | GET | Recommendations for every ticker in the holdings table |
| `/api/recommend?universe=X` | GET | Recommendations for a universe: `watchlist`, `holdings`, `nifty50`, `nifty_next50`, `midcap`, `nse_liquid`, `all` |
| `/api/markets/search?q=X` | GET | Symbol search across all listed stocks (NSE ranked first) |
| `/api/markets/fundamentals?sym=X` | GET | Key stats: market cap, P/E, EPS, P/B, dividend yield, beta, ROE, margins, debt/equity, sector, business summary |
| `/api/markets/financials?sym=X` | GET | Annual income statement, balance sheet, cash flow (4 years) |
| `/api/markets/ohlc?sym=X&range=1y` | GET | OHLCV candles; ranges: 1d, 5d, 1mo, 6mo, 1y, 5y, max |
| `/api/markets/calendar?sym=X` | GET | Upcoming earnings date + ex-dividend/pay dates |
| `/api/snapshots` | GET | Portfolio history rows (captures today's snapshot if missing) |
| `/api/alerts` | GET | Last 50 alerts + unread count |
| `/api/alerts` | PATCH | `{all: true}` → mark all alerts read |
| `/api/transactions` | GET | All transactions, newest first |
| `/api/transactions` | POST | Add transaction `{ticker, exchange, type, quantity, price, fees?, date, notes?}` or `{action: "migrate"}` to seed from holdings table |
| `/api/transactions` | DELETE | Remove transaction `{id}` |
| `/api/thesis` | GET | All thesis entries (optionally `?ticker=X` for one) |
| `/api/thesis` | POST | Upsert thesis `{ticker, content, tags?}` (ON CONFLICT DO UPDATE) |
| `/api/thesis` | DELETE | Remove thesis `{ticker}` |
| `/api/alert-rules` | GET | All alert rules (optionally `?ticker=X`) |
| `/api/alert-rules` | POST | Create rule `{ticker, rule_type, threshold, cooldown_minutes?}` |
| `/api/alert-rules` | PATCH | Toggle enabled `{id, enabled}` or update threshold `{id, threshold}` |
| `/api/alert-rules` | DELETE | Remove rule `{id}` |
| `/api/rec-history` | GET | Recommendation history with change explanations (optionally `?ticker=X&limit=N`) |
| `/api/analytics` | GET | Portfolio analytics: XIRR, max drawdown, annualized volatility, Sharpe ratio, beta vs NIFTY, sector allocation |
| `/api/opportunities` | GET | Opportunity scanner: `?universe=watchlist\|holdings\|nse_liquid\|all`, `?classification=X`, `?minScore=N`, `?limit=N`. Returns ranked opportunities + meta (regime, counts) |
| `/api/exit-review` | GET | Portfolio exit review for all holdings. Returns reviews grouped by severity + meta |
| `/api/ma-scanner` | GET | Moving average crossover scanner: `?universe=nifty50\|watchlist\|holdings\|...` or `?ticker=SYMBOL` for single stock. Returns SMA 20/50/100/200 values, distance from each MA (%), recent crossover detection (above/below within 5 sessions). Streaming via `?stream=1` for large universes |
| `/api/exit-plan?ticker=X` | GET | Exit planning: `?entry=PRICE` (optional, auto-fetched from holdings), `?qty=N`. Returns urgency classification (EXIT_NOW/BOOK_PARTIAL/TIGHTEN_STOP/HOLD/ACCUMULATE), urgency score 0–100, bearish/bullish signals with weights, stop loss & target levels (ATR/MA/support/resistance), profit milestones with actions, re-entry levels |
| `/api/earnings?ticker=X` | GET | Earnings intelligence: quality score (0–100), quarterly history, surprise detection, trends, signals, recommendation impact |
| `/api/sector-rotation` | GET | Sector rotation: 12 NSE sectors with momentum, rotation signals, market phase, leaders/laggards, heatmap, top industries |
| `/api/risk-simulator?scenario=X` | GET | Risk simulation: 8 preset scenarios (nifty_crash, inflation_rise, crude_spike, etc.). Returns presets if no scenario specified. Optional parameter overrides |
| `/api/correlation` | GET | Portfolio correlation: Pearson correlation matrix, risk clusters, rolling correlations (30/60/90d), diversification insights |
| `/api/smart-alerts` | GET | Smart alerts: recommendation changes, confidence shifts, fundamental deterioration, valuation opportunities, risk alerts. Priority-sorted |
| `/api/copilot` | POST | AI Copilot: process natural language query with intent routing to 13 handlers. `{query, conversationId?}` |
| `/api/copilot` | GET | List conversations or get single conversation by `?id=N` |
| `/api/copilot` | DELETE | Delete conversation by `?id=N` |
| `/api/research-notes` | GET/POST/PUT/DELETE | Research notes CRUD. GET supports `?q=`, `?category=`, `?archived=`. POST with `?action=summarize` extracts key points |
| `/api/knowledge-base` | GET/POST/DELETE | Knowledge base. GET: list (`?doc_type=`, `?ticker=`), search (`?q=`), get by `?id=`. POST: add document. DELETE by `?id=` |
| `/api/reports?type=X` | GET | Report generation: 8 types (company_analysis, portfolio_review, sector_review, opportunity_report, risk_assessment, earnings_review, watchlist_review, market_outlook). Optional `?ticker=` for ticker-specific reports |
| `/api/strategies` | GET/POST/PUT/DELETE | Strategy CRUD + execution. GET `?run=ID` runs a strategy against 50-stock universe |
| `/api/watchlist-manager` | GET/POST/DELETE | Watchlist analysis, folder CRUD, metadata management |
| `/api/journal` | GET/POST/PUT/DELETE | Journal entry CRUD + AI summary + monthly review |
| `/api/dividends` | GET | Dividend analysis by ticker, portfolio income, calendar, screener |
| `/api/insider?ticker=X` | GET | Insider activity analysis — shareholding, ownership, pledge, signals |
| `/api/ipo` | GET/POST/PUT/DELETE | IPO CRUD + dashboard + AI analysis with verdict |
| `/api/multi-agent?ticker=X` | GET/POST | 10-agent parallel analysis with orchestrated consensus |

## Data flow

### Stock quote (`/api/markets/quote?sym=RELIANCE`)
1. Route receives symbol, passes to `lib/markets.ts → fetchQuote()`
2. Symbol resolved to Yahoo Finance ticker via `INDEX_ALIASES` map
   (e.g. `RELIANCE` → `RELIANCE.NS`, `NIFTY` → `^NSEI`)
3. Fetches 2-day chart data from Yahoo Finance v8 API (never cached)
4. Extracts LTP, previous close, open, high, low, volume, 52-week range
5. Returns computed change and change_pct alongside raw fields

### Crypto quote (`/api/markets/crypto?sym=BTC`)
1. Symbol mapped to CoinGecko ID via `CRYPTO_IDS` (e.g. `BTC` → `bitcoin`)
2. Fetches from CoinGecko `/coins/markets` endpoint (INR currency)
3. Returns price, 24h change, market cap, volume

### Scenario analysis (`/api/markets/scenario?sym=NIFTY`)
1. Fetches 1 year of daily closes from Yahoo Finance via `fetchHistory()`
2. `analyzeScenario()` computes: EMA-20/50/200, RSI-14, 6-month range
   position, 1-month return
3. Scores 0–6 bullish signals, converts to probability distribution via sigmoid
4. Estimates expected move from recent volatility (scaled 1.8× if event flag set)
5. Returns `{p_up, p_nu, p_dn, most_likely, move, band_up, band_dn, score}`

### Watchlist (`/api/markets/watchlist`)
1. Reads/writes `fin_watchlist` table in Turso via `lib/db.ts`
2. On first GET with empty table, seeds default Indian stocks + top crypto
3. POST adds a symbol (INSERT OR IGNORE with UNIQUE constraint)
4. DELETE removes by symbol + kind

### Holdings (`/api/holdings`)
1. Full CRUD against the `holdings` table in Turso
2. The `/holdings` UI page fetches holdings, then for each ticker calls
   `/api/markets/quote` to get LTP for live P&L calculation (client-side)

### News + sentiment (`/api/news`)
**General news** (no `?ticker` param):
1. `fetchGeneralMarketNews()` fetches RSS feeds + APIs in parallel:
   - MoneyControl: 2× Google News RSS searches scoped to `site:moneycontrol.com`
     (replaces dead `MCtopnews.xml` / `marketreports.xml` feeds frozen at Oct 2016)
   - Economic Times markets + ET Stocks
   - LiveMint markets, CNBC-TV18 market, Hindu BusinessLine markets
   - BSE announcements: Board Meeting, Result, Company Update categories via
     `api.bseindia.com/BseIndiaAPI/api/AnnSubCategoryGetData` (last 7 days)
   - NSE Bulk/Block Deals: Google News RSS search (NSE API blocks server requests)
   - ScoutQuest: RSS feed with Google News fallback
2. Caps each source at 15 items, dedupes near-identical titles (normalized-title
   map keeping the newest), merges and sorts by pubDate (newest first)
3. Returns array of `{title, link, source, pubDate}` — no sentiment scoring.
   HTML entities in titles are decoded (some feeds double-encode `&amp;` etc.)

**Ticker news** (`?ticker=X`):
1. `fetchTickerNews(ticker)` resolves the company display name via
   `searchSymbols()` (better hit rate than bare tickers like HDFCBANK), then
   fetches from 5 sources in parallel:
   - Google News RSS: `news.google.com/rss/search?q=<name OR ticker>+stock`
   - MoneyControl: Google News RSS scoped to `site:moneycontrol.com <ticker>`
   - ET Stocks RSS
   - BSE announcements filtered by ticker
   - ScoutQuest via Google News `site:scoutquest.com`
2. Top 20 headlines sent to `lib/sentiment.ts → scoreSentiment()`
3. Gemini 2.5 Flash classifies each as positive/negative/neutral with a 0–100
   confidence score (called via REST, `temperature: 0.1`, `maxOutputTokens: 16384`)
4. Response JSON parsed with markdown-fence stripping + fallback regex extraction
5. Returns `{ticker, tickerNews, sentiment: {headlines, aggregate}, general}`

Both RSS functions gracefully return `[]` if a feed is unreachable.

### Exit planning (`/api/exit-plan`)
1. `computeExitPlan(ticker, entryPrice?, quantity?)` fetches 1-year OHLCV data
2. Computes all technical indicators (RSI, MACD, SMA 20/50/200, ATR, OBV, BB)
3. `detectSignals()` checks 10 signal categories:
   - RSI overbought (>70) / oversold (<30)
   - MACD bearish/bullish crossover
   - Price position vs 20/50/200 DMA (above/below + distance)
   - Death cross (50 < 200 DMA) / Golden cross
   - Volume distribution (OBV declining while price rising)
   - Bollinger Band position (above upper / below lower)
   - Volatility expansion (ATR > 1.5× average)
   - Support breakdown
   - RSI bearish divergence (price up, RSI down)
   - Profit-based signals (deep loss, large unrealized gain)
4. `computeLevels()` generates stop loss and target prices:
   - Stops: ATR 2x/3x trailing, MA-based (20/50 DMA), support-based
   - Targets: resistance level, upper BB, risk-reward 2:1 and 3:1
   - Re-entry: 20/50/200 DMA pullback, support bounce, lower BB touch
5. `computeMilestones()` sets profit milestones at +10/15/25/50/75/100% and
   -5/-10/-15/-25% with specific actions at each level
6. `classifyUrgency()` scores bearish vs bullish signal weights, normalizes to
   0–100, classifies as EXIT_NOW (≥75), BOOK_PARTIAL (≥55), TIGHTEN_STOP (≥35),
   ACCUMULATE (≤10 with bullish>10), HOLD. Deep-loss override: if P&L ≤ -20%
   and urgency ≥ 25, escalates to EXIT_NOW
7. Returns `ExitPlan` with urgency, score, signals, levels, milestones, re-entry,
   recommended stop, ATR stop, risk:reward ratio, P&L

### Recommendation engine (`/api/recommend`)
Phase 7 replaced the 60/40 two-factor model with a 5-factor engine:

1. `getRecommendation(ticker)` calls `computeScoring(ticker)` from `lib/scoring.ts`
   and returns the medium-horizon result.
2. `computeScoring()` runs six fetches in parallel:
   - `fetchHistory()` → 1-year daily closes (risk factor)
   - `fetchHistoryOHLCV()` → 1-year OHLCV bars (technical signal families)
   - `fetchTickerNews()` → headlines (sentiment)
   - `fetchFundamentals()` → P/E, ROE, margins, D/E, FCF (fundamental + valuation)
   - `fetchFinancials()` → annual income/balance/cashflow (fundamental)
   - `detectMarketRegime()` + `fetchNiftyCloses()` → regime + relative strength
3. **Five factor scores** (each 0–100):
   - **Technical**: 6 signal families — Trend Structure (30%), Momentum (20%),
     Trend Strength (15%), Volume (15%), Support/Resistance (10%), Volatility (10%).
     Context-aware interpretation (RSI in uptrend vs downtrend, MACD vs SMA-200 position).
     Falls back to close-only scoring if OHLCV unavailable.
   - **Fundamental**: ROE, gross/EBITDA/net margins, revenue/earnings growth, D/E, FCF yield
   - **Valuation**: sector-aware P/E percentile, P/B, earnings yield, PEG ratio
   - **Sentiment**: recency-weighted + confidence-weighted Gemini sentiment scores
   - **Risk**: beta, volatility, max drawdown, leverage (inverted — lower risk = higher score)
4. **Missing-data handling**: any unavailable factor scores 50 (neutral) with
   `available: false`; its weight redistributes proportionally to available factors
   so the combined score always sums to 100%.
5. **Three horizon weight sets** (Short/Medium/Long):

   | Factor | Short | Medium | Long |
   |--------|-------|--------|------|
   | Technical | 55% | 35% | 15% |
   | Fundamental | 5% | 25% | 40% |
   | Valuation | 5% | 15% | 25% |
   | Sentiment | 25% | 15% | 5% |
   | Risk | 10% | 10% | 15% |

6. **Thresholds** (applied to each horizon's combined score):
   - **Buy**: ≥ 65 · **Sell**: ≤ 35 · **Hold**: 36–64
7. **Confidence** = 50% · |score − 50| × 2 + 30% · factor-agreement + 20% · data quality
7b. **Regime context**: ±3–8 point confidence adjustment based on market regime alignment
7c. **Relative strength**: small score adjustment per horizon (short 3%, medium 6%, long 2%)
7d. **Moving average crossover integration**: horizon-specific score adjustments based on
   price position relative to key SMAs:
   - **Short**: 20-day SMA is the primary signal (up to ±12 pts based on distance),
     50-day SMA as secondary confirmation (±4 pts), 20/50 crossover (±3 pts)
   - **Medium**: 50-day SMA is primary (up to ±10 pts), 200-day SMA as support (±3 pts)
   - **Long**: 200-day SMA is the dominant signal (up to ±15 pts — largest adjustment),
     200-day SMA slope reinforces direction (±3 pts)
8. **Reasoning**: deterministic template strings from the numbers (no LLM call for recommendations)
9. After each call the route fires `recordRecHistory(rec)` to persist a snapshot
   (fire-and-forget — does not block the response)
10. **Portfolio mode** (no `?ticker`): reads distinct tickers from `holdings` table,
    runs `getRecommendation()` for each via `Promise.allSettled()`

### Database connection
All routes share a single Turso client singleton from `lib/db.ts`. The client
is created lazily on first use from `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`
environment variables.

## Environment variables

| Variable | Purpose | Source |
|----------|---------|--------|
| `TURSO_DATABASE_URL` | libSQL connection URL for the Turso database | Turso dashboard → database overview |
| `TURSO_AUTH_TOKEN` | Auth token (JWT) for read/write access to the database | Turso dashboard → database → "Create token" |
| `GEMINI_API_KEY` | API key for Gemini 2.5 Flash sentiment analysis | Google AI Studio → "Get API key" |
| `ALPHA_VANTAGE_API_KEY` | *(optional)* Supplementary market data (PEG, analyst consensus, earnings) | [alphavantage.co/support](https://www.alphavantage.co/support/#api-key) |
| `GROQ_API_KEY` | *(optional)* Groq API key for LLM fallback (llama-3.3-70b-versatile) | [console.groq.com](https://console.groq.com/) → API Keys |
| `TELEGRAM_BOT_TOKEN` | *(optional)* Bot token for push alerts on signal changes | Telegram → @BotFather → `/newbot` |
| `TELEGRAM_CHAT_ID` | *(optional)* Chat to receive the alerts | Message your bot once, then `https://api.telegram.org/bot<TOKEN>/getUpdates` → `chat.id` |

Alpha Vantage and Telegram vars are optional — when unset, their features are
silently skipped. Alpha Vantage supplements Yahoo Finance with PEG ratio, analyst
consensus, and earnings data. The in-app alert bell works without Telegram.

Never commit `.env.local` — it is in `.gitignore`. The `.env.example` file
contains placeholder values showing the expected format.

## Running locally

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
cp .env.example .env.local
# Edit .env.local — fill in Turso URL, Turso auth token, and Gemini API key

# 3. Start dev server
npm run dev
# App runs at http://localhost:3000

# 4. Test endpoints
curl "http://localhost:3000/api/markets/quote?sym=RELIANCE"
curl "http://localhost:3000/api/recommend?ticker=TCS"
```

## Key decisions

| Decision | Rationale |
|----------|-----------|
| **Personal Turso instance** | Clean separation from any shared/company data; own billing and access control |
| **Manual holdings entry** (no broker API sync) | Avoids broker OAuth complexity and API rate limits; holdings change infrequently enough that manual entry is fine |
| **On-demand refresh** (not real-time streaming) | Yahoo Finance and CoinGecko are free-tier, rate-limited APIs — polling on each request is simpler and sufficient for an advisory tool |
| **8-source news aggregation** (MoneyControl via Google News, ET, LiveMint, CNBC-TV18, BusinessLine, BSE API, Bulk/Block Deals, ScoutQuest) | Free, no API key needed, comprehensive coverage of Indian market news including corporate filings and institutional trades. MoneyControl's native RSS feeds were abandoned in 2016 — Google News site-search is used instead |
| **Gemini 2.5 Flash** for sentiment (not Pro) | Cost-effective for high-volume headline classification; Pro is overkill for sentiment scoring |
| **Deterministic reasoning strings** (not LLM-generated) | Fast, predictable, no extra API call; avoids JSON-parsing fragility seen with Gemini responses |
| **5-factor engine replacing 60/40 model** | Technicals alone miss fundamental quality; fundamentals alone miss momentum. Five factors cover the full picture while missing-data redistribution keeps scores valid even when Yahoo data is unavailable for ETFs/indices |
| **Horizon-aware weight sets** | Different investment horizons care about different factors. Short-term traders weight technical/sentiment; long-term investors weight fundamental/valuation. Three presets cover the common cases without per-user configuration |
| **FIFO transaction accounting** | Tax-lot tracking requires FIFO to compute realized P&L correctly per Indian tax rules. The `holdings` table is kept in sync via `syncHolding()` so the existing portfolio UI continues working unchanged |
| **Newton-Raphson XIRR** | Standard IRR assumes equal periods; XIRR handles irregular cash flows (SIPs, partial exits, dividends). The Newton-Raphson implementation converges in ≤50 iterations for typical portfolios |
| **Deterministic recommendation history diffs** | Change explanations (`explainChange()`) are built from numeric field comparisons rather than LLM narration — fast, predictable, and never hallucinated |

## Testing

Test framework: [Vitest](https://vitest.dev/) 4.x (`npm test` / `npm run test:watch`).

| Test file | Module(s) covered | Tests |
|-----------|-------------------|-------|
| `tests/indicators.test.ts` | Technical indicator library (SMA, EMA, RSI, MACD, ADX, ATR, Bollinger, ROC, OBV, S/R, cross detection, computeAllIndicators) | 29 |
| `tests/fundamentals.test.ts` | Fundamental Intelligence Engine (7 sub-scores, composite, common helpers, valuation exclusion, graceful degradation) | 42 |
| `tests/performance-metrics.test.ts` | Performance metrics (classifyOutcome, callAccuracy, correlation, utils) | 21 |
| `tests/calibration.test.ts` | Calibration dashboard (factor analysis, confidence analysis, diagnostics) | 18 |
| `tests/guards.test.ts` | Chatbot guardrails (validateResponse, buildFallbackResponse) | 17 |
| `tests/trade-setup.test.ts` | Trade setup builder (trend, breakout, volume, regime, RS classification) | 11 |
| `tests/trade-plan.test.ts` | Trade planning engine (entry zones, stops, targets, horizons, R:R) | 10 |
| `tests/exit-review.test.ts` | Exit review (classifyTrend from recommendation history) | 7 |
| `tests/cache.test.ts` | In-memory TTL cache (getCached, setCache, cached wrapper) | 5 |
| `tests/format.test.ts` | Formatting utilities (formatINR, signPrefix, CALL_COLORS) | 7 |

**Total: 153 tests, all passing.** Legacy test files (`phase7/8a/8b/8c.test.ts`)
use a custom runner and are excluded from vitest via the `include` config.

## Current status

### Built (as of 2026-07-19)
- **Market data API**: stock quotes (Yahoo Finance), crypto quotes (CoinGecko)
- **Scenario analysis**: EMA/RSI-based probability model with volatility bands
- **Watchlist**: full CRUD with default Indian stocks and top crypto
- **Holdings**: full CRUD API + UI page with add form, holdings table, live P&L
  per holding (current price via `/api/markets/quote`), portfolio summary bar
- **News aggregation**: general market headlines from 8 sources (MoneyControl
  via Google News site-search, ET, LiveMint, CNBC-TV18, BusinessLine, BSE
  announcements, NSE Bulk/Block Deals via Google News, ScoutQuest) and per-ticker
  headlines (Google News + MoneyControl via Google News + ET Stocks + BSE + ScoutQuest)
- **Sentiment analysis**: Gemini 2.5 Flash scores up to 20 ticker headlines as
  positive/negative/neutral with 0–100 confidence; returns per-headline scores
  and batch aggregate (label, avgScore, counts)
- **Recommendation engine**: 5-factor engine with signal-family technical scoring;
  Buy/Hold/Sell with confidence score and reasoning; works per-ticker or across
  all holdings in one call
- **Unified portfolio dashboard** (`/holdings`): card-based UI showing each
  holding with live price, P&L, and Buy/Hold/Sell recommendation badge with
  confidence %. Expandable cards reveal score breakdowns (technical/sentiment/
  combined progress bars), bullish/bearish probabilities, news sentiment stats,
  and reasoning text. Portfolio summary bar shows invested, current value, total
  P&L, and signal counts (Buy/Hold/Sell). Sequential recommendation fetching
  with live progress indicator. Collapsible add-holding form. Loading skeletons.
  Built with Tailwind CSS using the Galaxy navy/gold theme.
- **Recommendation Performance Analytics** (`lib/performance/`): tracks recommendation
  outcomes across investment horizons. Computes accuracy, factor contributions,
  score bucket performance, and benchmark comparison against NIFTY.
- **Calibration Dashboard** (`lib/performance/`): analyzes why recommendations
  succeeded or failed. Factor reliability grades (A–F), confidence calibration,
  regime analysis, worst miss diagnosis. Advisory only — never modifies scoring weights.
- **Test suite**: 153 Vitest tests covering technical indicators, fundamental intelligence,
  performance metrics, calibration, chatbot guards, trade setup/plan, exit review,
  cache, and formatting utilities. All passing.
- **V2 stabilization**: type consolidation (11 duplicates removed), performance module
  deduplication, caching improvements, dead code removal, error handling improvements.
- **In-memory response caching** (`lib/cache.ts`): generic TTL cache wrapping
  all external API calls — stock quotes (2 min), price history (5 min), crypto
  (2 min), general news (5 min), ticker news (10 min), sentiment (15 min).
  Eliminates redundant fetches when multiple endpoints hit the same data.
- **Gemini structured output**: `responseMimeType: "application/json"` in the
  Gemini request config forces clean JSON responses, eliminating markdown fence
  wrapping. Fallback fence-stripping retained for edge cases.
- **Error handling**: `ErrorBanner` component with retry button. Dashboard
  shows errors for failed holdings fetch and per-ticker quote failures.
  All pages have error states and loading skeletons.
- **Navigation**: `Navbar` component with Portfolio/Scan/Review/Analytics/
  Watchlist/News/Recs links, active page highlighting. Included in root layout for all pages.
- **Watchlist UI** (`/watchlist`): browse stocks and crypto in separate
  sections with live prices. Add/remove symbols. Grid layout with price
  cards showing LTP and daily change %.
- **News UI** (`/news`): general market headlines from 8 sources (MoneyControl
  via Google News, ET, LiveMint, CNBC-TV18, BusinessLine, BSE, Bulk/Block Deals, ScoutQuest)
  with source and time-ago display. Per-ticker sentiment search — enter a ticker,
  get headlines scored by Gemini with aggregate sentiment badge
  (positive/negative/neutral) and per-headline sentiment labels.
- **Landing page**: card-based navigation to all three sections, plus
  API endpoint documentation.
- **5-factor recommendation engine** (`lib/scoring.ts`): Technical, Fundamental,
  Valuation, Sentiment, and Risk factor scores (0–100 each). Missing-data weight
  redistribution ensures combined score is always valid. Three horizon weight sets
  produce Short/Medium/Long term signals from the same factor scores. Confidence
  formula combines signal strength, factor agreement, and data quality.
- **Horizon-aware stock page**: Short/Medium/Long term tabs with per-horizon
  Buy/Hold/Sell call, score, confidence, strengths, and concerns.
- **Transaction ledger**: Full BUY/SELL/DIVIDEND tracking with FIFO lot accounting.
  XIRR computed via Newton-Raphson from irregular cash flows. `syncHolding()` keeps
  the holdings table aligned; `migrateHoldingsToTransactions()` seeds from legacy data.
- **Portfolio Analytics page** (`/analytics`): XIRR, max drawdown, annualized
  volatility, Sharpe ratio (risk-free 6.5%), beta vs NIFTY, dividend income,
  realized P&L, sector allocation bars, per-position summary.
- **Recommendation history**: Every recommendation snapshot recorded; `explainChange()`
  produces deterministic human-readable diffs for each change.
- **Investment thesis**: Per-ticker markdown notes with tags, stored in `thesis`
  table; full CRUD UI on the stock detail page.
- **Alert rules**: 9 rule types (price_above/below, pct moves, RSI, score threshold)
  with per-rule cooldowns; fires in-app alerts + optional Telegram push.
- **Opportunities Scanner** (`/opportunities`): Deterministic Opportunity Score
  (0–100) with 8-factor weighting. Classifications: Strong Buy / Buy Candidate /
  Watch / Neutral / Avoid. Setup tags (breakout, RS leader, volatility compression,
  etc.), Entry Readiness (Ready / Wait for Confirmation / Wait for Pullback / Not Ready)
  with ATR-based entry guidance. Supports scanning watchlist, holdings, or NSE liquid 50.
  Bounded concurrency, one failed ticker does not fail the scan.
- **Portfolio Exit Review** (`/portfolio-review`): Reviews holdings for exit signals
  across 9 independent evidence groups. Classifications: Hold / Watch Closely /
  Reduce Review / Exit Review. Recommendation trend classification from history.
  Thesis invalidation price checking. Explainability: what changed, why flagged,
  what would improve the view. Never uses P&L as primary decision rule.

- **Recommendations page** (`/recommendations`): Full market scanning with universe
  selector (Nifty 50, Nifty Next 50, Midcap Select, NSE Liquid 50, Watchlist, Holdings).
  Ranked results with score bars, Buy/Hold/Sell filter strip, expandable cards with
  reasoning, strengths, concerns. Default universe: Nifty 50.
- **Expanded stock universes** (`lib/universe.ts`): Added Nifty Next 50 (50 stocks)
  and Midcap Select (50 stocks) arrays. Available in Recommendations, Opportunities
  Scanner, and batch Recommend API.
- **Dashboard index strip**: 6 index cards — NIFTY 50, SENSEX, BANK NIFTY, FIN NIFTY,
  NIFTY MIDCAP, NIFTY IT. 30-second auto-refresh.
- **Watchlist inline recommendations**: "Analyse All" button runs recommendations for
  all watchlist stocks, shows colored Buy/Hold/Sell badges with score inline on each card.
- **Portfolio Review history**: Past recommendation history loaded on page open for all
  holdings. Shows "Past Signals" timeline in expanded review cards.
- **Price chart line mode**: Toggle between candlestick and Google Finance-style line
  chart (AreaSeries) on the stock detail page.
- **LLM fallback**: Groq API (llama-3.3-70b-versatile) as automatic fallback when
  Gemini fails. Provider-independent abstraction in `lib/chatbot/llm.ts`.
- **Auto-refresh**: Stock detail page polls quotes every 30 seconds. Dashboard polls
  every 30 seconds (reduced from 120s).
- **Analytics fix**: Analytics API now merges both `holdings` table and `transactions`
  table data, with NaN/Infinity sanitization.

- **Moving Average Scanner** (`/ma-scanner`): Dedicated page for spotting MA crossovers.
  Tabs for 20/50/100/200 DMA. Shows SMA value, current price, crossover status badges
  (Crossed Above / Crossed Below), and visual proximity bars showing distance from each
  MA. Filter by: All, Crossed Above, Crossed Below, Near MA (within 2%). Stocks sorted
  by crossovers first, then proximity. Universe selector (Nifty 50, watchlist, holdings,
  etc.). Summary strip with above/below/crossed/near counts.
- **MA-aware horizon recommendations** (`lib/scoring.ts`): Short-term recommendations
  now primarily driven by 20-day SMA crossover (with 50-day as confirmation), medium-term
  by 50-day SMA, long-term by 200-day SMA (dominant signal with ±15 point adjustment).
- **Stock detail MA section** (`app/stock/[symbol]/page.tsx`): Individual stock pages now
  show 20/50/100/200 DMA values with distance from price (%), above/below badges, "Near"
  indicator (within 2%), recent crossover badges, and visual proximity bars. Data loaded
  automatically via `/api/ma-scanner?ticker=SYMBOL`.
- **Exit Planning** (`lib/exit-plan.ts`, `/api/exit-plan`): Comprehensive exit planning
  engine on each stock detail page. Enter an entry price (or auto-loaded from holdings)
  and get: urgency classification (EXIT_NOW / BOOK_PARTIAL / TIGHTEN_STOP / HOLD /
  ACCUMULATE) with 0–100 urgency score; bearish/bullish technical signals (RSI, MACD,
  MA position, volume distribution, BB, divergence) with weights; stop loss levels
  (ATR 2x/3x trailing, MA-based, support-based); target levels (resistance, BB upper,
  risk-reward 2:1 and 3:1); profit milestones at +10/15/25/50/75/100% and
  -5/10/15/25% with specific actions; re-entry levels (MA pullbacks, support bounce,
  lower BB). Deep-loss override escalates urgency when position is down ≥20%.

- **Tier 2: Advanced Market Intelligence Layer** (5 modules):
  - **Earnings Intelligence Engine** (`/earnings`): Generates earnings reports consuming
    financials + fundamentals + recommendation. Quality score (0–100 with EXCELLENT/GOOD/
    FAIR/POOR rating), quarterly history, surprise detection, trend analysis (linear slope,
    stddev), signal classification (positive/negative), recommendation impact assessment.
  - **Sector Rotation Intelligence** (`/sector-rotation`): Tracks 12 NSE sectors (~75 tickers).
    Builds momentum scores from 1W/1M/3M/6M returns. Detects rotation signals (emerging
    leaders, fading sectors). Market phase detection (risk-on / risk-off / rotation / consolidation).
    Sector outlooks with conviction levels.
  - **Portfolio Risk Simulator** (`/risk-simulator`): 8 preset stress scenarios (Nifty crash,
    inflation rise, crude spike, rupee depreciation, banking crash, IT rally, rate hike,
    recession). Per-holding impact using sector sensitivity matrices. Stress scores, recovery
    estimates, diversification effectiveness. Parameter overrides for custom scenarios.
  - **Correlation Intelligence Engine** (`/correlation`): Pearson correlation matrix across
    all portfolio holdings. Risk cluster detection (threshold 0.6). Rolling correlations at
    30/60/90-day windows. Diversification insights with actionable suggestions.
  - **Smart Alert Engine** (`/smart-alerts`): Proactive alerts from 10 categories:
    recommendation change, confidence shift, fundamental deterioration, valuation opportunity,
    risk alert, diversification warning, sector rotation, earnings, technical breakout,
    correlation spike. Priority levels (critical/high/medium/low) with suggested actions.

- **Tier 3: AI Research & Productivity Layer** (5 modules):
  - **AI Copilot** (`/copilot`): Natural language interface with intent-based routing (19 intents).
    Regex-based intent classification with ticker entity extraction. Handlers orchestrate
    existing services (portfolio, stocks, sectors, alerts, earnings, correlations, watchlist,
    journal, dividends, insider activity, IPO, multi-agent analysis, etc.).
    Persistent conversation history in `copilot_conversations` table.
  - **AI Research Notebook** (`/research-notebook`): Full CRUD for persistent research notes.
    9 categories (general, stock_analysis, sector_analysis, portfolio, macro, earnings, thesis,
    trade_idea, watchlist). Tags, linked tickers, favorite/archive. Content summarization
    extracts key_points, action_items, sentiment, linked_themes.
  - **RAG Knowledge Base** (`/knowledge-base`): Document management with 8 document types.
    Text chunking at 500-character boundaries (paragraph-aware). BM25-style keyword search
    with term frequency scoring across chunks. Linked tickers for filtering.
  - **AI Report Generator** (`/reports`): 8 report types (company analysis, portfolio review,
    sector review, opportunity report, risk assessment, earnings review, watchlist review,
    market outlook). Each report dispatches to a generator orchestrating existing services.
    Reports contain sections (text, tables, metrics grids, lists).
  - **Strategy Builder** (`/strategy-builder`): Visual rule builder with 13 fields (price, P/E,
    P/B, market cap, dividend yield, revenue growth, ROE, D/E, EPS, RSI, rec score, day change,
    volume) and 5 operators (>, >=, <, <=, =). Condition groups with AND/OR logic. Saved
    strategies with CRUD. Run against 50-stock universe using live market data + recommendations.

- **Navigation** (`components/Navbar.tsx`): Left-side hamburger menu with expandable sidebar.
  6 sections: Core (4 items), Intelligence (6 items), Portfolio Tools (6 items), Research (4 items),
  AI & Productivity (6 items — includes Multi-Agent Analysis), Investor Tools (5 items — Watchlist Manager,
  Investment Journal, Dividend Intelligence, Insider Activity, IPO Intelligence).
  Desktop primary nav inline. Mobile sidebar-only. Theme toggle in footer.

## Known data limitations

| Source | Issue | Status |
|--------|-------|--------|
| **MoneyControl** (general news) | Google News RSS `site:moneycontrol.com` searches can return articles that are months or years old (cache lag ≈ 600–900 days). No fix is possible without a paid MoneyControl API or web scraping. | Active limitation — stale MC articles are often mixed in with fresh items from ET/LiveMint/BSE |
| **MoneyControl** (ticker news) | Same Google News caching issue on `site:moneycontrol.com <ticker>` query | Active limitation |
| **NSE Bulk/Block Deals** | NSE API (`nseindia.com/api/block-deal`) blocks server-side requests. Falls back to Google News RSS search which can miss same-day deals | Active limitation |
| **ScoutQuest RSS** | Feed URL may be unreachable; falls back to Google News site search | Graceful fallback |
| **Insider Activity data** | No free real-time insider transaction API exists for Indian markets. The module uses synthetic/estimated data derived from shareholding patterns in fundamentals | Uses placeholder data — labels marked accordingly in UI |
| **Alpha Vantage** | Free tier limited to 25 API calls/day. PEG, analyst consensus, earnings dates can be missing or delayed for lesser-known stocks | Optional — missing data returns gracefully |

## Next steps (priority order)

- Telegram push alert integration (bot token + chat ID)
- Mobile-responsive improvements
- PWA support for offline access
- Quarterly (not just annual) financial statements on the stock page
- Sector performance heatmap on the analytics page
- Broker import (Zerodha CSV → auto-populate transactions)

---

## Changelog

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

Design: The calibration dashboard is purely advisory — it generates explainable
insights with evidence and suggested directions but never modifies scoring logic.
The `CalibrationSuggestion` type includes structured fields (category, severity,
evidence, current behavior, suggested direction) so future UI or ML calibration
modules can consume these outputs programmatically. The architecture separates
factor analysis, confidence analysis, and diagnostics into independent modules
that can be extended without restructuring.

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

Design: The engine is purely analytical — it reads `rec_history` rows, fetches
price data to measure outcomes, and computes statistics. It never modifies the
recommendation engine or its inputs. The `PerformanceAnalysis` output is designed
for consumption by future calibration modules, the chatbot, and analytics UI.
Score bucket performance and factor contribution analysis provide actionable
signals for engine tuning.

### 2026-07-13 — Phase 21: AI Research Report Generator

Built a report generation pipeline that converts the structured Research Workspace
into professional investment reports. Supports markdown, structured JSON, and
print-ready (PDF-optimized) output. Optional LLM enhancement for readability
(with strict guardrails: never invent data, never change scores/calls).

**New files in `lib/research/`:**

**`lib/research/templates.ts`** — 14 section renderers:
- `renderSection(workspace, sectionId)` → `SectionOutput` (title, content, availability)
- `renderAllSections(workspace, sections?)` → renders all or selected sections
- Each renderer formats one workspace section into markdown with tables, lists, metrics
- Sections: executive_summary, business_overview, competitive_position, fundamental_analysis,
  technical_analysis, valuation, risk_analysis, opportunity_analysis, trade_plan,
  exit_strategy, peer_comparison, news_summary, investment_thesis, final_recommendation
- Investment thesis includes Bull Case and Bear Case derived from existing strengths/risks

**`lib/research/report.ts`** — Report generator:
- `generateReport(workspace, options?)` → `GeneratedReport`
- Options: sections selection, table of contents, disclaimer, LLM enhancement, format
- Markdown format: full report with header, TOC, section dividers, disclaimer
- Structured format: JSON with metadata (ticker, recommendation, conviction) + sections
- LLM enhancement: optional Gemini pass for readability (strict prompt: never invent data)
- Falls back to unenhanced report if LLM fails or returns truncated output

**`lib/research/export.ts`** — Export pipeline:
- `exportResearchReport(symbol, options?)` → `ExportResult`
- Combines workspace generation + report generation + format export
- Formats: markdown (standard), structured_json (API-friendly), print_ready (PDF-optimized)
- Print-ready adds page breaks, title page, and HTML print directives
- Returns filename, MIME type, and output content

**Modified: `lib/research/index.ts`** — Added exports for report, templates, and export modules.

Design: The report generator never fetches data directly — it consumes a pre-built
`ResearchWorkspace`. The template layer is separate from the assembly layer so
individual sections can be rendered independently (e.g., in a UI card). The export
pipeline is a convenience wrapper that chains workspace → report → format in one call.

### 2026-07-13 — Phase 20: Investment Research Workspace

Built a comprehensive research workspace that consolidates all platform
intelligence into a single structured research report for any stock. Acts as a
pure aggregation layer — no calculations are duplicated.

**New directory: `lib/research/`** — 6 files:

**`lib/research/types.ts`** — Type definitions for all 12 research sections:
- `ResearchWorkspace` — complete research output container
- `BusinessOverview` — company info (name, sector, industry, summary, market cap)
- `CompetitivePosition` — strengths/weaknesses + RS + business quality
- `FundamentalAnalysis` — 6 sub-scores with detailed strengths/weaknesses
- `TechnicalAnalysis` — signal families + RS + regime + entry readiness
- `ValuationAnalysis` — PE/PB/PEG + earnings yield + dividend yield
- `RiskAnalysis` — risk score + beta + volatility + strengths/weaknesses
- `OpportunityAnalysis` — classification + categories + strengths/concerns
- `TradePlanSection` — entry zone, stop loss, targets, R:R, horizon
- `ExitStrategy` — classification, reasons, what changed, thesis invalidation
- `PeerComparison` / `PeerEntry` — multi-stock comparison with scoring
- `NewsSummary` — sentiment breakdown (positive/negative/neutral %)
- `InvestmentSummary` — 3-horizon recommendation + conviction + key points

**`lib/research/workspace.ts`** — Main orchestrator:
- `generateResearchWorkspace(symbol, options?)` → `ResearchWorkspace`
- Single `computeScoring()` call — all sections derive from this
- Supplementary: `getFundamentals()`, `assessOpportunity()`, `generateTradePlan()`,
  `assessExitReview()`, `buildPeerComparison()`
- Options: `includePeers` (default true), `includeExitReview` (default true)

**`lib/research/sections.ts`** — 12 section builder functions:
- Each function extracts and structures one section from `ScoringResult` + supplementary data
- No recalculation — pure data transformation and formatting

**`lib/research/peers.ts`** — Peer comparison engine:
- Sector-based peer matching (12 sectors, 80+ tickers)
- Scores up to 4 peers via existing `computeScoring()`
- Ranks all peers + target stock, generates comparison summary

**`lib/research/summary.ts`** — Text summary generator:
- `generateResearchSummary(workspace)` → human-readable markdown summary
- Designed for chatbot consumption

**`lib/research/index.ts`** — Public API re-exporting all modules + types.

**Modified: `lib/chatbot/tools.ts`** — Added `getResearchWorkspace()` tool (14th tool).
**Modified: `lib/chatbot/context-builder.ts`** — `research_request` executor now uses
  the full research workspace instead of basic `analyzeStock`.
**Modified: `lib/chatbot/index.ts`** — Exports `getResearchWorkspace`.

Design: The research workspace is reusable by the stock detail page, chatbot,
and any future interface. Additional sections can be added by implementing a
new builder function in `sections.ts` and wiring it in `workspace.ts`. The
workspace is also available as a chatbot tool for "tell me about X" queries.

### 2026-07-12 — Phase 19: Proactive Portfolio Insights Engine

Built a proactive insight engine that automatically identifies portfolio strengths,
risks, alerts, and opportunities without waiting for user queries. Reuses all
existing engines — no new calculations.

**New file: `lib/portfolio-ai/insight-engine.ts`** — Main entry point:
- `generateProactiveInsights()` → `ProactiveInsights`
- Returns `{ strengths[], risks[], alerts[], opportunities[], summary }`
- `identifyStrengths()` — highest quality, strongest technical setups, best performers
- `identifyRisks()` — laggards, exit-flagged, concentration, weak diversification,
  elevated volatility, heavy Sell-rated positions
- Summary auto-generated from findings

**New file: `lib/portfolio-ai/alerts.ts`** — Intelligent alert generation:
- `generateAlerts(holdings, riskAnalysis, allocationAnalysis)` → `PortfolioAlert[]`
- Alert categories: risk, allocation, recommendation, exit, opportunity, performance
- Severity levels: critical, warning, info
- Triggers: very high risk, concentration breach, exit conditions, Sell signals on
  active holdings, oversized positions, weak R:R, significant losses (>20%)
- Sorted by severity (critical first)

**New file: `lib/portfolio-ai/opportunities.ts`** — Opportunity identification:
- `identifyOpportunities(holdings)` → `PortfolioOpportunity[]`
- 6 opportunity types: strong_entry, approaching_buy_zone, breakout_candidate,
  turnaround_candidate, high_opportunity_score, add_to_winner
- Each opportunity includes ticker, reason, score, entry_score, R:R, categories
- Sorted by score descending

**Modified: `lib/portfolio-ai/index.ts`** — Exports new modules + types.
**Modified: `lib/chatbot/tools.ts`** — Added `getPortfolioInsights()` tool (13th tool).
**Modified: `lib/chatbot/router.ts`** — Added `portfolio_insights` intent (16th intent).
**Modified: `lib/chatbot/context-builder.ts`** — Wired portfolio_insights executor.
**Modified: `lib/chatbot/prompts.ts`** — Portfolio insights uses "portfolio" template.
**Modified: `lib/chatbot/index.ts`** — Exports `getPortfolioInsights`.

Design: The insight engine is reusable by both dashboard UI and chatbot. It
delegates entirely to existing modules (Recommendation, Exit Review, Opportunity
Scanner, Risk, Allocation analysis). Future features (scheduled insight emails,
push notifications, trend-over-time tracking) can consume the same structured
output without modification.

### 2026-07-12 — Phase 18: Portfolio AI Engine

Built an intelligent portfolio analysis layer that answers questions about
portfolio health, risk, allocation, performance, and recommendations. Reuses
all existing engines — no calculations are duplicated.

**New directory: `lib/portfolio-ai/`** — 7 files:

**`lib/portfolio-ai/types.ts`** — Type definitions:
- `HealthRating` — EXCELLENT/GOOD/FAIR/POOR/CRITICAL
- `HoldingInsight` — per-holding analysis (recommendation, RS, exit, categories, P&L, weight)
- `ConcentrationWarning` — position/sector threshold breaches
- `AllocationInsight` — diversification observations
- `PortfolioRecommendationSummary` — Buy/Hold/Sell counts + strongest conviction
- `PerformanceSummary` — best/worst, win rate, unrealized gains/losses
- `PortfolioHealthResult` — complete structured output
- `PortfolioRiskAnalysis` — risk scoring with high-risk holdings identification
- `PortfolioAllocationAnalysis` — HHI, diversification score/rating

**`lib/portfolio-ai/analyzer.ts`** — Main entry point:
- `analyzePortfolio()` → `PortfolioHealthResult`
- Combines all sub-modules into one structured assessment
- Health score from recommendation quality, diversification, risk inverse, win rate
- Identifies strongest, weakest, and attention-needed holdings
- Generates human-readable explanation

**`lib/portfolio-ai/insights.ts`** — Per-holding intelligence:
- `buildHoldingInsights()` — scores every holding through Recommendation Engine,
  Opportunity Scanner, and Exit Review Engine
- `summarizeRecommendations()` — Buy/Hold/Sell distribution
- `summarizePerformance()` — best/worst performers, win/loss rate

**`lib/portfolio-ai/allocation.ts`** — Allocation analysis:
- Diversification score (0–100) from position count, sector breadth, HHI
- Concentration warnings (position >20%, sector >35%)
- Allocation insights (underdiversified, sector-heavy, oversized positions)
- HHI (Herfindahl-Hirschman Index) for concentration measurement

**`lib/portfolio-ai/risk.ts`** — Risk analysis:
- Risk score (0–100) from drawdown, volatility, concentration, high-risk count
- Identifies high-risk holdings (Sell recommendation, EXIT/REDUCE exit review, laggards)
- Identifies weak risk/reward holdings (R:R < 1.0)
- Risk rating: LOW/MODERATE/HIGH/VERY_HIGH

**`lib/portfolio-ai/summary.ts`** — Portfolio data fetcher:
- `fetchPortfolioSnapshot()` — parallel fetch of summary, risk, allocation, market context
- Reuses existing chatbot tools — no direct DB/API access

**`lib/portfolio-ai/index.ts`** — Public API re-exporting all modules.

**Modified: `lib/chatbot/tools.ts`** — Added `getPortfolioHealth()` tool (12th tool).
**Modified: `lib/chatbot/router.ts`** — Added `portfolio_health` intent (15th intent).
**Modified: `lib/chatbot/context-builder.ts`** — Wired portfolio_health executor.
**Modified: `lib/chatbot/prompts.ts`** — Portfolio health uses "portfolio" template.
**Modified: `lib/chatbot/index.ts`** — Exports `getPortfolioHealth`.

Design: Portfolio AI is an intelligence layer over existing modules. The chatbot
queries it through a single `getPortfolioHealth()` tool instead of combining
multiple engine outputs manually. Future features (rebalancing suggestions,
tax-loss harvesting, portfolio forecasting) can be added as new sub-modules
without restructuring.

### 2026-07-12 — Phase 17: Chatbot UI

Built the complete AI Chat interface — a dedicated page with modern conversational
UX inspired by ChatGPT/Perplexity. The UI is a pure presentation layer over the
orchestration layer (Phase 16) and backend tools (Phase 15). No business logic
exists inside React components.

**New page: `app/chat/page.tsx`** — Full chat page:
- Session-based message state (user/assistant messages)
- Sends queries to `/api/chat` with conversation history for context
- Abort/stop generation, regenerate last response, clear conversation
- Empty state with suggested prompts, active state with message list
- Auto-scroll on new messages

**New API route: `app/api/chat/route.ts`** — Chat endpoint:
- POST with `{ query, history }` → calls `orchestrate()` from chatbot module
- Builds contextual query from conversation history for follow-up questions
- Returns `{ response, intents, has_data, guard_passed }`

**New directory: `components/chat/`** — 14 components:
- `ChatHeader.tsx` — Status indicator + clear button
- `ChatWindow.tsx` — Scrollable message list with auto-scroll
- `ChatInput.tsx` — Auto-resizing textarea, Enter to send, Shift+Enter for newline,
  stop button during generation
- `ChatMessage.tsx` — User/assistant bubbles with full markdown rendering
  (headings, lists, bold, italic, code blocks, inline code)
- `MessageActions.tsx` — Copy to clipboard + regenerate
- `SuggestedPrompts.tsx` — 8 example prompts as clickable cards
- `TypingIndicator.tsx` — Animated dots during loading
- `ChatSidebar.tsx` — Session info panel (extensible for future history)
- `StockCard.tsx` — Stock analysis summary with factor bars
- `ComparisonCard.tsx` — Multi-stock comparison table
- `RecommendationCard.tsx` — Recommendation with strengths/weaknesses
- `OpportunityCard.tsx` — Opportunity scan results
- `TradePlanCard.tsx` — Entry zone, stop loss, targets, R:R ratio
- `PortfolioCard.tsx` — Portfolio summary with metrics

**Modified: `components/Navbar.tsx`** — Added "AI Chat" as first nav item.

Design: The chat page uses the full viewport height minus navbar. Suggested
prompts appear on empty state. Messages render markdown with code block support.
Rich cards are available as structured response components. All styling follows
the existing navy/gold theme with dark mode support.

### 2026-07-12 — Phase 16: Chatbot Orchestration Layer

Built the intelligence layer that sits between the chatbot UI and the backend
engines. Follows a strict User → Intent Router → Backend Tools → Context Builder
→ LLM → Guardrails → Response architecture. The LLM NEVER generates recommendations
or calculations independently — it only explains structured outputs from the
platform's own engines.

**New file: `lib/chatbot/router.ts`** — Intent routing system:
- 14 supported intents: analyze_stock, compare_stocks, explain_recommendation,
  explain_opportunity, explain_entry_readiness, explain_exit_review,
  generate_trade_plan, opportunity_search, portfolio_summary, portfolio_risk,
  portfolio_allocation, recommendation_history, market_overview, research_request
- Keyword + regex pattern matching with confidence scoring
- Multi-intent support: a single query can trigger multiple intents
- `expandIntents()` — auto-adds related intents (e.g. analyze → entry + trade)
- Ticker extraction from natural language with common-word filtering
- Extensible: add intents by appending to INTENT_DEFINITIONS array

**New file: `lib/chatbot/context-builder.ts`** — Context construction:
- Maps each intent to the appropriate backend tool(s)
- Executes tools, collects structured outputs into `ContextSection[]`
- Deduplicates identical intent+params combinations
- `contextToText()` — renders sections as labeled blocks for LLM consumption
- Clean data only — no raw API payloads or provider internals exposed

**New file: `lib/chatbot/prompts.ts`** — Prompt template system:
- 8 templates: recommendation, portfolio, comparison, trade, exit, opportunity,
  research, general
- System prompt embeds strict guardrail rules (never fabricate, never override)
- `selectTemplate()` — picks best template from intent combination
- `buildUserPrompt()` — combines user query + structured context for LLM

**New file: `lib/chatbot/llm.ts`** — Provider-independent LLM abstraction:
- `LLMProvider` interface: `{ name, generate(messages, config) }`
- `geminiProvider` — Gemini 2.5 Flash via REST API (default)
- `setLLMProvider()` / `getLLMProvider()` — swap providers at runtime
- Future migration (OpenAI, Claude, local models) requires only a new adapter

**New file: `lib/chatbot/guards.ts`** — Response guardrails:
- 6 guard rules: no independent recommendations, no fabricated scores,
  no indicator calculations, no data invention, no engine overrides,
  no fabricated prices
- Post-generation validation with violation reporting
- `buildFallbackResponse()` — meaningful fallbacks for: no_data, unknown_intent,
  tool_failure, empty_response, provider_failure

**Modified: `lib/chatbot/index.ts`** — Now exports full orchestration API:
- `orchestrate(query, config?)` — complete pipeline in one call
- All router, context-builder, prompt, LLM, and guard exports

Design: The orchestration layer is completely UI-independent. Any future interface
(Web chat, mobile app, API endpoint, Telegram bot, voice assistant, MCP server)
can call `orchestrate(query)` and receive a guardrail-validated natural language
response backed by the platform's own analysis engines.

### 2026-07-12 — Phase 15: Chatbot Tool Layer

Built the backend tool layer that powers the AI chatbot. The chatbot NEVER
generates recommendations independently — every investment decision comes
from the project's own engines. These tools are structured internal APIs
that any future conversational interface will communicate through.

**New directory: `lib/chatbot/`** — 3 files:

**`lib/chatbot/types.ts`** — Typed response interfaces for all 11 tools:
- `ToolResult<T>` — standard envelope: `{ success, data?, error? }`
- `StockAnalysis` — full analysis output (recommendation, factors, horizons,
  technical summary, RS, regime, fundamental intelligence, entry readiness,
  trade plan, data quality, reasoning)
- `StockComparison` / `StockComparisonEntry` — multi-stock comparison
- `RecommendationExplanation` — detailed factor/horizon breakdown
- `OpportunityScanResult` / `OpportunityScanEntry` — scanner output
- `TradePlanResult` — trade plan with entry readiness context
- `ExitReviewResult` — exit review with evidence and guidance
- `RecHistoryResult` — recommendation history with change explanations
- `PortfolioSummaryResult` — positions, P&L, XIRR
- `PortfolioRiskResult` — drawdown, volatility, Sharpe, beta, concentration
- `PortfolioAllocationResult` — sector and position allocation
- `MarketContextResult` — regime, trend, volatility state

**`lib/chatbot/tools.ts`** — 11 tool implementations:
- `analyzeStock(symbol, horizon)` — full scoring + entry readiness + trade plan
- `compareStocks(symbols)` — side-by-side comparison sorted by opportunity score
- `explainRecommendation(symbol)` — detailed factor breakdown with strengths/weaknesses
- `getOpportunityScan(filters)` — opportunity scanner with universe/score/class filters
- `getTradePlan(symbol)` — actionable trade plan with recommendation context
- `getExitReview(symbol)` — exit review with evidence groups and improvement guidance
- `getRecommendationHistory(symbol)` — historical snapshots with change explanations
- `getPortfolioSummary()` — positions, invested, current, P&L, XIRR
- `getPortfolioRisk()` — drawdown, volatility, Sharpe, beta, concentration
- `getPortfolioAllocation()` — sector and position allocation
- `getMarketContext()` — current market regime and evidence

**`lib/chatbot/index.ts`** — Public API re-exporting all tools and types.

Every tool delegates to existing modules: `computeScoring`, `assessOpportunity`,
`generateTradePlan`, `assessExitReview`, `getRecHistory`, `getAllPositions`,
`getTransactions`, `xirr`, `detectMarketRegime`, `getUniverse`, `getProvider`.
No recommendation logic, technical calculations, fundamental calculations,
risk calculations, or portfolio calculations are duplicated.

Design: These tools are internal APIs. Future chatbot conversations communicate
exclusively through these functions. Future features (voice, Telegram bot,
scheduled reports) can reuse the same tool layer.

### 2026-07-12 — Phase 14: Trade Planning Engine

Added an actionable Trade Planning Engine that converts recommendation and
entry readiness outputs into structured trade plans. Completes the three-layer
decision stack: WHAT (recommendation) → WHEN (entry readiness) → HOW (trade plan).

**New file: `lib/trade-types.ts`** — Type definitions:
- `EntryZone` — `{ low, high, reason }`
- `StopLoss` — `{ price, reason, distance_pct }`
- `Target` — `{ price, label, reward_pct }`
- `HoldingHorizon` — INTRADAY | SWING | POSITIONAL | LONG_TERM
- `TradePlan` — full plan: entry_zone, stop_loss, targets[], risk_per_share,
  reward_per_share, risk_reward_ratio, holding_horizon, confidence,
  strengths[], concerns[], explanation

**New file: `lib/trade-plan.ts`** — Trade plan generation engine:
- `computeEntryZone()` — ATR-based zones with context-aware logic:
  confirmed breakout (entry near breakout level), unconfirmed breakout
  (cautious entry), pullback in uptrend (entry near support), near support
  (favorable R/R zone), default (ATR band around current price)
- `computeStopLoss()` — support-based stop with 0.5 ATR buffer, breakout-based
  stop below breakout level, or default 1.5× ATR below entry midpoint
- `computeTargets()` — multi-level targets: T1 (nearest resistance or 1.5× risk),
  T2 (50-day high or 2.5× risk), T3 stretch (4× risk for strong setups with
  confirmed trend + RS)
- `suggestHorizon()` — derived from fundamental quality + trend + RS:
  strong fundamentals + strong trend → LONG_TERM, fundamentals + uptrend →
  POSITIONAL, breakout/compression/uptrend → SWING
- `computePlanConfidence()` — from entry readiness score, R/R quality,
  trend alignment, volume, regime, RS, and data quality
- `generateTradePlan(ScoringResult)` → `TradePlan | null` (null when
  price/ATR unavailable)
- All calculations reuse existing indicators from ScoringResult — no new
  technical computations

**Modified: `lib/opportunity-types.ts`** — `OpportunityResult` gains optional
`trade_plan?: TradePlan`.

**Modified: `lib/opportunities.ts`** — `assessOpportunity()` calls
`generateTradePlan()` and includes the result. New type re-exports:
`TradePlan`, `EntryZone`, `StopLoss`, `Target`, `HoldingHorizon`.

Design: Trade plan is an independent layer — it never modifies the
recommendation score or entry readiness. Returns null gracefully when
insufficient data is available (no ATR/price). The plan is included in
the scanner output and available via the existing `/api/opportunities`
endpoint without API contract changes.

### 2026-07-12 — Phase 13: Entry Readiness Engine

Added a dedicated Entry Readiness Engine that answers WHEN to buy, independent
from the recommendation engine (which answers WHAT to buy). A stock can be a
strong BUY recommendation with LOW entry readiness (good company, bad timing).

**New file: `lib/trade-setup.ts`** — Structured trade setup snapshot:
- `TradeSetup` interface: trend alignment, S/R distances, breakout state,
  pullback quality, volume state, volatility regime, regime/RS confirmation,
  price/ATR/support/resistance levels
- Classification functions for each dimension using existing technical
  intelligence — no new indicator calculations
- `buildTradeSetup(ScoringResult)` — single entry point producing the snapshot

**New file: `lib/entry-readiness.ts`** — Entry timing analysis engine:
- 10-factor weighted entry score: trend alignment (18%), momentum (12%),
  support proximity (12%), breakout quality (10%), volume confirmation (10%),
  regime alignment (8%), RS confirmation (8%), pullback quality (8%),
  resistance clearance (8%), volatility condition (6%)
- Contextual adjustments (max ±8): confirmed breakout + volume, high-quality
  pullback + regime alignment, near-resistance without breakout, expanding
  volatility with weak momentum, volume divergence in uptrend
- `EntryBias` classification: STRONG_ENTRY (≥75), FAVORABLE (≥60), NEUTRAL
  (≥45), UNFAVORABLE (≥30), AVOID_ENTRY (<30)
- Confidence from data completeness, factor agreement, score conviction,
  and data quality
- Explanation builder with ATR-based stop levels and S/R context
- `computeEntryReadiness(ScoringResult)` → `EntryReadinessResult`

**Modified: `lib/scoring.ts`** — `ScoringResult` gains optional
`entry_readiness?: EntryReadinessResult`. `computeScoring()` calls
`computeEntryReadiness()` and attaches the result. Existing consumers
are unaffected (field is additive and optional).

**Modified: `lib/opportunity-types.ts`** — `OpportunityResult` gains
optional `entry_readiness?: EntryReadinessResult`.

**Modified: `lib/opportunities.ts`** — `assessOpportunity()` passes
`entry_readiness` from `ScoringResult` into the opportunity result.

**Modified: `app/opportunities/page.tsx`** — Summary row shows entry
score with color-coded bias. Expanded detail replaces the old entry
readiness section with the new entry score, bias label, confidence,
score bar, and explanation text. Falls back to old display when entry
readiness is unavailable.

Design: Entry Readiness is completely independent from Buy/Hold/Sell.
Recommendation Score is never modified. Entry Readiness acts as an
additional decision layer — the user sees both "what to buy" and
"when to buy" as separate signals.

### 2026-07-12 — Phase 12: Opportunity Classification Engine

Added a rule-based classification engine that categorizes each scanned stock
into one or more meaningful investment opportunity categories. Classifications
explain *why* a stock appears in the scanner — its investment style or thesis
— rather than just assigning a numeric score.

**New file: `lib/opportunity-rules.ts`** — Modular classification rules:
- `ClassificationRule` interface: `{ type, evaluate: (ScoringResult) → result | null }`
- 10 initial categories, each as an independent rule function:
  - **Quality Compounder** — high business quality, earnings quality, consistency
  - **Value Opportunity** — attractive valuation with decent fundamentals
  - **Turnaround Candidate** — weak past performance with early recovery signals
  - **Momentum Leader** — strong trend, momentum, and volume confirmation
  - **Breakout Candidate** — near/at breakout from consolidation, volatility compression
  - **Break & Retest** — pullback to support in an uptrend, classic continuation
  - **High Relative Strength** — consistently outperforming the broader market
  - **Low Risk Compounder** — low volatility, solid fundamentals, conservative balance sheet
  - **Recovery Candidate** — beaten down with intact fundamentals, oversold conditions
  - **Watchlist Candidate** — mixed signals with positive elements worth monitoring
- Every rule reuses existing engine outputs (fundamental intelligence, technical
  details, relative strength, risk, valuation) — no duplicated calculations
- New categories can be added by defining a new rule function and appending it
  to the `RULES` array — no other file needs to change

**New file: `lib/opportunity-classifier.ts`** — Registry-based classification engine:
- `classifyOpportunity(ScoringResult)` runs all rules, collects matches, sorts
  by confidence (highest first)
- A stock can belong to multiple categories simultaneously

**Modified: `lib/opportunity-types.ts`** — New types:
- `OpportunityCategoryType` — union of 10 category identifiers
- `CATEGORY_LABELS` — human-readable labels for each category
- `OpportunityCategoryResult` — `{ type, confidence, reasons[], strengths[], concerns[] }`
- `OpportunityResult` gains a `categories: OpportunityCategoryResult[]` field

**Modified: `lib/opportunities.ts`** — `assessOpportunity()` now calls
`classifyOpportunity()` and includes the results in the response.
New type re-exports: `OpportunityCategoryType`, `OpportunityCategoryResult`,
`CATEGORY_LABELS`.

**Modified: `app/opportunities/page.tsx`** — Displays category badges in the
expanded detail section with confidence percentages and tooltip showing reasons.

Design: Classification complements the recommendation engine. Recommendation
Score remains the primary investment decision signal. Categories explain
investment style. Architecture is extensible — adding a new category requires
only a new rule function in `opportunity-rules.ts`.

### 2026-07-12 — Phase 11: Opportunity Scanner 2.0

Redesigned the Opportunity Scanner from a simple score-ranker into a two-stage
stock discovery engine. The scanner now independently identifies investment
opportunities using both the recommendation engine and the Fundamental
Intelligence Engine.

**New file: `lib/opportunity-types.ts`** — Dedicated type definitions:
- `EligibilityFilter` — configurable thresholds (min_data_quality,
  require_fundamentals, require_financials, min_market_cap, min_avg_volume)
- `EligibilityResult` — { eligible, reasons[] }
- `OpportunityResult` — expanded with `recommendation` (Buy/Hold/Sell),
  `recommendation_score`, `recommendation_confidence`, `confidence`,
  `strengths[]`, `concerns[]`, `risks[]` (backward-compat alias),
  `fundamental_summary` (overall, business_quality, earnings_quality,
  profitability, growth), and two new setup tags: `EARNINGS_QUALITY`,
  `BUSINESS_QUALITY`
- `ScannerMeta`, `ScannerOutput` — structured scanner envelope types

**Rewritten: `lib/opportunities.ts`** — Two-stage discovery engine:
- **Stage 1 — Eligibility Filtering**: `checkEligibility(scoring, filter)`
  applies configurable data-quality and fundamental-data-availability gates.
  Eligibility only affects scanner results — manual stock analysis always works.
- **Stage 2 — Opportunity Ranking**: `computeOpportunityScore()` blends
  medium-horizon score (20%), technical (12%), relative strength (12%),
  fundamental (10%), business quality (8%), earnings quality (8%), valuation
  (8%), risk (8%), sentiment (5%), horizon agreement (5%), fundamental
  confidence (4%). Contextual adjustments for regime, breakouts, resistance,
  data quality, and fundamental intelligence quality (max ±10 total).
- `computeOpportunityConfidence()` — independent confidence metric combining
  data quality, factor coverage, fundamental intelligence coverage, horizon
  agreement, and score distance from neutral.
- Expanded `detectSetupTags()` adds `EARNINGS_QUALITY` and `BUSINESS_QUALITY`
  tags when the fundamental intelligence engine scores ≥ 70.
- Entry readiness now considers earnings quality and business quality signals.
- `buildStrengths()`, `buildConcerns()`, `buildReasons()` — richer
  explainability using fundamental intelligence sub-scores.

**Modified: `app/api/opportunities/route.ts`** — Now runs Stage 1 eligibility
filtering via `assessOpportunityWithEligibility()`. Accepts new query params:
`minDataQuality`, `requireFundamentals`, `requireFinancials`, `minMarketCap`,
`minAvgVolume`. Response `meta` includes `eligible`, `filtered_out`, and
`eligibility_filter`. Fully backward-compatible — no required params changed.

**Modified: `app/opportunities/page.tsx`** — UI now displays `strengths` and
`concerns` instead of the old `reasons`/`risks` labeling. The `risks` field
remains in the API response as a backward-compat alias.

Design: Recommendation Score and Opportunity Score are separate concepts.
Scanner eligibility never prevents manual analysis. Future opportunity
classifications can be added by extending `OpportunityClassification` and the
`classify()` function without touching other modules.

### 2026-07-12 — Phase 10B: Long-term Business & Earnings Quality

Extended the Fundamental Intelligence Engine with long-term quality analysis.
Two new modules distinguish genuinely high-quality businesses from companies
that appear strong only because of one flattering year. Both use progressive
scoring (no hard pass/fail thresholds) and degrade gracefully when data is
missing (reducing confidence rather than penalizing).

**New file: `lib/fundamentals/business-quality.ts`** — Multi-year business
quality analysis across 4 dimensions:
- Multi-year Revenue & Earnings Growth: average growth rate, positive-year
  proportion, growth volatility (coefficient of variation).
- Business Efficiency Consistency: multi-year ROE series, ROCE series, and
  operating margin series — each scored on level, consistency (CV), and whether
  they remained positive across all years.
- Balance Sheet Quality: debt/equity trend across years, current ratio trend,
  and whether leverage is improving or deteriorating.
- Financial Stability: revenue coefficient of variation, net margin standard
  deviation across reported years.

**New file: `lib/fundamentals/earnings-quality.ts`** — Cash-earnings
alignment across 4 dimensions:
- CFO/PAT Analysis: Operating Cash Flow / Profit After Tax ratio (latest and
  multi-year average). Ratio ≥ 1.0 = high-quality earnings.
- Cash Generation Quality: OCF as a proportion of revenue, positivity across
  years, and stability of that conversion.
- Free Cash Flow Quality: FCF positivity across years, growth trend, and
  FCF/NI alignment.
- Cash Conversion Consistency: standard deviation of the OCF/Revenue ratio
  across years — erratic conversion signals working-capital-dependent earnings.

**Modified: `lib/fundamentals/index.ts`** — `FundamentalIntelligence` now
includes `business_quality` and `earnings_quality` sub-scores. Overall
Fundamental Score weights updated: growth 15%, profitability 20%, balance
sheet 15%, consistency 10%, business quality 20%, earnings quality 20%.
Valuation quality remains excluded (scored separately by the recommendation
engine). Weight redistribution continues to handle unavailable sub-scores.

**Tests: `tests/fundamentals.test.ts`** — expanded from 85 to 124 tests,
covering both new modules, progressive scoring, graceful degradation, and
composite integration.

### 2026-07-12 — Phase 10: Modular Fundamental Intelligence Engine

Upgraded the single Fundamental Score into five independent, explainable
sub-scores under `lib/fundamentals/`, each producing
`{ score, available, strengths[], weaknesses[], explanation }`:

- **`business-growth.ts`** — revenue growth, earnings growth (forward EPS or
  net-income history), multi-year growth trend, growth stability (YoY variance).
- **`profitability.ts`** — ROE, ROA, ROCE (Operating Income / (Total Assets −
  Current Liabilities), computed from statements), operating margin, net margin.
- **`balance-sheet.ts`** — debt/equity, current ratio, multi-year debt trend,
  cash-vs-debt cushion, shareholder equity health.
- **`valuation-quality.ts`** — PE, PB, PEG, earnings yield with the sector-aware
  thresholds moved verbatim from `scoring.ts` (valuation factor is numerically
  unchanged).
- **`consistency.ts`** — multi-year earnings/revenue/free-cash-flow consistency
  and net-margin stability, so a single flattering year cannot dominate.
- **`common.ts`** — shared `FundamentalSubScore` type and statement-row helpers
  (no duplicated financial calculations across modules).
- **`index.ts`** — `computeFundamentalIntelligence(fund, fin)` combines
  growth 25% + profitability 30% + balance sheet 20% + consistency 25% into the
  overall Fundamental Score, redistributing weights over available sub-scores.
  Valuation quality is computed alongside but excluded from the overall score
  because the recommendation engine weighs valuation as its own factor
  (avoids double-counting price).

**Modified: `lib/scoring.ts`** — `scoreFundamental()` and `scoreValuation()` are
now thin delegates to the intelligence engine; the sector threshold tables moved
to `valuation-quality.ts`. `ScoringResult` gains an optional additive
`fundamental_details` field exposing all sub-scores for future chatbot
explanations. The recommendation engine continues to consume a single
Fundamental Score — no UI or API contract changes. Missing metrics degrade
gracefully (sub-scores report `available: false` and their weight is
redistributed).

**New tests: `tests/fundamentals.test.ts`** — 85 tests covering each module,
composite weighting, valuation exclusion, graceful degradation, determinism,
and score bounds.

### 2026-07-11 — Phase 9C: Unified Normalization Layer

Normalization layer ensuring all downstream modules consume standardized models
regardless of data provider. No UI, API contract, or caching changes.

**New file: `lib/data-providers/models.ts`** — Unified normalized models:

- `NormalizedQuote` — adds `provider_ticker` (replaces Yahoo-specific `ticker`),
  `meta.source` tag, `meta.fetched_at` timestamp.
- `NormalizedFundamentals` — enriched superset: adds `peg_ratio`, `ebitda`,
  `gross_profit`, `revenue_per_share`, `country`, `day50_ma`, `day200_ma`,
  `shares_outstanding`, analyst consensus fields (target price + 5-level ratings).
- `NormalizedCompanyOverview` — merged superset of Yahoo Fundamentals + Calendar +
  Alpha Vantage Overview into a single object.
- `NormalizedEarnings` — annual + quarterly EPS with surprise data.
- `NormalizedFinancials`, `NormalizedCalendar`, `NormalizedCryptoQuote`,
  `NormalizedScenario`, `NormalizedSearchResult` — provider-tagged versions of
  existing types.
- `DataMeta` — `{ source: DataSource, fetched_at: string }` on every model.

**New file: `lib/data-providers/normalizers.ts`** — Pure conversion functions:

- `normalizeYahooFundamentals(f)` / `normalizeAlphaFundamentals(ov)` — each
  provider's output → `NormalizedFundamentals`.
- `mergeFundamentals(yahoo, alpha)` — combines both sources, preferring Yahoo for
  core Indian market data, Alpha Vantage for PEG ratio, analyst consensus, EBITDA.
- `normalizeYahooCompanyOverview(fund, cal)` / `normalizeAlphaCompanyOverview(ov)`
  — each provider → `NormalizedCompanyOverview`.
- `mergeCompanyOverview(yahoo, alpha)` — best-of-both merge.
- `normalizeQuote`, `normalizeFinancials`, `normalizeCalendar`, `normalizeCryptoQuote`,
  `normalizeSearchResult(s)`, `normalizeEarnings`, `normalizeScenario`.
- Backward-compatibility adapters: `toQuote()`, `toFundamentals()`, `toSearchResult()`
  — convert normalized models back to legacy types for gradual migration.

**Modified: `lib/scoring.ts`** — Scoring functions now accept `NormalizedFundamentals`:

- `scoreFundamental()`, `scoreValuation()`, `scoreRisk()` — all switched from
  raw `Fundamentals` to `NormalizedFundamentals`.
- PEG ratio computation now uses `fund.peg_ratio` (from Alpha Vantage when available)
  with fallback to manual `pe / (revenue_growth * 100)` calculation.
- `computeScoring()` normalizes raw fundamentals via `normalizeYahooFundamentals()`
  before passing to scoring functions.

**Modified: `lib/data-providers/index.ts`** — Re-exports all normalized models and
normalizer functions.

### 2026-07-11 — Phase 9B: Alpha Vantage Integration

Alpha Vantage added as a supplementary market data source. Yahoo Finance remains
the primary and default provider — Alpha Vantage is additive, not a replacement.
No UI, API contract, scoring, or recommendation logic changes.

**New file: `lib/data-providers/alpha-client.ts`** — Rate-limit-aware HTTP client:

- API key from `ALPHA_VANTAGE_API_KEY` env var (optional — app works without it).
- Sliding-window rate limiter (5 requests / 60s, conservative for free tier).
- 15s request timeout with `AbortController`.
- Error classification: `rate_limit`, `invalid_key`, `invalid_symbol`, `network`,
  `timeout`, `unknown` — parsed from Alpha Vantage's various error response formats
  (`Error Message`, `Note`, `Information` fields).
- All responses cached through the existing `lib/cache.ts` TTL cache.
- `isAlphaVantageConfigured()` guard for optional usage.

**New file: `lib/data-providers/alpha-provider.ts`** — Supplementary data methods:

- `getCompanyOverview(symbol)` → `CompanyOverview` (1h cache): PEG ratio, analyst
  target price, analyst ratings breakdown, 50/200-day MA, shares outstanding —
  fields Yahoo doesn't expose.
- `getEarnings(symbol)` → `EarningsResult` (12h cache): annual + quarterly EPS with
  surprise data (reported vs estimated EPS, surprise %).
- `getEconomicIndicator(indicator, interval)` → `EconomicIndicator` (24h cache):
  GDP, CPI, inflation, unemployment, treasury yields, and more.
- `getGlobalQuote(symbol)` → `Quote` (5min cache): normalized to standard `Quote` type.
- `getDailyOHLCV(symbol)` → `OHLCVBar[]` (15min cache): full daily history.
- `overviewToFundamentals(symbol)` → `Fundamentals`: maps `CompanyOverview` into the
  standard `Fundamentals` type for cross-provider compatibility.

**Modified: `lib/data-providers/index.ts`** — Re-exports all Alpha Vantage
supplementary types and functions. `getProvider()` still returns `YahooProvider`
by default.

**Modified: `.env.example`** — Documents `ALPHA_VANTAGE_API_KEY` (optional).

### 2026-07-11 — Phase 9: Market Data Provider Abstraction

Architectural refactor introducing a provider abstraction layer to decouple the
application from Yahoo Finance. No UI changes, no API contract changes, no
scoring or recommendation logic changes.

**New directory: `lib/data-providers/`** — Provider abstraction layer:

- **`types.ts`**: Standardized market data types (`Quote`, `OHLCVBar`, `Candle`,
  `Fundamentals`, `Financials`, `CalendarEvents`, `SearchResult`, `CryptoQuote`,
  `Scenario`, `OHLC_RANGES`) consumed by all application code.

- **`provider.ts`**: `MarketDataProvider` interface — declares `getQuote()`,
  `getHistory()`, `getHistoryOHLCV()`, `getOHLC()`, `getFundamentals()`,
  `getFinancials()`, `getCalendar()`, `searchSymbols()`, `getCrypto()`,
  `analyzeScenario()`, `resolveSymbol()`.

- **`yahoo-provider.ts`**: `YahooProvider` class implementing the interface.
  Delegates to existing functions in `lib/markets.ts` and `lib/yahoo.ts` — no
  Yahoo logic was rewritten.

- **`index.ts`**: Centralized provider access via `getProvider()` / `setProvider()`.
  Defaults to `YahooProvider`. Re-exports all standardized types.

**Refactored consumers** (13 files updated):

- **API routes** (9): `markets/quote`, `markets/search`, `markets/ohlc`,
  `markets/fundamentals`, `markets/financials`, `markets/calendar`,
  `markets/crypto`, `markets/scenario`, `analytics`, `backtesting` — all now
  import from `@/lib/data-providers` instead of `@/lib/yahoo` or `@/lib/markets`.

- **Lib modules** (4): `scoring.ts`, `snapshots.ts`, `regime.ts`,
  `relative-strength.ts`, `news.ts` — all Yahoo-direct calls replaced with
  provider method calls. Inline `fetchNiftyOHLCV()` functions in `regime.ts`
  and `backtesting/route.ts` eliminated (now use `provider.getHistoryOHLCV("NIFTY")`).

**Preserved**: `lib/markets.ts` and `lib/yahoo.ts` remain as the Yahoo-specific
implementation layer. `lib/backtesting.ts` and `lib/indicators.ts` are unchanged
(they operate on in-memory `OHLCVBar[]` arrays, not provider calls).

### 2026-07-11 — Phase 8C: Backtesting and Model Validation

**New module: `lib/backtesting.ts`** (~480 lines): Historical backtesting engine with
strict look-ahead prevention. Core components:

- **Signal generation**: At each historical point (step size 5, min lookback 200 bars),
  computes all technical indicators using ONLY data available up to that date. No future
  candles, no future regime information. Produces 6 signal family scores (trend, momentum,
  trend strength, volume, S/R, volatility) using the same weights as the live scoring engine.

- **Forward returns**: Measures actual returns at 4 horizons (5, 20, 60, 120 trading days)
  from each signal point.

- **Score bucket validation**: Groups signals into 7 buckets (<35, 35–45, 45–55, 55–65,
  65–75, 75–85, 85+) and computes per-bucket average return, median return, win rate, and
  excess return vs benchmark for each forward horizon.

- **Regime-segmented analysis**: Breaks bucket stats down by market regime at signal time
  (STRONG_BULL, BULL, SIDEWAYS, BEAR, STRONG_BEAR, HIGH_VOLATILITY).

- **Signal family validation**: Tests 8 signal conditions (Trend ≥65, Trend ≤35,
  Momentum ≥65, Momentum ≤35, Trend Strength ≥60, Volume ≥65, S/R ≥70, Low Volatility ≥70)
  and reports forward returns and win rates for each.

- **Threshold calibration**: Walk-forward validation with 70/30 train/test split. Searches
  optimal buy threshold (55–80, step 5) and sell threshold (25–45, step 5) on training data,
  validates with Sharpe-like metric on out-of-sample data. Does NOT automatically modify
  live scoring weights.

- **Limitations**: Explicitly reports 7 limitations: technical-only backtest (no historical
  fundamentals/sentiment), survivorship bias, static universe, no transaction costs, no
  portfolio effects, Yahoo 1-year history constraint, regime classification dependency.

**New API: `app/api/backtesting/route.ts`**: GET with `?tickers=` parameter (comma-separated,
max 10). Bounded concurrency (2 workers). Fetches NIFTY OHLCV for regime context. Returns
full backtest results per ticker plus meta (success/fail counts, NIFTY availability).

**New page: `app/backtesting/page.tsx`**: Dashboard with:
- Ticker input field (default: RELIANCE,TCS,INFY)
- Score bucket performance table (avg return, win rate per horizon)
- Expandable regime breakdown
- Signal family validation table
- Threshold calibration card (current vs suggested thresholds, walk-forward Sharpe)
- Limitations list

**Navigation**: Added "Backtest" link to `Navbar.tsx` between "Review" and "Analytics".

**Tests** (`tests/phase8c.test.ts`): 73 focused tests, all passing:
- Score bucket classification (15 boundary cases, 0–100 range)
- Look-ahead prevention (future data modification does not change past signals)
- Forward returns correctness (manual calculation verification)
- Minimum lookback enforcement (no signals from insufficient data)
- Technical score from indicators (all 6 families in 0–100 range)
- Bucket statistics (count, avg return, win rate, excess return)
- Empty bucket handling (null returns)
- Regime-segmented stats (multi-regime grouping)
- Signal family validation (threshold matching, return computation)
- Threshold calibration (range validation, insufficient-data fallback)
- Full backtest runner (end-to-end integration)
- Benchmark returns computation
- Step size coverage (5-bar intervals)
- Deterministic results (identical output on identical input)
- Score monotonicity (higher buckets → higher returns)
- Regime classification in backtest signals

**Total test count**: 265 (46 Phase 7 + 105 Phase 8A + 41 Phase 8B + 73 Phase 8C), all passing.
TypeScript clean. Production build clean (11 static pages).

### 2026-07-10 — Phase 8B: Opportunities Scanner + Portfolio Exit Review

**New module: `lib/opportunities.ts`** (~280 lines): Deterministic Opportunity Score
engine. Computes a 0–100 score from 8 weighted factors: medium-term score (25%),
technical quality (15%), relative strength (15%), fundamental (15%), valuation (10%),
risk (10%), sentiment (5%), horizon agreement (5%). Small bounded adjustments (max ±8)
for regime compatibility, breakout/volume confirmation, nearby resistance, and poor
data quality.

Classifications: STRONG_BUY_CANDIDATE (≥72, evidence agreement + good data + non-weak RS),
BUY_CANDIDATE (≥62), WATCH_FOR_ENTRY (≥50), NEUTRAL, AVOID (<35 with multiple negatives).
Safety guards: oversold RSI alone cannot create Buy; one positive headline cannot create
Buy; expensive valuation alone cannot create AVOID.

15 setup tags detected from Phase 8A indicators: TREND_CONTINUATION, BREAKOUT_CONFIRMED,
BREAKOUT_UNCONFIRMED, PULLBACK_IN_UPTREND, MOMENTUM_IMPROVING, RS_LEADER, RS_IMPROVING,
VOLATILITY_COMPRESSION, NEAR_SUPPORT, NEAR_RESISTANCE, TECHNICAL_BREAKDOWN,
FUNDAMENTAL_QUALITY, ATTRACTIVE_VALUATION, HIGH_RISK, MIXED_SIGNAL.

Entry Readiness: READY (no blockers, 3+ positive signals), WAIT_FOR_CONFIRMATION,
WAIT_FOR_PULLBACK, NOT_READY. Includes deterministic entry guidance using S/R levels
and ATR when available; descriptive guidance when data is insufficient.

**New module: `lib/exit-review.ts`** (~250 lines): Deterministic exit review engine
for current holdings. Uses 9 independent evidence groups: score trend, technical
breakdown, relative strength, fundamental deterioration, valuation risk, sentiment
pressure, risk score, medium+long outlook, and market regime.

Classifications: HOLD (0 negatives), WATCH_CLOSELY (1 negative — one weak signal alone
never triggers EXIT or REDUCE), REDUCE_REVIEW (3+ negatives or 2+ with sharp deterioration),
EXIT_REVIEW (5+ negatives or 4+ with sharp deterioration, or thesis invalidation + 2+).

Key design: P&L and purchase price are NOT used as decision rules. A losing position is
not automatically an exit; a profitable position is not automatically a hold. One weak
indicator alone never triggers EXIT_REVIEW. Strong exit requires agreement across
multiple independent evidence groups.

Recommendation trend classification from `rec_history`: IMPROVING, STABLE, DETERIORATING,
SHARPLY_DETERIORATING, INSUFFICIENT_HISTORY — derived deterministically from score
trajectories across recent snapshots.

Thesis invalidation: checks `thesis.invalidation_price` vs current price.

Explainability: every result answers "What changed?", "Why is it flagged?", and
"What would improve the view?" — all generated from actual scoring evidence, not LLM.

**New module: `lib/universe.ts`** (~70 lines): Configurable stock universe.
Sources: watchlist, holdings, curated NSE liquid 50. Deduplicates tickers,
excludes crypto symbols, index symbols, and invalid instruments.

**New API: `GET /api/opportunities`**: Scans selected universe with bounded concurrency (4).
Supports `?universe=`, `?classification=`, `?minScore=`, `?limit=`. Returns ranked
opportunities + meta (scanned/successful counts, failed tickers, market regime, timestamp).
One failed ticker does not fail the scan.

**New API: `GET /api/exit-review`**: Reviews all portfolio holdings with bounded
concurrency. Returns reviews sorted by severity (EXIT first, HOLD last) + meta.

**New page: `/opportunities`**: Scanner UI with universe selector, classification filter,
sort options. Shows market regime, ranked opportunity cards with score, classification badge,
S/M/L scores, entry readiness, RS classification, data quality. Expandable detail: score
bars, setup tags, "Why Interesting" / "Risks" / "Entry" sections.

**New page: `/portfolio-review`**: Exit review UI. Holdings grouped by severity
(Exit Review → Reduce → Watch → Hold). Each card shows ticker, classification badge,
trend direction, M/L scores, RS, thesis invalidation state. Expandable detail:
"What Changed" / "Why Flagged" / "What Would Improve" sections with evidence tags.

**Navigation**: Added "Scan" and "Review" links to the Navbar between Portfolio and Analytics.

**Stale references cleaned**: Removed mentions of old 60/40 engine and Moneycontrol RSS
from Current Status section.

**Tests** (`tests/phase8b.test.ts`): 41 focused tests, all passing:
- Opportunity scoring: strong ranks above mixed, oversold laggard not Strong Buy,
  strong company with weak setup → Watch, breakout without volume lowers readiness,
  poor data quality prevents Strong Buy, expensive valuation alone ≠ Avoid,
  one positive headline ≠ Buy, scores 0–100, setup tags detected.
- Entry readiness: ready vs not ready assessment.
- Trend classification: improving, stable, deteriorating, sharply deteriorating,
  insufficient history.
- Exit review logic: healthy → Hold, one weak signal → Watch not Exit, multiple
  deterioration → Reduce, sustained multi-factor → Exit, loss ≠ auto Exit,
  profit ≠ auto Hold.
- Universe: duplicate tickers removed, failed ticker doesn't fail scan.
- Explainability: reasons, risks, and guidance present.

**Existing tests**: Phase 7 (46 tests) and Phase 8A (105 tests) all still passing.
**TypeScript**: `npx tsc --noEmit` clean. **Production build**: `npm run build` clean
(10 static pages, all routes compiled).

---

### 2026-07-10 — Phase 8A: Advanced Technical Intelligence, Market Regime, and Relative Strength

**New module: `lib/indicators.ts`** (~540 lines): Reusable technical indicator
library with ~40 indicators across 6 categories. All functions return `null` for
insufficient history (never NaN/Infinity). Key indicators: SMA (20/30/50/100/200),
EMA (20/50/200), MA slope, Golden/Death Cross, RSI-14, MACD (12,26,9) with
crossover/histogram, ROC, multi-period momentum, ADX/+DI/-DI, ATR-14 + ATR%,
Bollinger Bands (20,2), realized volatility with expansion/contraction detection,
volume ratio/trend, breakout volume confirmation, OBV + OBV trend, swing
highs/lows, and support/resistance levels with breakout/breakdown detection.
`computeAllIndicators(bars)` computes everything in one call.

**New module: `lib/regime.ts`** (~160 lines): Market regime detection using NIFTY 50
historical OHLCV data. `classifyRegime(bars)` uses 7 signals (price vs SMA50/200,
slope of both MAs, ADX direction, 3M momentum, drawdown from recent high) to
classify the regime as STRONG_BULL/BULL/SIDEWAYS/BEAR/STRONG_BEAR/HIGH_VOLATILITY.
`detectMarketRegime()` fetches NIFTY data with 15-minute cache TTL.

**New module: `lib/relative-strength.ts`** (~130 lines): Compares stock returns vs
NIFTY over 1M/3M/6M/12M periods. Produces a 0–100 score (weighted average mapped
from relative returns) and classification: MARKET_LEADER, IMPROVING, NEUTRAL,
WEAKENING, or LAGGARD. Insufficient data defaults to NEUTRAL (score 50) — never
bearish.

**Signal-family scoring** (`lib/scoring.ts`, rewritten ~750 lines): Replaced flat
technical scoring with 6 signal families to avoid double-counting correlated
indicators:
- Trend Structure (30%): SMA/EMA positions, slopes, golden/death cross
- Momentum (20%): RSI with context-aware interpretation, MACD, ROC
- Trend Strength (15%): ADX level and direction
- Volume Confirmation (15%): Volume ratio, OBV trend, breakout confirmation
- Support/Resistance (10%): Proximity to levels, breakout/breakdown detection
- Volatility Condition (10%): ATR%, Bollinger width, vol expansion/contraction

Context-aware interpretation: RSI 65 in strong ADX uptrend = healthy; RSI 30 in
downtrend ≠ automatic buy; MACD crossover below SMA-200 = weaker signal; breakout
without volume confirmation gets a warning.

**Regime integration**: `applyRegimeContext()` adjusts confidence by ±3–8 points
based on alignment between the stock's signal and the market regime. Subtle
modifier — regime never dominates the recommendation.

**Relative strength integration**: `integrateRelativeStrength()` applies small
weight adjustment per horizon (short=3%, medium=6%, long=2%). Missing RS data
defaults to neutral (no penalty).

**Extended recommendation output**: `ScoringResult` and `Recommendation` now
include optional `technical_details` (per-family scores), `market_context` (regime,
confidence, evidence), and `relative_strength` (score, classification, per-period
relative returns).

**OHLCV data fetch** (`lib/markets.ts`): Added `fetchHistoryOHLCV(symbol)` returning
full OHLCV bars (open/high/low/close/volume) needed for ATR, ADX, volume indicators,
and support/resistance. Cached with 5-minute TTL. Existing `fetchHistory()` unchanged.

**Stock page: Technical Intelligence section** (`app/stock/[symbol]/page.tsx`):
- **Simple View**: Trend/Momentum/Volume/Volatility labels, Relative Strength
  classification, Market Regime, nearest support/resistance.
- **Advanced View**: Signal family scores with weight labels and progress bars,
  full indicator values grid, support/resistance levels, relative strength per-period
  returns, market regime evidence.
- Tooltip component with hover explanations for technical terms.

**Tests** (`tests/phase8a.test.ts`): 105 focused tests covering:
- Indicators: SMA, EMA, RSI, MACD, ADX, ATR, Bollinger Bands, ROC, OBV,
  support/resistance, golden/death cross, insufficient-history handling, no NaN/Infinity.
- Signal families: strong uptrend, strong downtrend, breakout with/without volume,
  volatility compression.
- Regime: strong bull, bear, sideways, high volatility, insufficient data.
- Relative strength: consistent leader, laggard, improving, insufficient history.
- Integration: regime doesn't dominate, strong stock scores well in weak market,
  oversold ≠ buy in downtrend, missing RS neutral, scores 0–100, weights sum correctly.

**TypeScript**: `npx tsc --noEmit` clean. **Production build**: `npm run build` clean.
**Existing tests**: all 46 Phase 7/7.1 tests still pass.

---

### 2026-07-10 — Phase 7.1: Accuracy and consistency pass

**Recommendation history persistence fix** (`app/api/recommend/route.ts`): Both
`recordSignal()` and `recordRecHistory()` were called fire-and-forget. In Vercel
serverless, the runtime terminates once the response is sent, silently dropping
these writes. Both are now awaited via `Promise.allSettled()` before the response
returns. Latency impact is negligible (two fast DB writes, <50 ms).

**Sentiment: event deduplication** (`lib/scoring.ts → scoreSentimentFactor()`):
Added `_deduplicateHeadlines()` using Jaccard token similarity (threshold 0.60).
Multiple news outlets covering the same event (e.g. earnings day) previously
all counted as independent signals; now only one representative article per
event cluster is used. Also tightened confidence weighting: articles with Gemini
confidence < 40 receive 0.4× weight; 40–69 receive 0.7×; ≥70 receive 1.0×.

**Sentiment: insufficient-coverage fallback** (`lib/scoring.ts`): When fewer than
3 distinct articles exist for a ticker, or the average Gemini confidence across
those articles is < 35, sentiment now returns `available: false` with a neutral
score of 50. This prevents 1-2 ambiguous headlines from acting as a reliable
directional signal and propagates a fair redistribution of weight to the other
four factors instead.

**Mobile responsiveness** (multiple files):
- `app/stock/[symbol]/page.tsx`: Factor grid changed from `grid-cols-2 md:grid-cols-5`
  to `grid-cols-2 sm:grid-cols-3 md:grid-cols-5` — 3 columns on tablet viewports.
  Alert rule rows gained `flex-wrap` so rule metadata wraps cleanly on narrow screens.
- `components/TransactionSection.tsx`: Price column hidden below `sm`, Fees hidden
  below `md`, Notes hidden below `lg` — the transaction table now fits a mobile
  screen without horizontal scrolling for the essential columns.
- `app/analytics/page.tsx`: Position table hides Qty/Avg Cost below `sm`, Dividends/
  Fees below `md` — core Invested and Realized P&L columns always visible.

**Stale architecture references removed**: The old "60/40 technical/sentiment
weighting" Key Decision row was replaced in the Phase 7 update. The
recommendation engine Data Flow section was fully rewritten in Phase 7.
No further stale references remain.

**Tests** (`tests/phase7.test.ts`): 19 new tests added (total 46, all passing):
- Extended FIFO scenarios: multiple BUYs, partial SELL with fees, full exit,
  re-entry after exit, multi-lot ordering, dividends not affecting cost basis.
- Sentiment deduplication: distinct articles pass through; near-identical
  headlines (Jaccard ≥ 0.60) collapse to one; mixed batch reduces to unique events.
- Missing-data neutral invariant: all-neutral factors always produce combined
  score 50; partial missing with neutral available also stays at 50; ETF-like
  (no fundamental/valuation) with bullish technical produces score > 50.

**TypeScript**: `npx tsc --noEmit` clean. **Production build**: `npm run build`
clean from empty `.next` (compiled successfully, 8/8 static pages generated).

---

### 2026-07-08 — Phase 7: 5-factor engine, horizons, transactions, analytics, thesis, alerts

**5-factor scoring engine** (`lib/scoring.ts`, new — ~380 lines): Replaces the
60/40 technical/sentiment model. `computeScoring(ticker)` fetches price history,
headlines, fundamentals, and financials in parallel then scores five factors:

- **Technical** — EMA-20/50/200 crossovers, RSI-14 zone, 6-month momentum,
  52W range position, volatility decay penalty.
- **Fundamental** — ROE, gross/EBITDA/net margins, revenue growth, earnings
  growth, debt-to-equity, free-cash-flow yield.
- **Valuation** — Sector-aware P/E (11 sector buckets with separate thresholds),
  P/B, earnings yield, PEG ratio.
- **Sentiment** — Recency-weighted + confidence-weighted Gemini scores.
- **Risk** — Beta, trailing volatility, max drawdown, leverage (inverted).

Missing data: any unavailable factor scores 50 (neutral) with `available: false`;
its weight redistributes proportionally to present factors so combined_score is
always valid. Data quality = `available_factors / 5 × 100`; shown as a warning
badge when < 80%.

Three horizon weight sets (Short/Medium/Long) produce three independent
Buy/Hold/Sell signals from the same factor scores. Confidence = 50% distance
from neutral + 30% factor agreement + 20% data quality.

**`lib/recommend.ts`** (rewritten): Thin wrapper calling `computeScoring()` and
returning the medium-horizon result. Existing code that calls `getRecommendation()`
is fully backward-compatible — the returned `Recommendation` interface was extended
with optional `factors?`, `horizons?`, and `data_quality?`.

**`lib/types.ts`** (extended): Added `FactorScore`, `FactorBreakdown`, `Horizon`,
`HorizonResult`, `Transaction`, `TransactionType`, `Thesis`, `AlertRule`,
`AlertRuleType`. Extended `Recommendation` with the new optional fields.

**`lib/schema.ts`** (extended): Four new auto-created tables — `transactions`,
`rec_history`, `thesis`, `alert_rules`.

**Transaction ledger** (`lib/transactions.ts`, new): FIFO lot accounting across
BUY/SELL/DIVIDEND transactions. `computePosition(ticker)` returns quantity,
invested, avg cost, realized P&L, dividend income, and total fees. `xirr()`
implements Newton-Raphson XIRR (≤50 iterations, returns null on non-convergence).
`migrateHoldingsToTransactions()` seeds one BUY per holding for legacy data.
`syncHolding()` keeps the `holdings` table in sync after each transaction write.

**Recommendation history** (`lib/rec-history.ts`, new): `recordRecHistory(rec)`
stores a snapshot when the call changes, combined_score shifts ≥5, or 4 hours
have elapsed since the last record. `explainChange()` returns deterministic
human-readable diff strings (e.g. "Technical improved from 42 → 68",
"Call changed from Hold to Buy").

**Alert rules** (`lib/alert-rules.ts`, new): `evaluateAlertRules(ctx)` checks
9 rule types — `price_above`, `price_below`, `price_pct_above`, `price_pct_below`,
`rsi_above`, `rsi_below`, `daily_pct_above`, `daily_pct_below`, `score_above` —
each with a per-rule cooldown. Fires an `alerts` row + Telegram push when a rule
triggers.

**New API routes**:
- `GET/POST/DELETE /api/transactions` — ledger CRUD; POST `{action:"migrate"}`
  seeds from holdings table.
- `GET/POST/DELETE /api/thesis` — per-ticker investment thesis (upsert on conflict).
- `GET/POST/PATCH/DELETE /api/alert-rules` — alert rule CRUD.
- `GET /api/rec-history` — history rows with `explainChange()` diff strings.
- `GET /api/analytics` — computes XIRR from all cashflows (current value as
  terminal inflow), max drawdown from portfolio_snapshots, annualized volatility,
  Sharpe ratio (risk-free 6.5%/252), beta via covariance with NIFTY daily returns,
  sector allocation from `fetchFundamentals()`.

**`app/api/recommend/route.ts`** (modified): fires `recordRecHistory(rec)`
fire-and-forget after each successful recommendation.

**`app/analytics/page.tsx`** (new): Portfolio Analytics page with 12 metric
cards (XIRR, invested, realized P&L, dividend income, max drawdown, volatility,
Sharpe, beta, positions, avg return, total fees), portfolio concentration section,
sector allocation horizontal bars, and a per-position table.

**`app/stock/[symbol]/page.tsx`** (rewritten): Added Short/Medium/Long Term
horizon tabs, 5-factor score grid with weight labels, Strengths and Concerns
panels derived from factor strengths/weaknesses, MY THESIS section with full
CRUD form, Recommendation History section, and Price Alerts section with rule
create/enable/delete UI.

**`components/HoldingCard.tsx`** (updated): `RecommendationDetails` shows the
5-factor score grid when `rec.factors` is present; falls back to the 3-bar
(Technical/Sentiment/Combined) layout for backward compatibility.

**`components/TransactionSection.tsx`** (new): Full transaction log UI on the
holdings page — table with BUY/SELL/DIVIDEND type badges, add form (ticker,
type, qty, price, fees, date, notes), migrate-holdings button (shown when ledger
is empty), and per-row delete.

**`components/Navbar.tsx`** (updated): Added "Analytics" nav link pointing to
`/analytics`.

**`tests/phase7.test.ts`** (new): 27 focused unit tests covering XIRR (simple,
zero-return, multi-cashflow, too-few-cashflows), weight redistribution (all
available, partial missing, weights-sum-to-1, data quality %), confidence
formula (strong agreement, neutral, disagreement, low data quality), FIFO
accounting (partial sell, FIFO ordering, full exit, dividend, re-entry after
exit), and alert crossing logic (price above/below, cooldown enforcement, RSI,
daily-pct). All 27 tests pass; `npx tsc --noEmit` is clean.

---

### 2026-07-05 — Phase 6: P&L history, NIFTY benchmark, alerts, market overview, calendar

**Schema** (`lib/schema.ts`, new): `ensureTables()` lazily creates
`portfolio_snapshots`, `signal_state`, and `alerts` at runtime — the app
migrates itself, no manual Turso steps.

**Historical P&L tracking** (`lib/snapshots.ts`, `app/api/snapshots/route.ts`,
`components/PnlHistoryChart.tsx`): `captureDailySnapshot()` records the
portfolio's invested/current/P&L plus the NIFTY close once per IST day. It is
fired lazily from `GET /api/holdings` (opening the app records the day) and
`GET /api/snapshots`; `vercel.json` adds a weekday 15:45 IST cron for deployed
instances so days aren't missed. The Portfolio page charts the history
(lightweight-charts area series) with a **Value / vs NIFTY** toggle — the
benchmark view normalizes both portfolio and NIFTY to 100 at the first
snapshot. A summary line shows "Since <date>: You +X% · NIFTY +Y%".

**Signal-change alerts** (`lib/alerts.ts`, `lib/telegram.ts`,
`app/api/alerts/route.ts`, `components/AlertsBell.tsx`): every recommendation
now records its Buy/Hold/Sell call in `signal_state`; when a ticker's call
flips, an alert row is written and (optionally) a Telegram push is sent.
First-ever observation of a ticker seeds state silently. The Navbar bell shows
an unread badge (60 s poll), a dropdown feed with time-ago, and mark-all-read.
Telegram is optional via `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` — silent
no-op when unset. Verified live: forced a Buy→Sell flip on TCS, alert appeared
in the bell and cleared on mark-read.

**Market overview landing** (`app/page.tsx`, rewritten as client component):
live NIFTY 50 / SENSEX / BANK NIFTY cards (2-min auto-refresh), top-3
watchlist gainers and losers linking to stock pages, latest five headlines,
the four nav cards, and the API docs collapsed into a `<details>`.

**Earnings & dividend calendar** (`lib/yahoo.ts → fetchCalendar()`,
`app/api/markets/calendar/route.ts`, `components/EventsCalendar.tsx`): Yahoo
`calendarEvents` gives the next earnings date and ex-dividend/pay dates
(12-h cache). The Portfolio page lists upcoming events for holdings ∪
watchlist stocks sorted by date with days-away badges (red ≤3d, amber ≤7d).
Verified: TCS earnings Jul 9 "in 4d", RELIANCE Jul 17, HDFCBANK Jul 18.

**52-week proximity flags** (`lib/types.ts → week52Proximity()`): "near 52W
high/low" chips (within 5%) on holding cards, watchlist stock cards, and the
stock page header.

**Extras**: CSV export button on the Portfolio page (client-side blob,
`portfolio-YYYY-MM-DD.csv`); "+ Portfolio" button with inline qty/price form
on stock pages (verified end-to-end).

### 2026-07-05 — Phase 5: Universal stock terminal, multi-source news, Buy Ideas

**Yahoo data layer** (`lib/yahoo.ts`, new): Central module for all extended
Yahoo Finance access. Manages the cookie+crumb session required by the
`quoteSummary` API (cookie from `fc.yahoo.com`, crumb from
`v1/test/getcrumb`, ~25-min TTL, auto-refresh + one retry on 401/403).
Exports:
- `searchSymbols(q)` — `v1/finance/search` with `region=IN`; equities +
  indices only, ranked NSE > BSE > foreign, duplicate company listings
  collapsed. 10-min cache.
- `fetchFundamentals(sym)` — `quoteSummary` modules price/summaryDetail/
  defaultKeyStatistics/financialData/assetProfile flattened into one typed
  object (market cap, P/E, EPS, P/B, dividend yield, beta, ROE, margins,
  debt/equity, sector, business summary…). 30-min cache.
- `fetchFinancials(sym)` — annual income/balance/cashflow via the
  `fundamentals-timeseries` API (the legacy quoteSummary statement modules
  return zeros now). 4 newest fiscal years. 60-min cache.
- `fetchOHLC(sym, range)` — OHLCV candles from `v8/finance/chart` with a
  range→interval map (1d→5m … max→1mo). 5-min cache.

**API routes** (all following existing conventions): `/api/markets/search`,
`/api/markets/fundamentals`, `/api/markets/financials`, `/api/markets/ohlc`.

**Stock detail page** (`app/stock/[symbol]/page.tsx`, new): Groww/Kite-style
page for any listed stock — header with live quote and sector chips, Analyse
button (runs the recommendation engine on demand), Add-to-Watchlist button,
candlestick+volume chart, key statistics grid (12 metrics), annual financials
in Income/Balance Sheet/Cash Flow tabs, company profile, and per-ticker news
with Gemini sentiment badges. Sections render only when data exists (ETFs and
indices gracefully show fewer sections).

**PriceChart** (`components/PriceChart.tsx`, new): TradingView
lightweight-charts v5 candlestick + volume histogram. Range buttons
1D/5D/1M/6M/1Y/5Y/MAX. Dark-mode aware via MutationObserver on the `<html>`
class; resizes via ResizeObserver.

**Universal search** (`components/SearchBox.tsx`, new): Debounced (300 ms)
search in the Navbar (inline on desktop, below-nav row on mobile). Keyboard
navigation (arrows/Enter/Escape). Selecting a result routes to
`/stock/[symbol]`. Tickers on holding cards and watchlist stock cards now
link to the stock page. Landing page gained an Explore card.

**Multi-source news** (`lib/news.ts`): Replaced dead Moneycontrol RSS with
LiveMint, CNBC-TV18, and Hindu BusinessLine (Economic Times retained).
Per-source cap (15), title dedupe, HTML-entity decoding. News page gained
per-source filter chips. Ticker news now searches Google News by company
display name for better relevance.

**Buy Ideas** (`components/BuyIdeas.tsx`, new; `app/api/recommend/route.ts`):
Proactive recommendations — "Scan Watchlist" on the Portfolio page runs the
existing recommendation engine over every watchlist stock (indices excluded)
sequentially with progress, then shows a ranked list (Buy first, by combined
score) linking to each stock page. The API also supports
`?universe=watchlist` for a batch scan.

**Fixes**: `.claude/launch.json` pointed at the wrong working directory
(server could not start); RSS titles showed literal `&amp;`.

### 2026-06-28 — Phase 4: Auto-refresh, sorting, charts, dark mode

**Dark mode** (`components/Navbar.tsx`, `app/layout.tsx`, all pages/components):
Added class-based dark mode toggle in the Navbar (sun/moon icon button).
Persists user preference in localStorage, respects system preference on first
visit. Added `suppressHydrationWarning` on `<html>` to avoid hydration mismatch.
Updated every component and page with `dark:` Tailwind variants — backgrounds
use `navy-900`/`navy-800`, text uses `slate-100`/`slate-300`, borders use
`navy-700`/`navy-600`, inputs get `navy-800` backgrounds. Gold accent used for
links and code blocks in dark mode.

**Auto-refresh** (`app/holdings/page.tsx`, `app/watchlist/page.tsx`, `app/news/page.tsx`):
Holdings and watchlist pages auto-refresh quotes every 2 minutes via
`setInterval` in a `useEffect` with proper cleanup. News page auto-refreshes
general market headlines every 5 minutes. Intervals are cleared on unmount and
reset when the item list changes.

**Sorting** (`app/holdings/page.tsx`): Sort bar with 5 options — Ticker, Value,
P&L, P&L %, and Signal (recommendation). Click toggles ascending/descending.
Default sort is P&L descending. Uses stable `localeCompare` for ticker names,
numeric comparison for values, and a priority map for Buy/Hold/Sell ordering.

**Filtering** (`app/watchlist/page.tsx`): Filter tabs — All, Stocks, Crypto —
with item counts. Persists within session. Shows "No items match this filter"
when a filter yields empty results.

**News sorting** (`app/news/page.tsx`): Sort controls for ticker sentiment
results — by date (default, original order) or by sentiment score (highest
first). Only appears after a sentiment analysis has completed.

**Sparkline charts** (`components/Sparkline.tsx`, `components/HoldingCard.tsx`,
`app/holdings/page.tsx`): SVG sparkline component renders a polyline from price
history data. Green stroke if trending up, red if down. Integrated into each
HoldingCard (visible on md+ screens). Holdings page fetches sparkline data via
`/api/markets/scenario` for each unique ticker in parallel.

**Allocation chart** (`components/AllocationChart.tsx`, `app/holdings/page.tsx`):
Donut chart SVG component showing portfolio allocation by current market value.
Uses the navy/gold color palette. Shows up to 8 slices with percentage labels,
"+ N more" for larger portfolios. Renders above the holdings list when quotes
are available.

### 2026-06-28 — Phase 3: Error handling, navigation, watchlist & news UI

**Navbar** (`components/Navbar.tsx`): Persistent top navigation bar with links
to Portfolio, Watchlist, and News. Active page highlighting via `usePathname()`.
Added to root layout so it appears on all pages.

**ErrorBanner** (`components/ErrorBanner.tsx`): Reusable error display with
optional retry button. Red-themed with clear messaging.

**Dashboard error handling** (`app/holdings/page.tsx`): Holdings fetch errors
show ErrorBanner with retry. Quote fetch failures tracked per-ticker and
displayed as a warning banner listing failed symbols with retry. Null-safe
rendering throughout.

**Watchlist UI** (`app/watchlist/page.tsx`): Full page for browsing and managing
the watchlist. Stocks and crypto displayed in separate sections as a responsive
card grid. Each card shows symbol, live price (via `/api/markets/quote` or
`/api/markets/crypto`), and daily change %. Add form for new symbols with
stock/crypto type selector. Remove button on each card. Loading skeletons and
error states.

**News UI** (`app/news/page.tsx`): Two-section page. Top section: per-ticker
sentiment search — enter a ticker, headlines are fetched from Google News RSS
and scored by Gemini. Results show aggregate sentiment badge (positive/negative/
neutral with score), plus each headline with its individual sentiment label and
confidence score. Time-ago formatting for dates. Bottom section: general market
news from Moneycontrol and Economic Times RSS feeds with source attribution.
Loading skeletons and error states.

**Landing page** (`app/page.tsx`): Redesigned with card-based navigation grid
(Portfolio, Watchlist, News) plus API endpoint documentation section.

**Files changed**: `app/layout.tsx` (added Navbar), `app/page.tsx` (redesigned),
`app/holdings/page.tsx` (added error handling). **Files added**:
`components/Navbar.tsx`, `components/ErrorBanner.tsx`,
`app/watchlist/page.tsx`, `app/news/page.tsx`.

---

### 2026-06-28 — Phase 2: Reliability & performance

**In-memory TTL cache** (`lib/cache.ts`): Created a generic `cached(key, ttl, fn)`
utility that wraps any async function with key-based caching. Cache entries
auto-expire after their TTL. Applied to all external API calls:
- `fetchQuote()` — 2 min TTL (keyed by symbol)
- `fetchHistory()` — 5 min TTL (keyed by symbol)
- `fetchCrypto()` — 2 min TTL (keyed by symbol)
- `fetchGeneralMarketNews()` — 5 min TTL (single key)
- `fetchTickerNews()` — 10 min TTL (keyed by ticker)
- `scoreSentiment()` — 15 min TTL (keyed by headline batch)

This eliminates redundant external API calls when multiple endpoints fetch the
same data (e.g. `/api/recommend` and `/api/markets/scenario` both call
`fetchHistory()` for the same ticker). The dashboard's sequential recommendation
fetching now benefits from cached history and news across tickers.

**Gemini structured output**: Added `responseMimeType: "application/json"` to the
Gemini 2.5 Flash request config. This forces the model to return raw JSON without
markdown code fences. The response parser now tries `JSON.parse(raw)` first
(clean path), falling back to fence-stripping and regex extraction only if the
structured output mode fails. This eliminates the most common parse failure mode.

**Gemini rate-limit mitigation**: The frontend already fetches recommendations
sequentially (one ticker at a time). With the 15-minute sentiment cache, repeated
dashboard loads within the TTL window skip Gemini entirely. The cache also means
that if `/api/news?ticker=X` was called before `/api/recommend?ticker=X`, the
sentiment scoring reuses the cached news and sentiment results.

**Files changed**: `lib/markets.ts` (added cache import + wrapped all fetch
functions), `lib/news.ts` (added cache import + wrapped both fetch functions),
`lib/sentiment.ts` (added cache import + wrapped scoreSentiment + added
responseMimeType). **Files added**: `lib/cache.ts`.

---

### 2026-06-28 — Phase 1: Unified portfolio dashboard + holdings edit

Replaced the plain holdings table with a unified portfolio dashboard that
combines holdings, live prices, P&L, and AI-powered recommendations in one view.

**Unified dashboard** (`app/holdings/page.tsx`): Complete rewrite from inline-
styled table to Tailwind-styled card-based layout. Each holding is a clickable
card showing: ticker/exchange, quantity & avg price, live LTP with today's
change %, P&L value & percentage, and a Buy/Hold/Sell badge with confidence %.
Clicking a card expands it to reveal:
- Three score progress bars (technical, sentiment, combined) color-coded by
  signal strength (green ≥65, amber 36–64, red ≤35)
- Bullish/bearish probability percentages from the EMA/RSI scenario engine
- News sentiment breakdown (positive/negative/neutral headline counts)
- Full reasoning text from the recommendation engine
- Delete holding button (with confirmation)

**Portfolio summary**: Four-card grid at top — Invested, Current Value, Total
P&L (color-coded), and Signals summary (Buy/Hold/Sell counts with live
analysis progress).

**Sequential recommendation fetching**: Recommendations fetch one ticker at a
time (not parallel) to avoid Gemini rate limits. A floating progress indicator
at bottom-right shows "Analysing X/Y tickers…" with a gold progress bar.
Cards update individually as each recommendation completes.

**UI improvements**: Collapsible add-holding form (hidden by default behind
"+ Add Holding" button), loading skeletons during initial data fetch, mobile-
responsive layout (qty/avg price hidden on small screens, shown in expanded
card instead).

**Tailwind CSS adoption**: Added `app/globals.css` with Tailwind directives.
Updated `app/layout.tsx` to import globals.css and use Tailwind body classes.
All pages now use the Galaxy navy/gold theme from `tailwind.config.ts` instead
of inline styles.

**Landing page** (`app/page.tsx`): Restyled with Tailwind. Added `/api/recommend`
and `/api/news` to the endpoint listing.

**Component architecture refactor**: Extracted the monolithic dashboard page
into reusable, typed React components following production best practices:
- `components/HoldingCard.tsx` — expandable card with price, P&L, recommendation
  badge, and detailed breakdown (score bars, probabilities, sentiment stats)
- `components/PortfolioSummary.tsx` — 4-card summary grid (invested, current,
  P&L, signal counts) with a reusable `SummaryCard` sub-component
- `components/AddHoldingForm.tsx` — self-contained form with own state management
- `components/ScoreBar.tsx` — reusable color-coded progress bar
- `components/AnalysisProgress.tsx` — floating progress indicator
- `lib/types.ts` — shared TypeScript interfaces (`Holding`, `Quote`,
  `Recommendation`, `RecommendationDetails`) used across components and pages
- `lib/format.ts` — formatting utilities (`formatINR`, `signPrefix`,
  `CALL_COLORS`) extracted from page-level constants

The dashboard page (`app/holdings/page.tsx`) is now ~120 lines — it handles
data fetching and state, then delegates rendering to the components above.

**Holdings edit**: Added `PATCH /api/holdings` endpoint that accepts `{id,
quantity?, avg_buy_price?}` for partial updates. Validates that values are > 0.
Updated `HoldingCard` with an inline edit form — clicking "Edit holding" in the
expanded card reveals quantity and avg price fields pre-filled with current
values. Save calls the PATCH endpoint and refreshes the holdings list + quotes.

**Files changed**: `app/holdings/page.tsx` (rewritten → component composition,
added `handleEdit`), `app/page.tsx` (restyled), `app/layout.tsx` (added
globals.css import), `app/globals.css` (new), `app/api/holdings/route.ts`
(added PATCH handler). **Files added**: `components/HoldingCard.tsx`,
`components/PortfolioSummary.tsx`, `components/AddHoldingForm.tsx`,
`components/ScoreBar.tsx`, `components/AnalysisProgress.tsx`, `lib/types.ts`,
`lib/format.ts`.

---

### 2026-06-21 — Initial build (full session)

Built the complete Stock Advisor from scratch in a single session:

**Cleanup**: Removed ~35 files of an unrelated Galaxy CMO content-production
dashboard that occupied this project folder. Deleted all CMO pages, API routes,
components, and lib modules (client management, content pipeline, shoot
scheduling, social media integrations, team workload). Renamed the project
from `galaxy-cmo-dashboard` to `stock-advisor`.

**Infrastructure**: Switched from the shared company Turso database to a
dedicated personal instance (`stock-advisor-fpatel`). Created `fin_watchlist`
and `holdings` tables on the new database.

**Market data**: Retained the existing market API routes — stock quotes (Yahoo
Finance), crypto quotes (CoinGecko), scenario analysis (EMA/RSI probability
model), and watchlist CRUD.

**Holdings**: Built full CRUD API (`/api/holdings`) and a client-side holdings
page at `/holdings` with add form, holdings table with live P&L per holding
via the quote endpoint, portfolio summary (invested/current/P&L), and delete.

**News aggregation**: Created `lib/news.ts` with `fetchGeneralMarketNews()`
(Moneycontrol + Economic Times RSS) and `fetchTickerNews()` (Google News RSS).
API at `/api/news` with optional `?ticker=X`. Added `rss-parser` dependency.

**Sentiment analysis**: Created `lib/sentiment.ts` with `scoreSentiment()` —
sends batches of up to 20 headlines to Gemini 2.5 Flash for positive/negative/
neutral classification with 0–100 confidence scores. Integrated into the news
endpoint for ticker-specific queries. Required increasing `maxOutputTokens`
from 4096 to 16384 to avoid truncated JSON responses on larger batches.

**Recommendation engine**: Created `lib/recommend.ts` with
`getRecommendation()` — runs technical analysis and sentiment scoring in
parallel, combines with 60/40 weighting into a Buy/Hold/Sell call with
confidence percentage and deterministic reasoning string. API at
`/api/recommend` supports single-ticker and portfolio-wide modes.
