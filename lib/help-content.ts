export interface HelpSection {
  title: string;
  description: string;
  tips: string[];
}

export interface PageHelp {
  page: string;
  icon: string;
  overview: string;
  sections: HelpSection[];
}

const helpContent: Record<string, PageHelp> = {
  "/": {
    page: "Dashboard",
    icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
    overview: "Your central market overview. Live index prices, top movers from your watchlist, and the latest market headlines — all refreshed every 30 seconds.",
    sections: [
      { title: "Index Strip", description: "Real-time quotes for NIFTY 50, SENSEX, BANK NIFTY, FIN NIFTY, MIDCAP and NIFTY IT. Click any index card to see a detailed chart.", tips: ["Green = index is up today", "Red = index is down today", "Changes show both absolute points and percentage"] },
      { title: "Top Gainers & Losers", description: "Pulled from your personal watchlist — not a generic market list. Shows which of your tracked stocks moved most today.", tips: ["Add stocks to your watchlist to see them here", "Tap a stock to open its full analysis page"] },
      { title: "Latest Headlines", description: "Curated financial news headlines fetched in real time. Links open the full article in a new tab.", tips: ["Time stamps show how recent each story is", "Use the All news → link to see the full feed"] },
      { title: "Quick Actions", description: "One-tap shortcuts to the most-used features: Recommendations, Opportunity Scanner, Portfolio Review, and AI Chat.", tips: [] },
    ],
  },

  "/portfolio-tracking": {
    page: "Portfolio Tracker",
    icon: "M3 10h18M3 14h18M3 18h18M3 6h18",
    overview: "Track every holding in real time — current price, P&L, allocation, and AI signal — all in one place. Live prices refresh automatically.",
    sections: [
      { title: "Adding Holdings", description: "Click '+ Add Holding' to enter a stock. You need the ticker symbol, number of shares, and your average buy price.", tips: ["Use NSE ticker symbols (e.g. RELIANCE, TCS, INFY)", "Average price is the price you paid per share, not the current price"] },
      { title: "Portfolio Summary", description: "The top bar shows your total invested, current value, overall P&L in ₹ and %, and your daily change.", tips: ["P&L = Current Value − Amount Invested", "Day change shows today's market move on your portfolio"] },
      { title: "Holding Cards", description: "Each card shows: current LTP, your P&L, % gain/loss, current allocation weight, and the AI recommendation signal (Buy / Hold / Sell).", tips: ["Colour coding: Green = profit, Red = loss", "Click a card to open the stock's deep-dive page"] },
      { title: "Allocation Chart", description: "A visual breakdown of how your capital is distributed across holdings and sectors.", tips: ["Aim for no single stock > 15–20% of portfolio", "Sector concentration over 30% adds sector risk"] },
    ],
  },

  "/rebalance": {
    page: "Portfolio Rebalancing",
    icon: "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15",
    overview: "AI-driven allocation optimizer. It reads your holdings, live recommendations, risk scores, and opportunity signals to generate a prioritised action plan.",
    sections: [
      { title: "Available Cash", description: "Enter any fresh capital you want to deploy. The engine will suggest which stocks to add or top up.", tips: ["Leave at 0 if you only want to reshuffle existing positions", "The engine will always suggest retaining a small cash buffer"] },
      { title: "Max Position %", description: "The maximum any single stock should represent of your total portfolio. Default is 15%.", tips: ["Lower this (e.g. 10%) for more diversification", "Higher (e.g. 20%) for a more concentrated, conviction-based approach"] },
      { title: "Max Sector %", description: "The ceiling for any single sector (e.g. IT, Banking). Prevents over-concentration in one industry.", tips: ["30% is a balanced default", "If you intentionally want a sector bet, you can raise this"] },
      { title: "The Plan", description: "The output lists BUY, SELL, REDUCE, and HOLD actions with exact share counts and ₹ amounts. Sector Adjustments shows which industries to trim or add.", tips: ["Always review the plan before acting — it's a suggestion, not a mandate", "Portfolio Score improves as you implement the plan"] },
    ],
  },

  "/recommendations": {
    page: "AI Recommendations",
    icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
    overview: "Your AI generates Buy, Hold, and Sell signals for every stock in your portfolio. Each signal comes with a conviction score and reasoning.",
    sections: [
      { title: "Signals Explained", description: "Buy = add more. Hold = keep but don't add. Sell = exit partially or fully. Conviction is scored 1–100.", tips: ["Conviction > 70 = strong signal", "Always check the reasons — a 'Sell' may be due to valuation, not fundamentals"] },
      { title: "Refresh", description: "Signals are generated fresh each time you click Refresh. They use live price data, news, and fundamentals.", tips: ["Generate at the start of each week for a weekly review", "Signals can change intraday if major news breaks"] },
    ],
  },

  "/opportunities": {
    page: "Opportunity Scanner",
    icon: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z",
    overview: "The scanner actively looks for stocks worth buying — either new additions or top-ups to existing holdings. It weighs fundamentals, momentum, and valuation.",
    sections: [
      { title: "What it scans", description: "Looks across your watchlist, saved screener results, and macro themes to surface high-conviction buy candidates.", tips: ["Best used after a market dip when valuations reset", "Cross-reference with the Risk Simulator before committing capital"] },
      { title: "Opportunity Cards", description: "Each card shows why the stock is flagged — catalyst, target price, upside %, and how it fits your existing portfolio.", tips: ["Focus on opportunities with catalysts you understand", "Check the stock's chart page for technical context"] },
    ],
  },

  "/portfolio-review": {
    page: "Portfolio Review",
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
    overview: "A holistic review of your portfolio against current market conditions. Identifies exit candidates, overextended positions, and deteriorating thesis stocks.",
    sections: [
      { title: "Exit Signals", description: "Stocks where the original buy thesis has weakened — due to valuation stretch, deteriorating fundamentals, or better alternatives.", tips: ["An exit signal is not always 'sell everything' — consider reducing position size", "Read the reason before acting"] },
      { title: "Risk Flags", description: "Holdings with unusually high risk scores, high drawdown exposure, or excessive portfolio weight.", tips: [] },
    ],
  },

  "/discover": {
    page: "Stock Discovery",
    icon: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z",
    overview: "Find new stocks to research or add to your watchlist. Browse by theme, sector, or AI-curated ideas based on market conditions.",
    sections: [
      { title: "Thematic Discovery", description: "Stocks grouped by investment themes — e.g. EV supply chain, defence, PLI beneficiaries, consumption plays.", tips: ["Themes update with market trends", "Use as a starting point for your own research"] },
      { title: "AI Suggestions", description: "Stocks the AI thinks fit your portfolio style based on your existing holdings and risk profile.", tips: [] },
    ],
  },

  "/screener": {
    page: "Stock Screener",
    icon: "M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z",
    overview: "Filter the entire NSE/BSE universe using fundamental and technical criteria. Build custom screens and save them for recurring use.",
    sections: [
      { title: "Filters", description: "Combine filters like P/E ratio, market cap, revenue growth, debt-to-equity, ROE, and more.", tips: ["Start broad, then tighten filters", "P/E < 20 + ROE > 15% + low debt is a classic value screen"] },
      { title: "Results", description: "Click any result to open the full stock page. Add promising ones directly to your watchlist.", tips: [] },
    ],
  },

  "/forecast": {
    page: "Price Forecast",
    icon: "M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z",
    overview: "Machine learning price projections for your holdings. Shows expected price ranges over 30, 60, and 90-day horizons with confidence intervals.",
    sections: [
      { title: "How it works", description: "Combines statistical models (ARIMA, linear regression) with AI-generated fundamental outlook to project price ranges.", tips: ["Treat as a probability range, not a guarantee", "Wide confidence intervals = more uncertainty"] },
      { title: "Using forecasts", description: "Best used to size positions and set target prices, not as trade triggers.", tips: ["Compare forecast upside against your portfolio's current return"] },
    ],
  },

  "/analytics": {
    page: "Portfolio Analytics",
    icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
    overview: "Deep-dive performance analytics — historical P&L, CAGR, drawdown, Sharpe ratio, and sector attribution.",
    sections: [
      { title: "P&L History", description: "Chart of your portfolio value and realised + unrealised gains over time.", tips: ["Use the time range selector to compare periods", "Drawdown chart shows peak-to-trough drops"] },
      { title: "Attribution", description: "Which stocks and sectors drove your returns vs dragged them.", tips: ["Sort by contribution to quickly spot your star performers and laggards"] },
    ],
  },

  "/risk-management": {
    page: "Risk Management",
    icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
    overview: "Assess and manage the risk profile of your portfolio. Identifies concentration risk, volatility, beta, and suggests protective actions.",
    sections: [
      { title: "Risk Score", description: "A 0–100 score where lower is safer. Considers volatility, correlation, sector concentration, and individual stock risk ratings.", tips: ["Score > 70 = high risk portfolio, consider de-risking", "Score < 40 = conservative, possibly leaving returns on the table"] },
      { title: "Position Sizing", description: "Calculates optimal position sizes based on your risk tolerance and the volatility of each stock.", tips: ["Kelly Criterion is used as a base — the app uses a fractional Kelly for safety"] },
    ],
  },

  "/risk-simulator": {
    page: "Risk Simulator",
    icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
    overview: "Monte Carlo simulation of your portfolio across thousands of market scenarios. See the range of possible outcomes — from best-case to worst-case.",
    sections: [
      { title: "Scenarios", description: "Simulates bull market, bear market, sideways, flash crash, and sector-specific shock scenarios.", tips: ["Pay attention to the 5th percentile — that's your realistic downside", "Use to answer: 'How much could I lose in a bad year?'"] },
      { title: "Stress Tests", description: "Apply historical market events (2008 GFC, COVID crash, 2015 China selloff) to your current portfolio.", tips: [] },
    ],
  },

  "/correlation": {
    page: "Correlation Analysis",
    icon: "M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5z",
    overview: "Measure how your holdings move in relation to each other. High correlation = stocks that fall together; diversification requires low correlation.",
    sections: [
      { title: "Correlation Matrix", description: "Each cell shows the correlation coefficient (-1 to +1) between two stocks. Green = negative correlation (good diversifier), Red = high positive correlation.", tips: ["Aim for average portfolio correlation < 0.6", "Stocks in the same sector often have correlation > 0.8"] },
      { title: "Diversification Score", description: "An aggregate measure of how well diversified your portfolio is across uncorrelated assets.", tips: [] },
    ],
  },

  "/economic": {
    page: "Economic Intelligence",
    icon: "M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    overview: "Macro-economic dashboard — RBI rates, inflation (CPI/WPI), GDP, FII/DII flows, currency (USD/INR), and global cues — all in one view.",
    sections: [
      { title: "Macro Indicators", description: "Key Indian economic data points that affect market direction. RBI rate decisions, inflation trends, and growth data.", tips: ["Rising rates → typically bearish for growth stocks, bullish for banks", "High inflation → consumer spending slows, FMCG may underperform"] },
      { title: "FII/DII Flows", description: "Foreign Institutional Investor and Domestic Institutional Investor buying/selling data. A key market driver.", tips: ["Sustained FII buying = bullish signal for large caps", "DII buying often offsets FII selling, providing market support"] },
    ],
  },

  "/sector-rotation": {
    page: "Sector Rotation",
    icon: "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15",
    overview: "Tracks capital flows between market sectors. Helps you identify which sectors are leading or lagging and where institutional money is moving.",
    sections: [
      { title: "Sector Momentum", description: "Shows 1-week, 1-month, and 3-month performance for each NSE sector index.", tips: ["Leaders typically outperform for 3–6 months before reversing", "Watch for sectors that broke out recently — they often have momentum runs"] },
      { title: "Rotation Signal", description: "AI-generated view on the current phase of the economic cycle and which sectors historically outperform in this environment.", tips: [] },
    ],
  },

  "/ma-scanner": {
    page: "Moving Average Scanner",
    icon: "M13 17h8m0 0V9m0 8l-8-8-4 4-6-6",
    overview: "Scans your watchlist for moving average crossover signals — golden cross (bullish), death cross (bearish), and price-vs-MA breakouts.",
    sections: [
      { title: "Golden / Death Cross", description: "A Golden Cross is when the 50-day MA crosses above the 200-day MA — a classic long-term buy signal. A Death Cross is the opposite.", tips: ["MA crossovers are lagging signals — they confirm trends, not predict them", "Works best on liquid large-cap stocks"] },
      { title: "Custom MA Combos", description: "Set your own short and long MA periods to match your trading timeframe.", tips: ["5/20 for swing trades", "50/200 for long-term investing"] },
    ],
  },

  "/backtesting": {
    page: "Backtesting",
    icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
    overview: "Test how a strategy or stock selection would have performed on historical data. See realistic returns, drawdowns, and win rates.",
    sections: [
      { title: "Strategy Inputs", description: "Define your entry/exit rules, position size, and time period. The engine runs it against historical price data.", tips: ["Always test on out-of-sample data (period not used to build the strategy)", "Look at max drawdown — would you have held through it?"] },
      { title: "Results", description: "Total return, CAGR, Sharpe ratio, max drawdown, win rate, and trade log.", tips: ["A good strategy has Sharpe > 1 and max drawdown < 30%"] },
    ],
  },

  "/earnings": {
    page: "Earnings Intelligence",
    icon: "M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z",
    overview: "Upcoming earnings calendar for your watchlist stocks. Shows consensus estimates, historical beat/miss trends, and post-earnings price reactions.",
    sections: [
      { title: "Earnings Calendar", description: "Sorted by date — your next scheduled earnings releases. EPS and revenue consensus from analyst estimates.", tips: ["Stocks often move 5–10%+ on earnings — manage position size accordingly", "Consider trimming a position before earnings if you're not comfortable with the uncertainty"] },
      { title: "Estimate vs Actual", description: "Historical comparison of what analysts estimated vs what the company delivered.", tips: ["Consistent beaters are quality businesses", "Check if beats are driven by real revenue growth or just cost-cutting"] },
    ],
  },

  "/research": {
    page: "Research Hub",
    icon: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253",
    overview: "Centralised research workspace. Fetch company fundamentals, analyst reports, news, and AI summaries for any stock.",
    sections: [
      { title: "Company Deep Dive", description: "Enter any ticker to pull: balance sheet, income statement, cash flow, key ratios, management commentary, and sector comparison.", tips: ["Focus on 3-year trends, not single-quarter data", "Compare ROE and ROCE vs sector peers"] },
      { title: "AI Summary", description: "A plain-English summary of the company's current state — strengths, risks, and the AI's view.", tips: [] },
    ],
  },

  "/journal": {
    page: "Investment Journal",
    icon: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z",
    overview: "A personal journal for recording your investment thesis, decisions, and post-trade reviews. Build a data-driven record of your thinking.",
    sections: [
      { title: "Trade Notes", description: "For every buy or sell, record why you did it — the thesis, the catalyst, the target price, and what would make you exit.", tips: ["The journal is most valuable when you're honest about mistakes", "Review quarterly to spot patterns in your decision-making"] },
      { title: "Reflection", description: "Post-exit reviews: did the thesis play out? What would you do differently? AI can help analyse your patterns.", tips: [] },
    ],
  },

  "/watchlist": {
    page: "Watchlist",
    icon: "M5 5a2 2 0 012-2h6a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V5z",
    overview: "Your personal stock watchlist. Stocks you add here appear in the Dashboard movers, get scanned for opportunities, and receive recommendation signals.",
    sections: [
      { title: "Adding stocks", description: "Search by ticker or company name. Stocks are tagged as 'stock' or 'index'.", tips: ["Include stocks you're researching but haven't bought yet", "Indices like NIFTY and BANKNIFTY can also be added for reference"] },
      { title: "Live quotes", description: "All watchlist stocks show live LTP, change %, and your last signal.", tips: [] },
    ],
  },

  "/alerts": {
    page: "Smart Alerts",
    icon: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9",
    overview: "Set price and event-based alerts for any stock. Get notified when a stock hits your target price, breaks a key level, or changes its AI signal.",
    sections: [
      { title: "Price Alerts", description: "Set an upper or lower price target. Triggers when the LTP crosses your level.", tips: ["Use for both entry targets (stock drops to your buy zone) and exit targets (stock hits your sell target)"] },
      { title: "Signal Alerts", description: "Get notified when the AI recommendation for a stock changes — e.g. Hold → Sell.", tips: ["Signal change alerts are especially useful for sell discipline"] },
    ],
  },

  "/exit-planning": {
    page: "Exit Intelligence",
    icon: "M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1",
    overview: "Structured exit framework for each holding. For every stock, the AI assesses whether you should hold, reduce, or exit — with specific reasons and suggested exit prices.",
    sections: [
      { title: "Exit Score", description: "A score that aggregates valuation, momentum, fundamentals, and your profit margin to give a sell urgency rating.", tips: ["High exit score (> 70) = consider selling", "Low exit score = thesis intact, hold"] },
      { title: "Tax-aware exits", description: "Suggests sequencing exits to maximise LTCG vs STCG — saving you tax.", tips: ["LTCG at 10% applies after 1 year holding", "STCG at 15% within 1 year"] },
    ],
  },

  "/short-selling": {
    page: "Short Selling",
    icon: "M13 17h8m0 0V9m0 8l-8-8-4 4-6-6",
    overview: "Identifies stocks that the AI rates as overvalued, deteriorating, or technically broken — potential short-selling candidates. Educational use for understanding the bearish case.",
    sections: [
      { title: "Short Candidates", description: "Stocks with weak fundamentals, high valuations, and negative momentum — the bearish case laid out.", tips: ["Short selling carries unlimited loss risk — always use stop-losses", "This is for information only; consult your broker for actual short positions"] },
    ],
  },

  "/explain": {
    page: "Recommendation Explainer",
    icon: "M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z",
    overview: "Drill into any AI recommendation to understand exactly why it was generated. See the data, the logic, and the key factors that drove the signal.",
    sections: [
      { title: "Signal Breakdown", description: "Shows the weight given to each factor — valuation, momentum, fundamentals, news sentiment, and technicals — and how each contributes to the final signal.", tips: ["If you disagree with the signal, the breakdown shows which factors you'd need to reassess"] },
    ],
  },

  "/dividends": {
    page: "Dividend Intelligence",
    icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    overview: "Tracks dividend history, upcoming ex-dividend dates, yield on cost, and projected annual dividend income from your portfolio.",
    sections: [
      { title: "Dividend Calendar", description: "Upcoming ex-dividend dates for your holdings. You must own shares before the ex-date to receive the dividend.", tips: ["Ex-date is the cutoff — own shares the day before", "Stock price typically drops by roughly the dividend amount on ex-date"] },
      { title: "Yield on Cost", description: "Your dividend yield based on what you originally paid (not current price) — shows the true income return on your investment.", tips: ["Long-term compounders often have very high yield on cost after several years"] },
    ],
  },

  "/insider": {
    page: "Insider Activity",
    icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
    overview: "Tracks promoter and management buying/selling in NSE-listed companies. Insiders buying their own stock is a historically bullish signal.",
    sections: [
      { title: "Promoter Buying", description: "When company promoters or management buy shares in the open market — they're betting with their own money.", tips: ["Large promoter buys at higher prices = high conviction", "Pledging of promoter shares is a red flag — watch for it here"] },
      { title: "Promoter Selling", description: "Not always negative — could be diversification. But consistent heavy selling is a warning sign.", tips: [] },
    ],
  },

  "/compliance": {
    page: "Tax Compliance",
    icon: "M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z",
    overview: "Calculates your capital gains tax liability — separating LTCG and STCG — and helps you plan tax-loss harvesting at year-end.",
    sections: [
      { title: "Capital Gains Summary", description: "Realised and unrealised gains broken down by short-term (< 1 year) and long-term (≥ 1 year).", tips: ["STCG taxed at 15%, LTCG at 10% above ₹1 lakh exemption", "Harvest losses before March 31 to offset gains"] },
      { title: "Tax-loss Harvesting", description: "Identifies losing positions you could exit to offset taxable gains — reducing your overall tax bill.", tips: ["Don't buy back the same stock within 30 days (wash sale rules)", "Focus on recovering losses in positions where the thesis is broken anyway"] },
    ],
  },

  "/behavioral-insights": {
    page: "Behavioral Insights",
    icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10",
    overview: "Analyses your past trade history to identify behavioural biases — FOMO buying, panic selling, overtrading, anchoring — and helps you make more rational decisions.",
    sections: [
      { title: "Bias Detection", description: "Maps your trades to known cognitive biases. E.g. always selling winners too early (loss aversion) or holding losers too long (sunk cost).", tips: ["Most investors exhibit all these biases to some degree", "Awareness is the first step to correcting them"] },
      { title: "Decision Quality", description: "Scores your past decisions — did your buys outperform? Were your sells at the right time?", tips: [] },
    ],
  },

  "/strategy-builder": {
    page: "Strategy Builder",
    icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z",
    overview: "Define a systematic investment strategy — rules for entry, exit, position sizing, and rebalancing. Then track your portfolio against those rules.",
    sections: [
      { title: "Rule Builder", description: "Set conditional rules: 'Buy when RSI < 30 AND P/E < sector average AND conviction > 60'.", tips: ["Keep rules simple — complex strategies often overfit to historical data", "Test your strategy in the Backtesting module before going live"] },
      { title: "Strategy Monitoring", description: "Once set, the app flags when a stock in your universe meets your strategy rules — prompting you to take action.", tips: [] },
    ],
  },

  "/chat": {
    page: "AI Chat",
    icon: "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z",
    overview: "Conversational AI for all your stock questions. Ask about a company, compare two stocks, explain a market event, or get a second opinion on a trade idea.",
    sections: [
      { title: "What to ask", description: "Anything financial — 'Compare HDFC Bank vs Kotak', 'Is Zomato overvalued?', 'Explain the RBI rate decision impact', 'What's the bull case for Tata Motors?'", tips: ["The more specific your question, the better the answer", "Reference your portfolio: 'Should I hold my INFY position given current IT sector trends?'"] },
      { title: "Context", description: "The AI has access to your holdings, watchlist, and recommendations — so it can give personalised answers.", tips: ["Chat history is saved within a session"] },
    ],
  },

  "/ai-assistant": {
    page: "AI Assistant",
    icon: "M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
    overview: "The full-powered AI assistant for complex analysis tasks. Unlike the chat, this can run multi-step research, generate reports, and deep-dive into fundamentals.",
    sections: [
      { title: "Advanced Analysis", description: "Ask for comprehensive analysis: 'Full fundamental breakdown of IRFC', 'Compare IT sector vs FMCG sector for next 12 months'.", tips: ["Responses are more detailed and may take a few seconds longer", "Can generate tables, comparisons, and structured analysis"] },
    ],
  },

  "/news": {
    page: "Market News",
    icon: "M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z",
    overview: "Curated financial news feed covering Indian markets, global cues, macro events, and company-specific news for your watchlist stocks.",
    sections: [
      { title: "Headlines", description: "Real-time feed from top financial news sources — Economic Times, Mint, Moneycontrol, Reuters.", tips: ["Filter by company or sector using the search", "Bookmark important news for later reference"] },
    ],
  },

  "/index-weight": {
    page: "Index Weight Tracker",
    icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
    overview: "See which stocks are driving NIFTY and SENSEX — their current weights, today's contribution in index points, and sector-level breakdown. Generate AI predictions for tomorrow based on today's weight dynamics.",
    sections: [
      { title: "Index Weights", description: "Each stock's percentage weight in the index. Higher weight = more influence on index movement. SEBI periodically rebalances these weights to reduce concentration.", tips: ["Top 5 stocks typically control 30-35% of NIFTY", "If a high-weight stock falls sharply, it drags the index disproportionately", "Weight changes happen during quarterly index rebalancing"] },
      { title: "Contribution Points", description: "How many index points each stock added or removed today. A stock with 10% weight moving +2% contributes more than a 1% weight stock moving +5%.", tips: ["Sort by contribution to see who actually moved the index today", "Negative contribution from top-weight stocks = strong drag on index"] },
      { title: "Sector Breakdown", description: "Aggregate weight and performance by sector. Click any sector to filter the table to just those stocks.", tips: ["Banking + IT + Oil & Gas typically make up 40%+ of NIFTY", "If a sector's weight is rising, institutions are rotating capital there"] },
      { title: "Tomorrow's Picks", description: "AI analyses today's weight dynamics, sector rotation, and momentum to predict tomorrow's market direction and suggest actionable stock picks.", tips: ["Picks are based on momentum continuation, mean reversion, and weight importance", "Always cross-reference with your own analysis — AI predictions are probabilistic, not certain", "Best used at market close when today's data is final"] },
    ],
  },

  "/ipo": {
    page: "IPO Intelligence",
    icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    overview: "Track upcoming, open, and recently listed IPOs on NSE/BSE. See subscription data, GMP (grey market premium), and listing performance.",
    sections: [
      { title: "Upcoming IPOs", description: "IPOs that have been announced but not yet opened for subscription. Shows issue size, price band, and dates.", tips: ["Check GMP trends in the days before opening", "Larger issue sizes tend to have less listing-day volatility"] },
      { title: "Open IPOs", description: "Currently open for subscription. Shows real-time subscription data across retail, HNI, and QIB categories.", tips: ["QIB subscription > 10x is a strong institutional demand signal", "Apply on the last day if you want to see full subscription data first"] },
      { title: "Listed IPOs", description: "Recently listed IPOs with listing price, current price, and return from issue price.", tips: ["Listing gains are not guaranteed — always check fundamentals before applying", "Track post-listing performance to spot IPOs that settle at good entry points"] },
    ],
  },

  "/stock": {
    page: "Stock Detail",
    icon: "M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z",
    overview: "Deep-dive analysis for an individual stock — live price, chart, fundamentals, AI signals, and news. Everything you need to evaluate a position.",
    sections: [
      { title: "Price & Chart", description: "Live price with intraday and historical charts. Toggle between timeframes (1D, 1W, 1M, 3M, 1Y, 5Y) to see price action at different scales.", tips: ["Use longer timeframes (1Y, 5Y) for investment decisions", "Short timeframes (1D, 1W) are for timing entries and exits"] },
      { title: "AI Signal", description: "The AI's current Buy / Hold / Sell recommendation for this stock, with conviction score and reasoning.", tips: ["High conviction (> 70) means the signal has strong backing across multiple factors", "Read the reasoning — the 'why' matters more than the signal itself"] },
      { title: "Fundamentals", description: "Key ratios (P/E, P/B, ROE, debt-to-equity), revenue and profit trends, and peer comparison.", tips: ["Compare ratios against sector averages, not absolute numbers", "Rising ROE with falling debt is a strong quality signal"] },
      { title: "News & Events", description: "Recent news, corporate actions, and upcoming events (earnings, dividends, AGMs) for this stock.", tips: ["Corporate actions like stock splits or bonuses affect price but not value", "Check news before making large position changes"] },
    ],
  },

  "/reports": {
    page: "Report Generator",
    icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
    overview: "Generate professional PDF reports for your portfolio — performance summary, holdings breakdown, tax summary, and custom analysis.",
    sections: [
      { title: "Portfolio Report", description: "A comprehensive snapshot of your portfolio as of today — holdings, P&L, allocation, top performers, and AI signals.", tips: ["Share with your CA for tax filing", "Use as a regular review document"] },
    ],
  },

  "/copilot": {
    page: "AI Trading Copilot",
    icon: "M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
    overview: "Your real-time AI trading companion. It monitors your portfolio and market conditions continuously, surfacing actionable suggestions as opportunities and risks emerge.",
    sections: [
      { title: "Live Suggestions", description: "The copilot watches price movements, news, and technical indicators in real time and pushes contextual suggestions — buy dips, take profits, hedge risks — as they happen.", tips: ["Suggestions update automatically — no need to refresh", "Each suggestion includes the reasoning and confidence level", "Dismiss suggestions you disagree with to help the AI learn your preferences"] },
      { title: "Market Context", description: "A running commentary on current market conditions — index trend, sector momentum, volatility regime, and global cues — so you understand the backdrop behind each suggestion.", tips: ["Green market context = broadly bullish conditions", "High volatility warnings mean wider stop-losses may be needed"] },
      { title: "Quick Actions", description: "One-tap actions directly from the copilot: add to watchlist, set an alert, open the stock page, or run a deep analysis.", tips: ["Use 'Analyse deeper' to get a full breakdown before acting on a suggestion", "Quick-add to watchlist lets you track a stock without committing capital"] },
    ],
  },

  "/holdings": {
    page: "Holdings",
    icon: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10",
    overview: "A clean, streamlined view of all your current stock holdings with live prices, P&L, and key metrics at a glance.",
    sections: [
      { title: "Holdings Table", description: "Lists every stock you own — ticker, quantity, average buy price, current LTP, P&L in absolute and percentage terms. Sortable by any column.", tips: ["Click column headers to sort by P&L, value, or allocation", "Red rows indicate positions currently in loss", "Use this page for a quick status check; use Portfolio Tracker for deeper analysis"] },
      { title: "Summary Bar", description: "Total invested amount, current market value, overall P&L, and today's change — all at the top of the page.", tips: ["Day change shows how much your portfolio moved today specifically", "Total P&L includes both realised and unrealised gains"] },
      { title: "Quick Filters", description: "Filter holdings by profit/loss status, sector, or holding period to focus on what matters.", tips: ["Filter by 'In Loss' to review positions that may need attention", "Filter by holding period to separate short-term trades from long-term investments"] },
    ],
  },

  "/knowledge-base": {
    page: "Knowledge Base",
    icon: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253",
    overview: "Your personal library of saved research, notes, and AI-generated insights. Everything you've learned about a stock or market theme, organised and searchable.",
    sections: [
      { title: "Saved Insights", description: "AI-generated analyses, recommendation explanations, and research summaries that you've bookmarked from across the app.", tips: ["Save insights whenever you find a particularly useful AI analysis", "Revisit saved insights before making major portfolio changes", "Insights are timestamped — older ones may need refreshing"] },
      { title: "Personal Notes", description: "Your own research notes, investment theses, and observations. Tag them by stock or theme for easy retrieval.", tips: ["Write your buy thesis when you enter a position — it's invaluable when deciding whether to hold or exit later", "Use tags like sector names or themes (e.g. 'EV', 'banking', 'rate-sensitive') for cross-cutting searches"] },
      { title: "Search & Filter", description: "Full-text search across all saved content. Filter by stock, date range, content type (AI insight vs personal note), or tag.", tips: ["Search for a ticker before researching it — you may have already saved relevant analysis", "Use date filters to find notes from a specific earnings season or market event"] },
    ],
  },

  "/multi-agent": {
    page: "Multi-Agent Analysis",
    icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z",
    overview: "Multiple specialised AI agents analyse a stock simultaneously — each from a different angle — then synthesise their findings into a comprehensive, multi-perspective verdict.",
    sections: [
      { title: "Agent Roles", description: "Each agent specialises in one discipline: Fundamental Analyst examines financials, Technical Analyst reads charts, Sentiment Analyst gauges market mood, Risk Analyst evaluates downside, and Macro Analyst places it in the economic context.", tips: ["Pay attention when agents disagree — that highlights genuine uncertainty", "The Fundamental Analyst is most relevant for long-term holdings", "The Technical Analyst is most useful for timing entries and exits"] },
      { title: "Consensus View", description: "After individual analyses, the agents debate and produce a consensus recommendation with a combined conviction score.", tips: ["Consensus conviction > 80 means all agents broadly agree — a strong signal", "Low consensus conviction means the stock is genuinely hard to call — size your position smaller"] },
      { title: "Detailed Reports", description: "Expand each agent's section to read their full reasoning, data points, and key concerns.", tips: ["Read the Risk Agent's report even if the consensus is bullish — know your downside", "Compare the Sentiment Agent's view against the Fundamental Agent's to spot hype vs substance"] },
      { title: "Stock Selection", description: "Enter any ticker to run a multi-agent analysis. You can also select from your portfolio or watchlist.", tips: ["Run multi-agent analysis on stocks you're considering adding to your portfolio", "Re-run periodically on existing holdings to check if the thesis still holds"] },
    ],
  },

  "/next-day-picks": {
    page: "Next Day Picks",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
    overview: "AI-generated stock picks for tomorrow's trading session, based on today's market data, after-hours analysis, and overnight global cues.",
    sections: [
      { title: "Pick Cards", description: "Each card shows the stock, expected direction (bullish/bearish), target price range, catalyst, and confidence level.", tips: ["Higher confidence picks have stronger supporting signals across multiple factors", "Check the catalyst — event-driven picks (earnings, results) carry more uncertainty", "These are generated after market close using end-of-day data"] },
      { title: "Market Outlook", description: "A brief AI summary of expected market conditions for tomorrow — global cues, SGX Nifty, overnight US market moves, and any scheduled events.", tips: ["If the market outlook is bearish, be cautious even with bullish stock picks", "Check for scheduled macro events (RBI policy, US Fed, earnings) that could override signals"] },
      { title: "Track Record", description: "Historical accuracy of past picks — how often the predicted direction was correct, average return, and hit rate by confidence level.", tips: ["Focus on picks in the confidence tier that historically performs best", "Past performance helps calibrate how much weight to give each pick"] },
    ],
  },

  "/research-notebook": {
    page: "Research Notebook",
    icon: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z",
    overview: "A dedicated workspace for in-depth stock research. Write, organise, and refine your analysis with AI assistance — like a personal analyst's notebook.",
    sections: [
      { title: "Notebook Entries", description: "Create entries for individual stocks, sectors, or investment themes. Each entry supports rich text, tables, and embedded charts.", tips: ["Create one entry per stock for focused analysis", "Use the template feature to maintain a consistent research structure", "Entries auto-save as you type — no risk of losing work"] },
      { title: "AI Research Assistant", description: "Ask the AI to pull in live data, generate summaries, run comparisons, or fact-check your thesis directly within the notebook.", tips: ["Highlight a claim in your notes and ask the AI to verify it with current data", "Ask 'What am I missing?' to get the AI to challenge your thesis"] },
      { title: "Organisation", description: "Tag, folder, and pin entries. Search across all notebooks by keyword, ticker, or date.", tips: ["Pin your active research to the top for quick access", "Archive completed research rather than deleting — you may need it for future reference", "Use folders to separate watchlist research from portfolio review notes"] },
    ],
  },

  "/smart-alerts": {
    page: "Smart Alerts",
    icon: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9",
    overview: "AI-powered alert system that goes beyond simple price triggers. Set alerts based on technical patterns, fundamental changes, news events, and AI signal shifts.",
    sections: [
      { title: "AI-Powered Triggers", description: "Set alerts for complex conditions the AI monitors — e.g. 'Alert me if HDFC Bank's PE drops below its 5-year average' or 'Notify when any IT stock in my watchlist breaks its 200-day MA'.", tips: ["AI triggers can monitor conditions that would take hours to check manually", "Combine multiple conditions for highly targeted alerts", "Start with a few alerts and refine based on signal quality"] },
      { title: "Pattern Alerts", description: "Get notified when a stock forms a recognised technical pattern — breakout, breakdown, double bottom, head and shoulders, etc.", tips: ["Pattern alerts work best on liquid, large-cap stocks", "Confirm pattern signals with volume — a breakout on low volume is unreliable"] },
      { title: "Fundamental Alerts", description: "Track changes in key fundamentals — promoter holding changes, debt ratio shifts, earnings surprises, or dividend announcements.", tips: ["Promoter buying alerts are historically one of the most reliable bullish signals", "Set earnings surprise alerts for stocks where you care about quarterly results"] },
      { title: "Alert Management", description: "View, edit, pause, or delete your active alerts. See alert history to review which alerts fired and when.", tips: ["Pause alerts during volatile periods if you're getting too many notifications", "Review alert history monthly to prune alerts that fire too often without being actionable"] },
    ],
  },

  "/watchlist-manager": {
    page: "Watchlist Manager",
    icon: "M4 6h16M4 10h16M4 14h16M4 18h16",
    overview: "Advanced watchlist management with multiple lists, categories, bulk operations, and AI-assisted organisation. Go beyond a single flat watchlist.",
    sections: [
      { title: "Multiple Watchlists", description: "Create separate watchlists for different purposes — 'Buy Zone', 'Momentum Plays', 'Dividend Picks', 'Sector Bets' — each with its own set of stocks.", tips: ["Keep your main watchlist lean (under 30 stocks) for focused monitoring", "Use a 'Research Queue' watchlist for stocks you want to investigate but haven't analysed yet", "Archive watchlists for past themes rather than deleting them"] },
      { title: "Bulk Operations", description: "Add, remove, or move multiple stocks at once. Import from a CSV or paste a list of tickers to quickly build a watchlist.", tips: ["Use CSV import when migrating from another platform", "Bulk-move stocks between watchlists as your thesis on them evolves"] },
      { title: "Category Tags", description: "Tag stocks within a watchlist by category — sector, market cap, investment style, or custom labels — for quick filtering.", tips: ["Tag by investment thesis (e.g. 'turnaround', 'compounder', 'deep value') for smarter filtering", "Combine tags to create dynamic views — e.g. show all 'large-cap' + 'dividend' stocks"] },
      { title: "Watchlist Analytics", description: "See aggregate stats for each watchlist — average P/E, sector distribution, performance summary, and AI signal breakdown.", tips: ["Use analytics to ensure your watchlist isn't accidentally concentrated in one sector", "Compare watchlist performance against NIFTY to see if your stock-picking is adding value"] },
    ],
  },
};

export function getPageHelp(pathname: string): PageHelp | null {
  // Exact match first
  if (helpContent[pathname]) return helpContent[pathname];
  // Try removing trailing slash
  const clean = pathname.replace(/\/$/, "");
  if (helpContent[clean]) return helpContent[clean];
  // Fallback to first segment (e.g. /stock/RELIANCE → /stock)
  const base = "/" + pathname.split("/")[1];
  return helpContent[base] ?? null;
}
