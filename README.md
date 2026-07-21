# Stock Advisor

Stock Advisor is a Next.js app for Indian equity research, portfolio tracking, and advisory workflows. It combines live market data, portfolio analytics, recommendation engines, alerts, and AI-assisted research tools. It is advisory only and does not place trades or connect to brokers.

## What it does

The app is organized around five core workflows:

1. Monitor the market with live index quotes, movers, and headlines.
2. Track a portfolio with holdings, transactions, analytics, and exit review tools.
3. Discover new ideas with screeners, opportunity scans, backtesting, and sector analysis.
4. Research individual stocks with charting, fundamentals, earnings, news, and sentiment.
5. Use AI tools for chat, Copilot routing, report generation, notebooks, and knowledge management.

## Tech Stack

- Next.js 14 App Router
- React 18 + TypeScript
- Tailwind CSS
- Turso / libSQL for persistence
- lightweight-charts for price charts
- Vitest for tests

## Getting Started

### Prerequisites

- Node.js 18+ recommended
- npm
- A Turso database
- API keys for the services you want to enable

### Install

```bash
npm install
```

### Configure environment variables

Copy `.env.example` to `.env.local` and fill in the values.

Required:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `GEMINI_API_KEY`

Optional:

- `ALPHA_VANTAGE_API_KEY` for supplementary market and earnings data
- `GROQ_API_KEY` for LLM fallback
- `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` for push alerts

### Run locally

```bash
npm run dev
```

Then open the local Next.js URL shown in the terminal.

### Build and test

```bash
npm run build
npm run test
```

## Navigation Guide

The app’s main navigation is in the top bar and sidebar. Use the sidebar to jump between the major modules.

### Core

| Route | What it does | How to use it |
| --- | --- | --- |
| `/holdings` | Portfolio dashboard | Add holdings and transactions, then review portfolio value, P&L, and signals. |
| `/watchlist` | Watchlist overview | Add symbols to track and review live prices and moves. |
| `/recommendations` | Buy/Hold/Sell recommendations | Pick a universe and review ranked recommendations by score. |
| `/news` | Market news | Browse headlines or search sentiment around a ticker. |

### Intelligence

| Route | What it does | How to use it |
| --- | --- | --- |
| `/chat` | AI chat assistant | Ask natural-language questions about stocks, portfolio positions, or the app’s analysis engines. |
| `/explain` | Recommendation explainer | Open a recommendation and inspect why it was generated. |
| `/screener` | Stock screener | Filter the market by rule-based criteria and find candidates. |
| `/opportunities` | Opportunity scanner | Review ranked ideas and the setup tags attached to each one. |
| `/earnings` | Earnings intelligence | Inspect earnings quality, surprises, and trend signals for a ticker. |
| `/smart-alerts` | Smart alerts | Review generated alerts and prioritize what needs attention. |

### Portfolio Tools

| Route | What it does | How to use it |
| --- | --- | --- |
| `/rebalance` | Rebalancing assistant | Compare the current portfolio to a target allocation and plan adjustments. |
| `/forecast` | Forecasting | Explore scenario-based forward estimates and trend assumptions. |
| `/risk-simulator` | Stress testing | Pick a preset scenario and see the impact on holdings and recovery. |
| `/correlation` | Correlation analysis | Inspect pairwise relationships, clusters, and diversification quality. |
| `/portfolio-review` | Exit review | Check which holdings should be held, watched, reduced, or exited. |
| `/analytics` | Portfolio analytics | Review return metrics, risk statistics, and allocation views. |

### Research

| Route | What it does | How to use it |
| --- | --- | --- |
| `/economic` | Economic intelligence | Review macro data and market regime context. |
| `/sector-rotation` | Sector rotation | See sector leaders, laggards, and market phase summaries. |
| `/ma-scanner` | Moving average scanner | Find crossovers and proximity to key moving averages. |
| `/backtesting` | Backtesting | Test signals and compare historical performance buckets. |

### Investor Tools

| Route | What it does | How to use it |
| --- | --- | --- |
| `/watchlist-manager` | Watchlist manager | Organize symbols by folder, priority, and metadata. |
| `/journal` | Investment journal | Record entries, mood, confidence, and lessons learned. |
| `/dividends` | Dividend intelligence | Review dividend history, portfolio income, and screening tools. |
| `/insider` | Insider activity | Inspect insider and ownership-related signals for a ticker. |
| `/ipo` | IPO intelligence | Track IPOs, review analysis, and maintain IPO notes. |

### AI and productivity

| Route | What it does | How to use it |
| --- | --- | --- |
| `/copilot` | AI copilot | Ask focused questions that route to the right analysis helper. |
| `/multi-agent` | Multi-agent analysis | Run a coordinated analysis across multiple specialist agents. |
| `/research-notebook` | Research notebook | Create and organize research notes with tags and tickers. |
| `/knowledge-base` | Knowledge base | Upload and search documents for later retrieval. |
| `/reports` | Report generator | Generate structured reports from the available analysis engines. |
| `/strategy-builder` | Strategy builder | Define rules, save strategies, and run scans. |

## Stock Detail Page

Open `/stock/[symbol]` for a full ticker view. This page combines:

- Live quote data
- Price charts
- Fundamentals and financials
- News and sentiment
- Recommendation factors and thesis material
- Alerts and exit planning

How to use it:

1. Search for a symbol from the navbar search box or navigate from the watchlist/recommendations pages.
2. Review the chart and summary data first.
3. Move through the available tabs and panels for fundamentals, news, signals, and exit planning.
4. Use the page as the main research hub before making manual decisions.

## Main Feature Set

### Portfolio tracking

- Add holdings from the holdings screen.
- Record buys, sells, and dividends with the transaction form.
- Review P&L, exposure, and concentration from the portfolio summary.
- Use analytics and exit review to understand current risk.

### Market discovery

- Use the recommendations page to see buy, hold, and sell ratings.
- Use the opportunity scanner and screener to find new candidates.
- Use the MA scanner, sector rotation, and backtesting pages to validate ideas.

### Alerts and monitoring

- Review price and indicator alerts in Smart Alerts.
- Check the watchlist and home page for movers and headlines.
- Optional Telegram alerts can send push notifications when enabled.

### AI-assisted research

- Use AI Chat for open-ended questions.
- Use Copilot for intent-based routing to the right backend tool.
- Use Multi-Agent Analysis for deeper, multi-perspective output.
- Save work in the notebook, knowledge base, and journal.

## API Overview

The app is backed by route handlers under `app/api`. Common endpoints include:

- `/api/markets/quote`, `/api/markets/crypto`, `/api/markets/ohlc`, `/api/markets/search`
- `/api/holdings`, `/api/transactions`, `/api/thesis`
- `/api/recommend`, `/api/rec-history`
- `/api/news`
- `/api/analytics`
- `/api/opportunities`
- `/api/backtesting`
- `/api/exit-review`, `/api/exit-plan`
- `/api/ma-scanner`
- `/api/earnings`
- `/api/sector-rotation`
- `/api/risk-simulator`
- `/api/correlation`
- `/api/smart-alerts`
- `/api/copilot`
- `/api/research-notes`
- `/api/knowledge-base`
- `/api/reports`
- `/api/strategies`
- `/api/watchlist-manager`
- `/api/journal`
- `/api/dividends`
- `/api/insider`
- `/api/ipo`
- `/api/multi-agent`

## Scripts

- `npm run dev` - start development mode
- `npm run build` - build for production
- `npm run start` - run the production build
- `npm run lint` - run Next.js linting
- `npm run test` - run Vitest once
- `npm run test:watch` - run Vitest in watch mode

## Deployment

The app is configured for Vercel deployment.

Deployment checklist:

1. Set the environment variables in Vercel.
2. Confirm the Turso database is reachable.
3. Confirm the LLM key is set so chat and AI features work.
4. Deploy the Next.js app as usual.

## Notes

- This project is informational only and is not financial advice.
- The app is designed for manual decision support, not auto-trading.
- Some features depend on external APIs. If a key is missing, the related page may show partial data or fallback behavior.
