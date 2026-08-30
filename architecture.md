# Stock Advisor — Architecture

## Overview
Next.js 14 App Router application for AI-powered Indian stock market portfolio management. Deployed on Vercel. Uses Turso (libSQL) as the shared database across all services.

## Tech Stack
- **Frontend**: Next.js 14 (App Router), React 18, TailwindCSS 3.4, TypeScript 5.5
- **Backend**: Next.js API Routes (serverless)
- **Database**: Turso/libSQL (`@libsql/client`) — shared with the Galaxy bot server
- **Auth**: NextAuth.js v4 with Google OAuth + manual admin approval flow
- **LLM**: Google Gemini (primary), Groq (fallback)
- **Market data**: Yahoo Finance (primary), Alpha Vantage (supplemental)
- **Charts**: lightweight-charts v5

## Design System
Warm dark theme — rich dark blues, subtle card borders, premium feel:
- **Background**: `#0a0e1a` (navy-950) — deep warm navy
- **Cards**: `bg-navy-900` (#111827) solid, `border-navy-700` (rgba(255,255,255,0.08)), inset-highlight `shadow-card`
- **Font sizes**: Global CSS bumps text-xs to 13px, text-sm to 14px for readability
- **Card surfaces**: `bg-navy-800` (#1E2433), hover/border: `navy-700` (#2A3142)
- **Accent**: Indigo `#5457E5` / `#8183F0` (accent-500/400, replaces legacy gold)
- **Gains**: Emerald `#34D399`, Losses: Rose `#F43F5E`
- **Tailwind tokens**: `navy-*` (950–500), `accent-*` (700–300), legacy `gold-*` kept for compat
- **Inputs**: `rgba(255,255,255,0.05)` bg, `rgba(255,255,255,0.10)` borders
- **Shadows**: Soft — `card` and `cardhover` use low-opacity multi-layer shadows
- **Global overrides** in `app/globals.css` enforce solid backgrounds, warm palette
- **Principle**: Warm rich darks, clean surfaces with slightly visible borders — refined, not harsh

## Auth Flow
1. User visits any protected route → middleware (`middleware.ts`) checks JWT token
2. No token → redirect to `/login`
3. User signs in with Google → NextAuth `signIn` callback creates DB record (`auth_users` table)
4. Admin email (`ADMIN_EMAIL` env var) is auto-approved on first sign-in
5. Other users get `approved=0` → middleware redirects to `/pending-approval`
6. Admin approves via `/admin/approvals` → calls `POST /api/admin/approve`
7. User must sign out and back in after approval (JWT refreshes on next sign-in)

### Key Auth Files
| File | Purpose |
|------|---------|
| `lib/auth.ts` | NextAuth options, Google provider config, `signIn`/`jwt`/`session` callbacks |
| `app/api/auth/[...nextauth]/route.ts` | NextAuth API handler |
| `middleware.ts` | Route protection — checks `token.approved` |
| `types/next-auth.d.ts` | Extends Session/JWT types with `approved`, `admin` |
| `components/Providers.tsx` | Client-side `SessionProvider` wrapper |
| `app/login/page.tsx` | Google sign-in page |
| `app/pending-approval/page.tsx` | Shown to unapproved users |
| `app/admin/approvals/page.tsx` | Admin user management |
| `app/api/admin/users/route.ts` | GET all users (admin only) |
| `app/api/admin/approve/route.ts` | POST approve/revoke (admin only) |

### Database Table
```sql
CREATE TABLE auth_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  image TEXT,
  approved INTEGER NOT NULL DEFAULT 0,
  admin INTEGER NOT NULL DEFAULT 0,
  requested_at TEXT DEFAULT CURRENT_TIMESTAMP,
  approved_at TEXT
);
```

## User Data Isolation
All user-specific tables include a `user_id TEXT` column (set to the user's email from the session). API routes extract the userId via `requireApproved()` from `lib/api-auth.ts` which returns `{ error, userId }`. Every query on user-specific tables (holdings, fin_watchlist, alert_rules, thesis, transactions, portfolio_snapshots, journal_entries, etc.) filters by `user_id = ?` to ensure strict per-user data isolation.

Migration: `lib/schema.ts` runs `ALTER TABLE ... ADD COLUMN user_id TEXT NOT NULL DEFAULT ''` on all user-specific tables to support existing databases. New rows always set `user_id` explicitly from the auth session.

## Help Widget
`components/HelpWidget.tsx` — floating `?` button at bottom-right on every page.
- Uses `usePathname()` to look up contextual help from `lib/help-content.ts`
- Help content covers all ~46 pages with overview + sections + tips
- Click `?` → slides up a panel with collapsible sections
- Press Escape or click outside to close
- Auto-resets on route change

## Smart Profit Advisor (Exit Intelligence)
`lib/exit-plan.ts` signal #11 + `lib/exit-intelligence/index.ts` `buildProfitAdvisor()`:
- Analyzes each holding's profit potential using 6 technical indicators (SMA20/50, RSI, MACD, Volume, OBV)
- **HOLD_FOR_TARGET**: 4+ bullish indicators + resistance above → "Don't sell yet, target ₹X"
- **SELL_NOW**: Bearish signals dominate → "Book profits, momentum fading"
- **TRAIL_STOP**: Mixed signals → "Set stop at ₹X, aim for ₹Y"
- Shows target price, stop price, and detailed reasoning on the Exit Intelligence page
- Prevents premature selling (e.g., selling at +15% when stock can reach +25%)

## Inline Tutorial Explainers
Stock detail page (`app/stock/[symbol]/`) has `?` buttons on every major section that open collapsible educational panels explaining concepts for non-technical users:
- **AI Analysis** (`page.tsx`): Factor scores, horizons, Buy/Sell/Hold interpretation, data quality
- **Statistical Forecast** (`StatisticalForecast.tsx`): Sigma ranges (1σ/2σ), signal accuracy, anomaly detection Z-scores
- **Technical Analysis** (`ChartPatterns.tsx`): Chart patterns, Ichimoku Cloud, Elliott Waves, Volume Profile — each tab has its own explainer
- **AI Price Forecast** (`AIForecast.tsx`): Confidence cones, price targets, trend/volatility
- **Moving Averages** (`page.tsx`): DMA significance, Golden/Death Cross, distance interpretation
- **Key Statistics** (`page.tsx`): P/E, EPS, P/B, ROE, Debt/Equity, Beta, Dividend Yield definitions

## Sidebar Frosted Glass
`components/Navbar.tsx` sidebar backdrop uses `backdrop-blur-md` + `bg-black/30` for frosted glass effect when sidebar opens.

## Smart Notifications
`components/NotificationMonitor.tsx` — proactive background monitor + browser push notifications.
- Checks `/api/notify/check` every 10 minutes (first check 30s after page load)
- Monitors portfolio holdings for: Sell signals, stop-loss breaches (>15% loss), target hits (>30% gain)
- Monitors watchlist for: Buy signals on stocks NOT in portfolio (confidence >= 65%)
- Browser Notification API for critical/high priority alerts (requests permission on first login)
- In-app toast notifications for all alerts (slide-in from right, auto-dismiss after 8s)
- Click any notification → opens stock detail page

## Directory Structure
```
algo bot/
├── app/
│   ├── layout.tsx          # Root layout: Providers + Navbar + HelpWidget
│   ├── page.tsx            # Dashboard home
│   ├── login/              # Auth: Google sign-in page
│   ├── pending-approval/   # Auth: waiting for admin approval
│   ├── admin/approvals/    # Auth: admin user management
│   ├── api/
│   │   ├── auth/[...nextauth]/  # NextAuth handler
│   │   ├── admin/               # approve/revoke, list users
│   │   ├── markets/             # quote, ohlc, watchlist, search, etc.
│   │   ├── holdings/            # portfolio holdings CRUD
│   │   ├── recommendations/     # AI signals
│   │   ├── opportunities/       # opportunity scanner
│   │   ├── rebalance/           # portfolio rebalancer
│   │   ├── analytics/           # performance analytics
│   │   ├── risk-*/              # risk management APIs
│   │   └── ...                  # 30+ other feature APIs
│   └── [feature]/page.tsx       # Feature pages (50+ routes)
├── components/
│   ├── Navbar.tsx          # Clean dark navbar + sidebar
│   ├── Providers.tsx       # SessionProvider wrapper
│   ├── HelpWidget.tsx      # Floating ? help button
│   ├── SearchBox.tsx
│   ├── AlertsBell.tsx
│   ├── chat/               # Chat UI components
│   └── ...                 # Other shared components
├── lib/
│   ├── auth.ts             # NextAuth config
│   ├── db.ts               # Turso/libSQL client
│   ├── help-content.ts     # Page help content map (38 routes covered)
│   ├── format.ts           # INR formatting helpers
│   └── types.ts            # Shared TypeScript types
├── middleware.ts            # Route protection (root level)
├── types/next-auth.d.ts    # Auth type extensions
├── tailwind.config.ts      # Design tokens
└── app/globals.css         # Clean dark surface styles + overrides
```

## Environment Variables
| Variable | Required | Purpose |
|----------|----------|---------|
| `TURSO_DATABASE_URL` | Yes | LibSQL database URL |
| `TURSO_AUTH_TOKEN` | Yes | LibSQL auth token |
| `GEMINI_API_KEY` | Yes | Google Gemini LLM |
| `GOOGLE_CLIENT_ID` | Yes | OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Yes | OAuth client secret |
| `NEXTAUTH_SECRET` | Yes | JWT signing secret (min 32 chars) |
| `NEXTAUTH_URL` | Yes | App base URL (for redirects) |
| `ADMIN_EMAIL` | Yes | Auto-approved admin email |
| `GROQ_API_KEY` | No | Groq fallback LLM |
| `ALPHA_VANTAGE_API_KEY` | No | Supplemental market data |
| `TELEGRAM_BOT_TOKEN` | No | Push alert notifications |
| `TELEGRAM_CHAT_ID` | No | Telegram chat target |

## Deployment
- Vercel (auto-deploy from main branch)
- Add all env vars in Vercel project settings
- For Google OAuth: add production URL to Google Console → Authorised redirect URIs
  e.g. `https://your-app.vercel.app/api/auth/callback/google`
