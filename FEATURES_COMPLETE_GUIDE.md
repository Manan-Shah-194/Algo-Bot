# 🚀 Algo Bot - Complete Features Guide

**Last Updated:** 2026-08-02 | **Total Features:** 65

---

## Table of Contents

1. [Core Trading Features](#core-trading-features)
2. [Intelligence & Analysis](#intelligence--analysis)
3. [Technical Analysis](#technical-analysis)
4. [Behavioral & Psychology](#behavioral--psychology)
5. [Compliance & Tax](#compliance--tax)
6. [Risk Management](#risk-management)
7. [Real-Time & Streaming](#real-time--streaming)
8. [Dashboard & UI](#dashboard--ui)

---

# CORE TRADING FEATURES

## 1. Portfolio Tracking
**What it does:** Track all your holdings, invested amount, current value, P&L

**Screenshot Reference:** Dashboard shows "Holdings" with buy price, current price, quantity, P&L %

**How to use:**
- Go to `/portfolio-tracking` or Navbar → Core → Portfolio Tracker
- Add trades: Buy/Sell/Dividend transactions
- See real-time portfolio breakdown by sector/stock

**What you can see:**
- Current Holdings (quantity × current price)
- Invested Amount (total money put in)
- Current Value (market value today)
- P&L (profit/loss amount)
- P&L % (percentage return)
- Holding Period (how long you've held)

**Example:**
```
INFY Holdings:
- Quantity: 10
- Buy Price: ₹1,500
- Current Price: ₹1,800
- Current Value: ₹18,000
- P&L: +₹3,000 (+20%)
```

**When to use:** Daily to track performance, rebalancing decisions

---

## 2. Stock Discovery
**What it does:** Find stocks matching your criteria (screener)

**How to use:**
- Go to `/discover` or Navbar → Core → Stock Discovery
- Filter by: Market Cap, P/E Ratio, Dividend Yield, Sector, etc.
- See list of stocks matching criteria
- Click to view detailed analysis

**What you can filter:**
- Market Cap Range (Small/Mid/Large Cap)
- P/E Ratio (Valuation)
- Dividend Yield (Income)
- 52-week High/Low
- Average Volume
- Sector/Industry

**When to use:** Finding new investment ideas, building watchlist

---

## 3. Watchlist Management
**What it does:** Save stocks to monitor + set price targets & alerts

**How to use:**
- Add stocks to watchlist from discovery or stock page
- Organize into folders (Growth, Dividend, Turnarounds, etc.)
- Set target prices, notes, priority
- Enable price alerts (notified when target hit)

**Watchlist Data Tracked:**
- Current Price vs Target Price
- Distance to Target (%)
- Notes (why added, thesis)
- Added Reason (Growth/Dividend/Turnaround/etc)
- Tags (custom grouping)

**When to use:** Continuously monitoring potential entries

---

# INTELLIGENCE & ANALYSIS

## 4. 5-Factor Scoring Engine ⭐ (CORE FEATURE)

**What it does:** Rate every stock 0-100 using 5 independent factors

**The 5 Factors:**
1. **Technical Score** (0-100)
   - Chart patterns, momentum, trend strength
   - Shows if price is going up/down/sideways

2. **Fundamental Score** (0-100)
   - Earnings, revenue growth, profitability
   - Shows if company is financially healthy

3. **Valuation Score** (0-100)
   - P/E ratio, P/B ratio, dividend yield
   - Shows if stock is cheap or expensive vs peers

4. **Sentiment Score** (0-100)
   - Market mood, analyst ratings, news
   - Shows if market loves or hates this stock

5. **Risk Score** (0-100)
   - Volatility, beta, drawdown risk
   - Shows how risky this stock is

**Combined Score:** Weighted average of all 5 = Overall Rating

**How to use:**
```
Go to /stock/INFY → See "5-Factor Breakdown" bar chart

Red bar = Low score (Don't buy)
Yellow bar = Medium score (Risky)
Green bar = High score (Good buy)
```

**When to use:** Before every buy decision - check all 5 angles

**Example from screenshot:**
```
Technical: 75/100 (Good momentum)
Fundamental: 82/100 (Good earnings)
Valuation: 65/100 (Fair priced)
Sentiment: 78/100 (Market likes it)
Risk: 45/100 (Somewhat risky)

COMBINED: 69/100 → HOLD recommendation
```

---

## 5. Buy/Hold/Sell Recommendations

**What it does:** Based on 5-factor scoring, recommend action for EACH HORIZON

**3 Horizons:**
- **Short-term** (1-3 weeks): Quick trades
- **Medium-term** (1-6 months): Swing trades
- **Long-term** (1+ years): Investing

**Recommendation Types:**
```
🟢 BUY     - Score > 70, all factors good
🟡 HOLD    - Score 50-70, wait for better entry
🔴 SELL    - Score < 40, exit position
```

**How to use:**
```
/stock/INFY → Recommendations section

Shows:
- Short-term: SELL (70% confidence)
- Medium-term: HOLD (55% confidence)
- Long-term: BUY (85% confidence)
```

**Why 3 horizons?** Same stock might be:
- Bad SHORT-TERM (overbought)
- Good LONG-TERM (strong fundamentals)

---

## 6. Investment Thesis Builder

**What it does:** Create/store your investment thesis for each stock

**Thesis Includes:**
- Why you bought (thesis)
- Target price (where you expect it to go)
- Invalidation price (exit if reaches this)
- Expected holding period
- Expected CAGR (annual return)
- Risk level (Low/Medium/High)

**How to use:**
```
/stock/INFY → "Add Thesis" button

Example:
Thesis: "INFY to benefit from AI boom, growing cloud revenue"
Target: ₹2,000
Invalidation: ₹1,400
Holding: 2 years
Expected CAGR: 15%
Risk: Medium
```

**When to use:** When entering a position - document your thinking

**Why?** Later you can review: Did I achieve what I thought? Was my reasoning right?

---

## 7. Entry Plan Engine

**What it does:** Plan exactly how to enter a position (ladder buying)

**Entry Plan Types:**
- **Single Entry**: Buy all at once
- **Ladder Entry**: Buy in 3-4 tranches at different prices
- **MACD Entry**: Buy when MACD crosses above signal line
- **RSI Entry**: Buy when RSI < 30 (oversold)
- **Moving Average**: Buy when price crosses above 50-day MA

**How to use:**
```
/stock/INFY → "Plan Entry" button

Example Ladder:
- Entry 1: Buy 5 shares at ₹1,800
- Entry 2: Buy 5 shares at ₹1,700 (if dips)
- Entry 3: Buy 5 shares at ₹1,600 (if dips more)
```

**Benefits:**
- Better average entry price
- Risk management (don't all-in at peak)
- Emotional clarity (pre-decided levels)

---

## 8. IPO Intelligence

**What it does:** Track IPOs + live GMP (Grey Market Premium)

**IPO Data Tracked:**
- Company name, sector, listing date
- Price band (min-max offer price)
- Issue size (how much money they raising)
- GMP (what market expects on listing day)
- Subscription status (retail/HNI/QIB bids)
- Listing price + current price

**How to use:**
```
Navbar → Intelligence → IPO Intelligence

See list of upcoming + recent IPOs
Filter by: Status (Coming/Listed), Sector, GMP %

Click IPO → See detailed:
- Timeline (subscription dates)
- GMP movement (chart)
- Company details (what they do)
- AI Summary (auto-generated)
```

**When to use:** Finding new investment opportunities during IPO season

**Example:**
```
XYZ IPO
Price Band: ₹100-120
GMP: +₹25 (market thinks ₹145 on day 1)
Issue: ₹1,000 crore
→ If subscribe, expected listing: ₹145
```

---

# TECHNICAL ANALYSIS

## 9. ~40 Technical Indicators

**What it does:** Show price trends, momentum, volume patterns

### Most Important Indicators:

### SMA (Simple Moving Average)
- 20-day SMA = average of last 20 closing prices
- 50-day, 200-day also tracked
- **Meaning**: Uptrend if price > SMA, downtrend if price < SMA

**How to use:**
```
Chart shows 3 moving average lines:
- Blue (20-day): Short-term trend
- Green (50-day): Medium-term trend  
- Red (200-day): Long-term trend

BUY Signal: Price crosses above all 3
SELL Signal: Price crosses below all 3
```

### RSI (Relative Strength Index)
- Range: 0-100
- **Meaning**: Measures if stock is overbought (>70) or oversold (<30)

**How to use:**
```
RSI > 70 → OVERBOUGHT → Sell signal (price might fall)
RSI < 30 → OVERSOLD → Buy signal (price might rise)
RSI 40-60 → Neutral
```

### MACD (Moving Average Convergence Divergence)
- Shows momentum change
- **Meaning**: Bullish when MACD > Signal line, Bearish when below

### Bollinger Bands
- Shows volatility range
- **Meaning**: Price outside bands = reversal likely

### ADX (Average Directional Index)
- Range: 0-100
- **Meaning**: Shows trend strength
- ADX > 25 = Strong trend (follow it)
- ADX < 20 = Weak trend (avoid or hedge)

### Volume Analysis
- Volume spikes = Confirmation of move
- High volume + green candle = Strong buy
- High volume + red candle = Strong sell

**When to use:** 
- Daily chart checking for entry/exit timing
- Confirm major buys/sells with volume

---

## 10. Candlestick Charts with TradingView Integration

**What it does:** Display price action with professional charting

**Chart Features:**
- Zoom & pan (click-drag)
- Multiple timeframes (1min to 1month)
- 40+ indicators overlay
- Drawing tools (trendlines, channels)
- Range selector (1day, 1week, 3month, 6month, 1year)

**How to read:**
```
🟩 Green candle = Close > Open (Bullish)
🟥 Red candle = Close < Open (Bearish)

Candle parts:
- Body = Open to Close
- Wick = High/Low extremes

Interpretation:
- Long wick up = Rejection from higher (Bearish)
- Long wick down = Rejection from lower (Bullish)
- Doji (cross) = Indecision
```

**When to use:** Confirming trends before entry/exit

---

## 11. Statistical Forecasting (Phase 24)

**What it does:** Project price range for next 30 days using volatility

**3 Confidence Cones:**
- **68% Cone** (±1σ): Price likely here 68% of time
- **95% Cone** (±2σ): Price likely here 95% of time
- **Mean**: Expected price

**How it works:**
```
Step 1: Calculate last 60-day volatility
Step 2: Project for 30 days using σ√t formula
Step 3: Show range where price probably goes

Example:
Current: ₹1,800
Volatility: ±0.57 per day

68% Range: ₹1,773 → ₹1,827 (±₹27)
95% Range: ₹1,746 → ₹1,854 (±₹54)
```

**How to use:**
```
/stock/INFY → Statistical Forecast tab

See confidence cone on chart
Green band = High probability zone
Outside = Low probability (risky)
```

**When to use:** Setting realistic profit targets & stop losses

**Accuracy Backtesting:**
- Tracks past recommendation accuracy
- BUY signals: How often did price go up in 30 days?
- SELL signals: How often did price go down?

---

## 12. Anomaly Detection

**What it does:** Alert when price does unusual things

**Anomaly Types:**
1. **Pump/Dump** (Z-score ±3σ)
   - Meaning: Price moved 3x normal volatility
   - Action: Avoid, likely reversal coming

2. **Volume Spike** (3x average)
   - Meaning: 3x normal volume traded
   - Action: Strong confirmation if with green candle

3. **Volatility Spike** (2x rolling average)
   - Meaning: Sudden increased uncertainty
   - Action: Wider stops, smaller position

4. **Gap Detection** (>2% overnight)
   - Meaning: Price jumped between closes
   - Action: Watch for gap-fill

**When to use:** Risk management - avoid anomaly zones

---

# CHART PATTERNS & WAVES (Phase 29)

## 13. Chart Pattern Detection

**What it does:** Automatically detect classical chart patterns from price history

### Bullish Patterns (Buy Signals):

#### Cup & Handle 📊
- **What**: U-shaped bottom + small pullback + breakout
- **Confidence**: Usually 70-80%
- **Target**: Cup height above handle
- **Stop**: Bottom of handle -2%
- **Holding**: 14-21 days avg

**How to recognize:**
```
         ___
        /   \___
       /        \
  ₹100          ₹110 (Handle)
      
= Bullish! Buy on breakout above handle
Target: ₹110 + (₹110 - ₹100) = ₹120
```

#### Double Bottom 📈
- **What**: Price touches same low twice, bounces
- **Confidence**: 65-75%
- **Target**: 2× the height above pivot
- **Meaning**: Strong support at that level

#### Ascending Triangle △
- **What**: Flat resistance, rising support
- **Meaning**: Buyers getting stronger, about to break up
- **Breakout**: Usually violent upside move

### Bearish Patterns (Sell Signals):

#### Head & Shoulders 📉
- **What**: Left peak, higher middle peak (head), lower right peak (shoulder)
- **Confidence**: 65-70%
- **Target**: Neckline - (Head height)
- **Meaning**: Loss of momentum, reversal coming

#### Double Top ⬇️
- **What**: Price hits same level twice, fails to break
- **Confidence**: 60-70%
- **Target**: 2× the depth below pivots
- **Meaning**: Strong resistance, downtrend likely

#### Descending Triangle ▼
- **What**: Flat support, falling resistance  
- **Meaning**: Sellers getting stronger, breakdown coming

### Momentum Patterns:

#### Bull Flag 🚩
- **What**: Strong move up (flagpole) + small pullback (flag) + breakout
- **Confidence**: 60-70%
- **Target**: Flagpole height above flag
- **Meaning**: Consolidation before next leg up

#### Bear Flag
- Same but downward

#### Wedges ⧹
- **Rising Wedge**: Both lines up but converging → Bearish reversal
- **Falling Wedge**: Both lines down but converging → Bullish reversal

**How to use:**
```
/stock/INFY → Technical Analysis tab → "Chart Patterns"

See detected patterns:
- Pattern Type
- Confidence %
- Target Price
- Stop Loss
- Formed Date
- Days in formation
```

**When to use:** Confirming entry/exit, setting profit targets

---

## 14. Ichimoku Cloud (Phase 29)

**What it does:** Japanese indicator showing trend + support/resistance in one view

**5 Lines Calculated:**
1. **Tenkan-sen** (Conversion Line) - Blue
   - 9-day high+low / 2
   - Fast moving average

2. **Kijun-sen** (Base Line) - Red
   - 26-day high+low / 2
   - Slower moving average

3. **Senkou Span A** (Cloud top/bottom) - Green/Red
   - (Tenkan + Kijun) / 2
   - Plotted 26 days ahead

4. **Senkou Span B** (Cloud top/bottom) - Green/Red
   - 52-day high+low / 2
   - Plotted 26 days ahead

5. **Chikou Span** (Lagging Span) - Orange
   - Today's close plotted 26 days back

**Cloud Interpretation:**

**Green Cloud** = Bullish
- Span A > Span B
- Prices tend to support above it

**Red Cloud** = Bearish
- Span A < Span B  
- Prices tend to resistance below it

**Price Position:**
- **Above Cloud**: Uptrend, cloud = support
- **Inside Cloud**: Weak trend, indecision
- **Below Cloud**: Downtrend, cloud = resistance

**Trading Signals:**

**Golden Cross** = BUY 🟢
- Tenkan crosses ABOVE Kijun
- Stronger if above cloud also

**Death Cross** = SELL 🔴
- Tenkan crosses BELOW Kijun
- Stronger if below cloud also

**Cloud Breakout** = New Trend
- Price crosses cloud boundary = Reversal likely

**How to use:**
```
/stock/INFY → Technical Analysis → Ichimoku Cloud tab

See:
- 5 moving lines
- Green/Red cloud fill
- Price position vs cloud
- Signal badge (Golden Cross / Death Cross / etc)
- Support/Resistance levels
```

**When to use:** Confirming trend direction, finding support/resistance

**Example from screenshot:**
```
Price: ₹9.66
Tenkan: ₹9.57
Kijun: ₹9.74
Cloud: ₹9.6 - ₹9.66

Status: "Bullish Cloud — Price below"
Meaning: Green cloud, but price below it = Reversal likely

Signal: "Chikou Bullish — Lagging span above price"
Meaning: Bullish confirmation from 26-day lagging
```

---

## 15. Elliott Wave Analysis (Phase 29)

**What it does:** Identify 5-wave trends + 3-wave corrections with Fibonacci targets

**5-Wave Impulse (Uptrend):**
```
        3 (biggest)
       / \
    1 /   \ 5
    / \   / \
   /   2   4  \
Start
```

**Rules for Valid 5-Wave:**
- Wave 2 retraces 50-61.8% of Wave 1
- Wave 3 is NEVER shortest (usually 1.618× Wave 1)
- Wave 4 doesn't overlap Wave 1 body
- Wave 5 ≈ Wave 1 or 1.618× Wave 1

**3-Wave Correction (Downtrend):**
```
A: Initial move down
B: Bounce (retraces 50-79% of A)
C: Final leg (= A or 1.618× A)
```

**Fibonacci Levels:**
Used to find support/resistance:
- 23.6% - Minor retracement
- 38.2% - Common retracement
- 50% - Mid-point
- 61.8% - Golden ratio (strongest)
- 78.6% - Deep retracement
- 100%, 161.8%, 261.8% - Extensions

**Wave Projections:**

**In Wave 3:**
```
Target = Wave 1 start + (1.618 × Wave 1 size)
```

**In Wave 5:**
```
Target = Wave 3 low + Wave 3 size
```

**In Wave C (Correction):**
```
Target = Wave A start - (Wave A size)
```

**How to use:**
```
/stock/INFY → Technical Analysis → Elliott Waves

See:
- Current wave (1-5 or A-C)
- Wave targets
- Fibonacci retracement levels
- Projected price levels
- Wave structure quality
```

**When to use:** Long-term trend identification, multi-week setups

---

## 16. Volume Profile (Phase 29)

**What it does:** Show where volume was traded - find support/resistance zones

**Key Concepts:**

**Point of Control (POC)** = Highest volume level
- Price "liked" this level most (spent most time here)
- Acts as magnet - price returns to POC later
- Strong support if above price, resistance if below

**Value Area (70% of volume)**
- Price range where 70% of trading happened
- Thicker = more support/resistance
- Thin = weak zone (likely to gap through)

**Volume Nodes** = Clusters of volume
- **Support Node**: High volume below price → Strong support
- **Resistance Node**: High volume above price → Strong resistance
- **Gap Fill**: Low volume zone → Price likely to fill gap later

**Horizontal Volume Clusters:**
- Breakout zones: High volume spikes = Confirmed breakouts
- Reversal zones: High volume + rejection = Strong reversal point
- Consolidation zones: Low volume = Indecision

**How to read:**
```
Volume Histogram (right of chart):
Vertical bar height = Volume at that price
Bright color = Recently high volume
Dim color = Old volume

POC (Point of Control):
Highlighted line = Highest volume level

Value Area:
Shaded zone = 70% of volume traded here
```

**How to use:**
```
/stock/INFY → Technical Analysis → Volume Profile tab

See:
- Price-volume histogram
- POC (Point of Control) level
- Value Area High/Low
- Volume nodes (support/resistance)
- Volume clusters
```

**When to use:** 
- Finding true support/resistance (vs random levels)
- Entry/exit planning
- Risk management (stop beyond volume node)

**Example from Chart:**
```
POC: ₹100 (most volume traded here)
Value Area: ₹95-₹105 (70% of volume)
High volume node at ₹90 (Support)

Meaning:
- If price falls to ₹90, strong support (don't go lower)
- If price rises above ₹105, watch for rejection
- Below ₹85 likely gap-fill back to ₹90
```

---

# BEHAVIORAL & PSYCHOLOGY

## 17. Behavior Tracker

**What it does:** Log every trade with emotion/reasoning, detect behavioral patterns

**Trade Logging:**
```
Entry: Date, Ticker, Quantity, Entry Price, Reason
Exit: Date, Exit Price, Hold Days, Outcome (Win/Loss)
Metadata: Mood, Confidence, Why traded
```

**Auto-Computed Metrics:**
- P&L (Profit/Loss amount)
- Return % 
- Holding period (days held)
- Win/Loss outcome

**How to use:**
- After every trade, log it with reason
- Reasons: "FOMO", "Breakout", "Dividend play", "Reversal", etc.
- App tracks patterns automatically

---

## 18. 6 Behavioral Patterns Detected

**Pattern 1: Overtrading**
- **Meaning**: Trading >10/month = excessive activity
- **Cost**: Higher fees, stress, mistakes
- **Alert**: If overtrading, reduce frequency

**Pattern 2: FOMO Buying**
- **Meaning**: Buying on breakouts/rallies using keywords (fomo, momentum, breakout)
- **Cost**: Buying at peaks, FOMO trades lose 55%+ of time
- **Alert**: Historical FOMO trades success rate

**Pattern 3: Panic Selling**
- **Meaning**: Selling on red days/crashes (keywords: panic, fear, crash)
- **Cost**: Selling bottoms, wrong timing
- **Alert**: If panic pattern detected, pause before selling

**Pattern 4: Loss Aversion**
- **Meaning**: Holding losers >60 days avg (refusing to cut losses)
- **Cost**: Compounded losses, capital locked up
- **Alert**: Set strict stop losses

**Pattern 5: Disposition Effect**
- **Meaning**: Holding losers 1.5× longer than winners (backward!)
- **Cost**: Missing gains, compounding losses
- **Alert**: Sell winners faster, cut losers faster

**Pattern 6: Revenge Trading**
- **Meaning**: Re-entering same ticker within 7 days of loss
- **Cost**: Emotional decisions, repeat losses
- **Alert**: Wait 14 days after loss before re-entering

**How to use:**
```
/behavioral-insights → Behavior Score tab

See which patterns you have (if any)
Color coded:
🟢 Green = Not detected (good!)
🔴 Red = Detected (work on it)

Example:
✓ Overtrading: Not detected
✗ FOMO Buying: Detected (55% of trades)
✗ Panic Selling: Detected (20% of trades)
```

---

## 19. 4-Axis Behavior Score (0-100 each)

**Axis 1: DISCIPLINE (30% weight)**
- Measures: Win rate, profit factor, revenge trading
- **High Score**: Consistent, follows plan
- **Low Score**: Chaotic, impulsive

**Axis 2: FOMO CONTROL (25% weight)**
- Measures: FOMO buying rate, panic selling rate
- **High Score**: Calm entries, doesn't chase
- **Low Score**: Chases breakouts, FOMO driven

**Axis 3: PATIENCE (25% weight)**
- Measures: Avg holding period, long-term % of trades
- **High Score**: Holds winners, lets profit run
- **Low Score**: Scalping, closing too early

**Axis 4: LOSS AVERSION (20% weight)**
- Measures: How long holding losers, disposition effect
- **High Score**: Cuts losses quickly, proper stops
- **Low Score**: Holds losers forever, no stops

**Overall Score** = Weighted average of 4 axes

**How to use:**
```
/behavioral-insights → Behavior Score Card

See 4 colored bars (0-100 each)
Each bar shows strength/weakness area

Example:
Discipline: 75/100 (Good)
FOMO Control: 45/100 (Weak - work on this)
Patience: 82/100 (Excellent)
Loss Aversion: 35/100 (Very weak - improve stops)

OVERALL: 62/100 (Medium - room for improvement)
```

**When to use:** Monthly review, identify weaknesses to work on

---

## 20. AI Coaching Engine

**What it does:** Personalized trading advice based on YOUR patterns + psyche

**Auto-Generated Insights:**
- Risk/reward ratio analysis (are you risking too much per trade?)
- Overtrading alerts ("You traded 14 times this month")
- FOMO warnings ("Your FOMO trades fail 60% of the time")
- Panic selling detection ("You sold 3 times on red days")
- Loss aversion coaching ("Your losers stay 80 days vs winners 20 days")
- Disposition effect flagging ("You're holding winners too short, losers too long")
- Revenge trading prevention ("You re-entered INFY 4 times within 7 days")
- Win rate tracking ("Your win rate is 45%, healthy is 50%+")
- Holding period analysis ("Your avg holding is 8 days, consider longer holds")
- Losing streak coaching ("You're on a 3-trade losing streak, size down")

**How to use:**
```
/behavioral-insights → Coaching tab

See list of insights sorted by severity:
🔴 CRITICAL (Immediate action needed)
🟠 WARNING (Address soon)
🟡 INFO (Good to know)

Each insight has:
- Issue description
- Data (your stats)
- Suggestion (what to do)
```

**When to use:** Before/after trades, weekly reviews

---

## 21. Monthly Behavior Report

**What it does:** Month-over-month comparison of your trading psychology

**Report Includes:**
- Month summary
- Score change (improvement/decline from last month)
- Key metrics (trades, win rate, avg return)
- Improvements made
- Success stories (best trades)
- Biggest mistakes (learnings)

**How to use:**
```
/behavioral-insights → Monthly Report tab

See:
- "Last month: 50 trades, 48% win rate, +12% return"
- "This month: 35 trades, 55% win rate, +18% return"
- "✓ Improvements: Fewer FOMO trades, better stops"
- "✗ Still working on: Holding winners longer"
```

**When to use:** End of month reflection

---

## 22. Diary Entry Analysis (Gemini AI)

**What it does:** Analyze your journal entries to extract emotions + lessons

**Auto-Analysis:**
```
Entry Text: "Bought INFY at 1800, very confident about AI growth, 
             should reach 2500 in 2 years"

Auto-Detected:
- Sentiment: Bullish ✓ (used "confident", "growth")
- Emotions: [Confident, Excited, Optimistic]
- Conviction: 8/10 (high confidence)
- Thesis: "AI growth play, 2500 target"
```

**How to use:**
```
/behavioral-insights → (Journal section linked)

After writing entry, it auto-analyzes:
- Sentiment (Bullish/Neutral/Bearish)
- Emotions detected
- Conviction level (1-10)
- Extracted investment thesis
```

**Purpose:** Track if your emotions matched outcomes later

---

## 23. Lesson Extraction

**What it does:** Auto-extract lessons from journal entries + trade outcomes

**Lesson Types:**

**Mistakes:**
```
"Bought INFY at 1800 with high conviction,
 price fell to 1600, sold for loss"

Extracted Lesson:
"Overconfidence on INFY: Journal showed conviction 8/10
 but trade lost 11%. Issue: High confidence ≠ guaranteed"

Improvement: "Reduce conviction bias, manage position size"
```

**Success Stories:**
```
"Bought NIFTY on oversold RSI at 17000,
 held 30 days, sold at 19000 for +11%"

Extracted Lesson:
"Good technical entry, patient holding paid off.
 RSI strategy works for THIS stock/timeframe"

Improvement: "Repeat this strategy"
```

**How to use:**
```
Link journal entries to tickers when you mention them

App auto-matches:
- Entry date in journal
- Matching trade in trade log
- Outcome (win/loss)
- Extracts lesson
```

---

## 24. Peer Comparison (Simulated)

**What it does:** See how you compare to similar investors

**Comparison Metrics:**
- Return % (your return vs cohort)
- Sharpe Ratio (risk-adjusted returns)
- Win Rate (% of winning trades)
- Holding Period (avg days holding)

**Cohorts (by portfolio size):**
- < ₹1L
- ₹1L - ₹10L
- ₹10L - ₹50L
- ₹50L+

**How to use:**
```
/behavioral-insights → Peer Percentile tab

See:
- Your percentile (e.g., Top 25%)
- Your metrics vs cohort average
- Strengths (where you exceed)
- Weaknesses (where you lag)

Example:
Return: 15% (vs cohort 12%) → TOP 30% ✓
Win Rate: 45% (vs cohort 48%) → 40TH percentile
Sharpe: 0.8 (vs cohort 0.6) → TOP 35% ✓
```

**Note:** Data is simulated (single-user app), will be real in multi-user version

---

## 25. Leaderboard

**What it does:** See top performers (simulated, will be real with users)

**How to use:**
```
/behavioral-insights → Leaderboard tab

Sorted by: Return % or Sharpe Ratio
Timeframe: This Month / This Quarter / YTD / All Time

Shows:
- Rank
- Return %
- Sharpe Ratio
- Win Rate
- Portfolio Size Bucket

Optional: Opt-in to be listed (anonymized)
```

---

# COMPLIANCE & TAX

## 26. Tax Compliance Suite (Phase 26) 📋

**What it does:** Track ALL tax obligations for Indian investors

### Capital Gains Tracking
- **FIFO Matching**: Auto-matches buys to sells (first-in-first-out)
- **LTCG (Long-Term Capital Gains)**: Held >365 days
  - Tax Rate: 20% + 4% cess (after indexation)
  - Calculation: Cost basis adjusted by Cost Inflation Index (CII)
  - Example: Bought at 1000, CII adjusted to 1200, sold at 2000
    - Gain: 2000 - 1200 = 800
    - Tax: 800 × 20% = 160

- **STCG (Short-Term Capital Gains)**: Held ≤365 days
  - Tax Rate: Your income tax slab (15%, 30%, 42%, etc)
  - No indexation benefit

**How to use:**
```
Navbar → Investor Tools → Tax Compliance

Tab: "Capital Gains"
Shows:
- All sales with FIFO matched buys
- Each gain classified as LTCG or STCG
- Tax amount due
- CII adjustment details
```

### CII (Cost Inflation Index) Adjustment
- Government publishes CII every year
- Used to adjust cost basis for LTCG calculation
- Example: Buy 2020 (CII 254), Sell 2026 (CII 280)
  - Adjusted Cost = 1000 × (280/254) = 1102

### ITR Schedule 112A CSV Export
- Auto-generate CSV file for income tax filing
- Follows official ITR Schedule 112A format
- Ready to upload to e-filing portal

**How to use:**
```
/compliance → Capital Gains tab → "Download ITR 112A"
CSV auto-generated with:
- LTCG summary (total, rate, tax)
- STCG summary
- Ready for ITR filing
```

### Dividend Income Tracking
- Consolidates all dividend receipts
- TDS (Tax Deducted at Source) tracking
- TDS rate: 10% if >₹5000 dividends

**How to use:**
```
/compliance → Dividend Income tab

Shows:
- Ticker-wise dividend received
- Total dividend per FY
- TDS deducted
- Net dividend after TDS
```

### Tax-Loss Harvesting
- Identifies losing positions
- Suggests selling for tax deduction
- Calculates tax savings at STCG rate (20%)
- Wash-sale detection (no rebuy within 30 days)

**How to use:**
```
/compliance → Tax Optimization tab

Shows:
- Unrealized losses (candidates for harvesting)
- Tax savings if sold
- Severity (minor/moderate/severe loss)
- Wash-sale warnings
```

**When to use:** 
- Monthly: Track capital gains/losses
- Quarterly: Plan tax-loss harvesting
- Year-end: Prepare for ITR filing

---

# RISK MANAGEMENT

## 27. Position Sizing

**What it does:** Calculate optimal trade size based on risk tolerance

**Sizing Methods:**

**Fixed Fractional:**
- Risk 2% of portfolio per trade
- Example: ₹1L portfolio → Risk ₹2,000 max per trade

**Kelly Criterion:**
- Uses win rate + avg win/loss
- Formula: f* = (bp - q) / b
- B = win/loss ratio, p = win rate, q = loss rate
- More aggressive than fixed fractional

**Volatility-Adjusted:**
- Adjust size based on stock volatility
- High volatility stock → Smaller size
- Low volatility stock → Bigger size

**How to use:**
```
Entry Planning:
- Select stock, entry price, stop loss
- App calculates: "Risk 2% = 50 shares of INFY"
```

---

## 28. Drawdown Tracker

**What it does:** Monitor portfolio's peak-to-trough decline

**Metrics:**
- **Running Max**: Highest portfolio value reached
- **Current Drawdown**: How much below peak
- **Max Drawdown**: Worst drawdown ever
- **Recovery Path**: How long to recover

**How to use:**
```
Dashboard → Risk Metrics

See:
- Current Portfolio: ₹2,50,000
- Peak Value: ₹2,65,000 (3 months ago)
- Current Drawdown: -5.7%
- Max Drawdown: -12% (last year)
- Recovery: 45 days to recover from -12%
```

**When to use:** Risk monitoring, staying disciplined in downturns

---

## 29. VaR & CVaR (Value at Risk)

**What it does:** Statistical worst-case loss estimation

**VaR (Value at Risk):**
- "What's my worst case loss at 95% confidence?"
- Example: VaR(95%) = -₹5,000
- Meaning: 95% of days, won't lose more than ₹5,000

**CVaR (Conditional Value at Risk):**
- "If I'm in the worst 5% of days, how much do I lose?"
- Example: CVaR(95%) = -₹8,000
- More realistic for tail risk

**How to use:**
```
Dashboard → Risk Metrics

See:
- VaR(95%): -₹5,000
- CVaR(95%): -₹8,000
- Meaning: Worst case likely -₹5k, extreme case -₹8k
```

---

## 30. Stress Testing

**What it does:** Test portfolio against historical market shocks

**Scenarios:**
1. **2008 Crisis**: Equity down 50%
2. **COVID Crash**: Down 30-40%
3. **Rate Shock**: Down 15-20%
4. **Random Shock**: ±10% random move

**How to use:**
```
Dashboard → Risk Metrics → Stress Test

See:
"If 2008 happens again, portfolio: -35% (-₹87,500)"
"If COVID repeats, portfolio: -25% (-₹62,500)"
"If rates shock, portfolio: -12% (-₹30,000)"
```

---

# REAL-TIME & STREAMING

## 31. WebSocket Streaming (Phase 23)

**What it does:** Real-time price updates + alerts (LOCAL ONLY)

**Note:** Works on localhost only. Vercel doesn't support persistent WebSocket.

**Streaming Data:**
- Price updates (every 10 seconds)
- Volume changes
- Alert notifications

**How it works (locally):**
```
Custom Node.js server listens on /ws
Browser connects on page load
Price feed pushes updates every 10s
Browser receives updates in real-time
```

**Why disabled on Vercel:**
- Serverless environment (Lambda) = stateless
- Can't maintain persistent connections
- WebSocket connections close after Lambda timeout

**Fallback:** Polling (API calls every 5s) - we'll implement later

---

## 32. Alert System

**What it does:** Notify when watchlist items hit target prices

**Alert Types:**
- **Price Target**: Hit by target price
- **Volume Spike**: Volume >3x average
- **Momentum**: RSI crossing key levels
- **Technical Pattern**: Pattern confirmed

**How to set:**
```
Watchlist → Add alert
- Type: Price target
- Direction: Above/Below
- Price: ₹2,000
- Notification: Browser alert + Dashboard badge
```

---

# DASHBOARD & UI

## 33. Main Dashboard

**What it shows:**
- **Market Index**: NIFTY, SENSEX, BANKNIFTY current prices
- **Holdings Summary**: Total invested, current value, P&L
- **Watchlist**: Top movers, price targets
- **Alerts**: Unfilled price targets, volume spikes
- **News**: Market news, sector news
- **Recommendations**: Top buy/hold/sell stocks
- **Performance Chart**: Portfolio performance over time

**How to use:**
```
Open app → Lands on Dashboard
Quick overview of everything
Click any section to drill down (Holdings → Portfolio Tracker, etc)
```

---

## 34. Stock Detail Page

**What it shows:**
- **Quote**: Current price, change %, volume
- **5-Factor Breakdown**: Technical/Fundamental/Valuation/Sentiment/Risk scores
- **Recommendations**: Buy/Hold/Sell for 3 horizons
- **Chart**: Interactive candlestick with 40+ indicators
- **Statistical Forecast**: 30-day volatility cones
- **Technical Analysis**: Chart Patterns, Ichimoku, Elliott Waves, Volume Profile
- **Fundamental Data**: P/E, Dividend Yield, ROE, Margins, etc
- **News**: Recent news for stock
- **Journal Entries**: Your notes on this stock
- **Position**: If you own it, show your buy price, qty, P&L

**How to use:**
```
Search stock → /stock/INFY
See comprehensive analysis all on one page
Use 5-factor score to decide if you should buy
Check chart patterns + Elliott waves for entry timing
Use Ichimoku for trend confirmation
Use Volume Profile for support/resistance levels
Review Statistical Forecast for targets
```

---

## 35. Navigation Structure

**Navbar** has 5 main sections:

### 1. CORE
- Portfolio Tracker
- Stock Discovery
- Watchlist

### 2. INTELLIGENCE  
- Recommendations
- IPO Intelligence
- Research Notes
- News Aggregator

### 3. PORTFOLIO TOOLS
- Entry Plan
- Rebalancing
- Portfolio Strategies

### 4. RESEARCH
- Technical Indicators
- Thesis Builder
- Journal

### 5. INVESTOR TOOLS
- Investment Journal
- Dividend Intelligence
- Insider Activity
- Report Generator
- Strategy Builder
- Tax Compliance → 📋 Capital gains, ITR, Dividend, Tax optimization
- **Behavioral Insights** → 🧠 Behavior score, coaching, peer comparison, leaderboard

---

---

# QUICK REFERENCE: When to Use Each Feature

## Daily Routine:
1. **Dashboard** → See alerts + market moves
2. **Watchlist** → Any targets hit? New opportunities?
3. **Portfolio Tracker** → P&L status
4. **Chart Patterns** → Any new patterns forming?

## Before Buying:
1. **5-Factor Score** → Check all 5 angles
2. **Recommendations** → Buy signal?
3. **Entry Plan** → Where exactly to buy?
4. **Statistical Forecast** → Realistic target?
5. **Behavior Coach** → Am I in the right mental state?
6. **Behavior Guards** → Any warnings? (FOMO, overtrading, etc)
7. **Pre-Trade Check** → Risk assessment

## While Holding:
1. **Chart Patterns** → Exit pattern forming?
2. **Ichimoku** → Death cross? Trend breaking?
3. **Drawdown Tracker** → How deep is it?
4. **Behavior Tracker** → Log the trade
5. **Journal** → Write why you bought, thesis

## After Selling:
1. **Behavior Tracker** → Log outcome
2. **Lessons Learned** → Extract lessons
3. **Monthly Report** → See improvement
4. **Tax Compliance** → Track capital gain

## End of Month:
1. **Behavioral Report** → Month over month
2. **Peer Comparison** → How am I doing vs peers?
3. **Coaching Insights** → What to improve?

## Year-End:
1. **Capital Gains Report** → For tax filing
2. **ITR Schedule 112A** → Download CSV
3. **Dividend Report** → Consolidate dividends
4. **Tax Harvesting** → Any loss harvesting opportunities?

---

---

# FILE LOCATIONS (For Developers)

```
Core Features:
/app/stock/[symbol]/page.tsx          → Stock detail page
/app/portfolio-tracking/page.tsx       → Holdings
/app/discover/page.tsx                 → Stock screener
/app/recommendations/page.tsx          → Buy/Hold/Sell

Intelligence:
/lib/scoring/five-factor.ts            → 5-factor scoring
/app/stock/[symbol]/StatisticalForecast.tsx → Forecasts
/app/ipo/page.tsx                      → IPO tracking

Technical Analysis:
/components/PriceChart.tsx             → Chart component
/lib/patterns/pattern-detector.ts      → Chart patterns
/lib/indicators/ichimoku.ts            → Ichimoku cloud
/lib/patterns/elliott-waves.ts         → Elliott waves
/lib/patterns/volume-profile.ts        → Volume profile
/app/stock/[symbol]/ChartPatterns.tsx  → UI component

Behavioral:
/lib/behavioral/behavior-tracker.ts    → Trade logging
/lib/behavioral/coaching-engine.ts     → Coaching
/lib/behavioral/behavior-guards.ts     → Pre-trade checks
/lib/behavioral/diary-analysis.ts      → Journal analysis
/lib/social/peer-comparison.ts         → Peer stats
/app/behavioral-insights/page.tsx      → Dashboard

Compliance:
/lib/compliance/capital-gains.ts       → Cap gains calc
/lib/compliance/cost-inflation-index.ts→ CII adjustment
/lib/compliance/itr-annexure.ts        → ITR export
/lib/compliance/tax-harvesting.ts      → Loss harvesting
/app/compliance/page.tsx               → Tax dashboard

Risk:
/lib/risk-management/position-sizing.ts
/lib/risk-management/drawdown-tracker.ts
/lib/risk-management/var-cvar.ts
```

---

**End of Guide**

Generated: 2026-08-02 | Features: 65 | Confidence: ⭐⭐⭐⭐⭐
