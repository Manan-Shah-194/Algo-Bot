import type { StockSignal } from "./scanner";

export interface SectorPrediction {
  sector: string;
  direction: "bullish" | "bearish" | "neutral";
  momentum_score: number; // -100 to +100 (positive = expected rise, negative = expected fall)
  activity_score: number; // 0 to 100 (expected movement intensity tomorrow)
  avg_change_pct: number;
  avg_close_strength: number;
  advancing: number;
  declining: number;
  stock_count: number;
  top_movers: { symbol: string; change_pct: number; score: number }[];
  expected_move_bias: string;
  reasons: string[];
}

export const SECTOR_STOCK_MAP: Record<string, string[]> = {
  "IT": [
    "TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM", "COFORGE", "PERSISTENT",
    "MPHASIS", "LTTS", "TATAELXSI", "KPITTECH", "CYIENT", "HAPPSTMNDS", "MASTEK",
    "LATENTVIEW", "ECLERX", "ROUTE", "OFSS", "INTENTECH",
  ],
  "Banking": [
    "HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "INDUSINDBK",
    "BANKBARODA", "PNB", "CANBK", "FEDERALBNK", "IDFCFIRSTB", "BANDHANBNK",
    "AUBANK", "RBLBANK", "CENTRALBK", "INDIANB", "EQUITASBNK", "MAHABANK", "UCOBANK",
  ],
  "Finance & NBFC": [
    "BAJFINANCE", "BAJAJFINSV", "JIOFIN", "CHOLAFIN", "SHRIRAMFIN", "MUTHOOTFIN",
    "PFC", "RECLTD", "LICHSGFIN", "CANFINHOME", "M&MFIN", "MANAPPURAM", "SBICARD",
    "SBILIFE", "HDFCLIFE", "ICICIGI", "ICICIPRULI", "LICI", "NIACL", "ABCAPITAL",
    "MOTILALOFS", "ANGELONE", "BSE", "CDSL", "MCX", "AAVAS", "APTUS", "FIVESTAR",
    "PNBHOUSING", "HUDCO", "IRFC", "ISEC", "IIFL", "ANANDRATHI",
  ],
  "Pharma & Healthcare": [
    "SUNPHARMA", "CIPLA", "DRREDDY", "DIVISLAB", "LUPIN", "BIOCON", "TORNTPHARM",
    "ZYDUSLIFE", "AUROPHARMA", "ALKEM", "GLENMARK", "LAURUSLABS", "NATCOPHARM",
    "JBCHEPHARM", "ERIS", "GLAXO", "FDC", "POLYMED", "APOLLOHOSP", "MAXHEALTH",
    "FORTIS", "MEDANTA", "LALPATHLAB", "METROPOLIS", "SYNGENE", "SUVENPHAR", "PPLPHARMA",
  ],
  "Auto & EV": [
    "MARUTI", "TATAMOTORS", "M&M", "BAJAJ-AUTO", "EICHERMOT", "HEROMOTOCO",
    "ASHOKLEY", "ESCORTS", "BHARATFORG", "BALKRISIND", "SONACOMS", "ENDURANCE",
    "EXIDEIND", "TIINDIA", "ATHERENERG", "ROLEXRINGS", "SCHAEFFLER", "OLECTRA",
  ],
  "Metals & Mining": [
    "TATASTEEL", "JSWSTEEL", "HINDALCO", "VEDL", "SAIL", "JINDALSTEL",
    "NATIONALUM", "NMDC", "COALINDIA", "HINDCOPPER", "RATNAMANI", "SHYAMMETL",
    "WELCORP", "MAHSEAMLES", "APLAPOLLO", "MIDHANI",
  ],
  "Energy & Power": [
    "RELIANCE", "ONGC", "BPCL", "IOC", "GAIL", "NTPC", "POWERGRID", "TATAPOWER",
    "JSWENERGY", "NHPC", "SJVN", "NLCINDIA", "CESC", "IGL", "MGL", "GUJGASLTD",
    "GSPL", "PETRONET", "CASTROLIND", "GESHIP",
  ],
  "Infra, Defence & Capital Goods": [
    "LT", "ADANIPORTS", "ADANIENT", "HAL", "BEL", "BHEL", "SIEMENS", "ABB",
    "CGPOWER", "CUMMINSIND", "THERMAX", "TRITURBINE", "COCHINSHIP", "MAZDOCK",
    "GRSE", "IRCON", "RITES", "KALPATPOWR", "KEI", "KSB", "POLYCAB", "GMRINFRA",
    "ELGIEQUIP", "CARBORUNIV", "GRINDWELL", "TIMKEN",
  ],
  "Cement & Realty": [
    "ULTRACEMCO", "GRASIM", "AMBUJACEM", "ACC", "SHREECEM", "DALBHARAT",
    "JKCEMENT", "RAMCOCEM", "PRSMJOHNSN", "DLF", "OBEROIRLTY", "PRESTIGE",
    "BRIGADE", "PHOENIX", "MAHLIFE",
  ],
  "FMCG & Consumer": [
    "HINDUNILVR", "ITC", "NESTLEIND", "BRITANNIA", "TATACONSUM", "COLPAL",
    "MARICO", "GODREJCP", "DABUR", "EMAMILTD", "BIKAJI", "HATSUN", "RADICO",
    "MCDOWELL-N", "TITAN", "ASIANPAINT", "BERGEPAINT", "PIDILITIND", "HAVELLS",
    "CROMPTON", "DIXON", "BLUESTARCO", "VOLTAS", "VGUARD", "TRENT", "ZOMATO",
    "JUBLFOOD", "DEVYANI", "SAPPHIRE", "INDHOTEL", "CHALET", "PVRINOX",
    "PAGEIND", "BATAINDIA", "CAMPUS", "RELAXO", "ABFRL", "KALYANKJIL",
    "VAIBHAVGBL", "GOCOLORS", "DMART", "DELHIVERY", "IRCTC", "JUSTDIAL", "INDIAMART",
  ],
  "Chemicals & Agri": [
    "SRF", "PIIND", "UPL", "AARTIIND", "DEEPAKNTR", "NAVINFLUOR", "TATACHEM",
    "CHAMBLFERT", "COROMANDEL", "GNFC", "ATUL", "BASF", "BALAMINES", "BAYERCROP",
    "CLEAN", "FINEORG", "GALAXYSURF", "GUJALKALI", "LXCHEM", "SUMICHEM", "ROSSTECH",
  ],
  "Telecom & Media": [
    "BHARTIARTL", "IDEA", "TATACOMM", "SUNTV",
  ],
};

const SYMBOL_TO_SECTOR = new Map<string, string>();
for (const [sector, symbols] of Object.entries(SECTOR_STOCK_MAP)) {
  for (const sym of symbols) {
    if (!SYMBOL_TO_SECTOR.has(sym)) {
      SYMBOL_TO_SECTOR.set(sym, sector);
    }
  }
}

export function getStockSector(symbol: string): string | null {
  return SYMBOL_TO_SECTOR.get(symbol.trim().toUpperCase()) ?? null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Aggregate scanned stock signals into next-day sector momentum & movement outlooks.
 * Combines breadth, closing strength (carryover into next day), daily change,
 * multi-factor scores, volume participation, and news sentiment.
 */
export function computeSectorOutlooks(signals: StockSignal[]): SectorPrediction[] {
  const buckets = new Map<string, StockSignal[]>();
  for (const sig of signals) {
    const sector = getStockSector(sig.symbol);
    if (!sector) continue;
    const list = buckets.get(sector);
    if (list) list.push(sig);
    else buckets.set(sector, [sig]);
  }

  const out: SectorPrediction[] = [];

  for (const [sector, list] of buckets.entries()) {
    if (list.length < 2) continue;

    const n = list.length;
    const advancing = list.filter(s => s.changePct > 0).length;
    const declining = list.filter(s => s.changePct < 0).length;
    const avgChange = list.reduce((sum, s) => sum + s.changePct, 0) / n;
    const avgCloseStrength = list.reduce((sum, s) => sum + s.closeStrength, 0) / n;
    const avgScore = list.reduce((sum, s) => sum + s.totalScore, 0) / n;
    const avgVolSurge = list.reduce((sum, s) => sum + Math.min(4, s.volumeSurge || 1), 0) / n;

    // Positive/negative news signals present in this sector
    const newsSignals = list.filter(s => s.newsSentiment && s.newsSentiment.count > 0);
    const avgNews = newsSignals.length > 0
      ? newsSignals.reduce((sum, s) => sum + (s.newsSentiment!.avgScore - 50), 0) / newsSignals.length
      : 0;

    // Breadth bias (-1 to +1)
    const breadthBias = (advancing - declining) / n;
    // Close strength bias (-1 to +1, >50 means closing near highs)
    const closeBias = (avgCloseStrength - 50) / 50;

    // Next-day directional momentum score (-100 to +100)
    const rawMomentum =
      breadthBias * 30 +
      closeBias * 25 +
      Math.max(-25, Math.min(25, avgChange * 8)) +
      Math.max(-20, Math.min(20, avgScore * 0.5)) +
      Math.max(-10, Math.min(10, avgNews * 0.4));
    const momentumScore = Math.max(-100, Math.min(100, Math.round(rawMomentum)));

    // Activity/movement score (0 to 100): high absolute change, strong close/open extremes, volume surge
    const avgAbsChange = list.reduce((sum, s) => sum + Math.abs(s.changePct), 0) / n;
    const strongMoves = list.filter(s => Math.abs(s.changePct) >= 2).length / n;
    const rawActivity =
      Math.min(45, avgAbsChange * 14) +
      Math.min(25, Math.max(0, avgVolSurge - 0.8) * 18) +
      Math.min(20, strongMoves * 45) +
      Math.min(10, Math.abs(closeBias) * 10);
    const activityScore = Math.max(0, Math.min(100, Math.round(rawActivity)));

    const direction: SectorPrediction["direction"] =
      momentumScore >= 18 ? "bullish" : momentumScore <= -18 ? "bearish" : "neutral";

    const reasons: string[] = [];
    reasons.push(`${advancing}/${n} stocks advancing (${Math.round((advancing / n) * 100)}% breadth)`);
    if (avgCloseStrength >= 65) reasons.push(`Strong closes (${Math.round(avgCloseStrength)}/100 avg close strength)`);
    else if (avgCloseStrength <= 35) reasons.push(`Weak closes (${Math.round(avgCloseStrength)}/100 avg close strength)`);
    if (avgVolSurge >= 1.3) reasons.push(`${avgVolSurge.toFixed(1)}x 20D volume activity`);
    if (newsSignals.length > 0 && Math.abs(avgNews) >= 8) {
      reasons.push(avgNews > 0 ? "Positive sector news flow" : "Negative sector news headwinds");
    }

    const expected_move_bias =
      direction === "bullish"
        ? momentumScore >= 40
          ? "Strong upside continuation expected tomorrow"
          : "Positive bias — buyers in control into close"
        : direction === "bearish"
          ? momentumScore <= -40
            ? "Heavy selling pressure — weakness may continue"
            : "Bearish drift — sellers dominated into close"
          : activityScore >= 45
            ? "High two-way volatility / stock-specific moves"
            : "Range-bound / mixed sector action";

    const topMovers = [...list]
      .sort((a, b) =>
        direction === "bearish"
          ? a.changePct - b.changePct
          : b.totalScore - a.totalScore || b.changePct - a.changePct
      )
      .slice(0, 3)
      .map(s => ({
        symbol: s.symbol,
        change_pct: round2(s.changePct),
        score: Math.round(s.totalScore),
      }));

    out.push({
      sector,
      direction,
      momentum_score: momentumScore,
      activity_score: activityScore,
      avg_change_pct: round2(avgChange),
      avg_close_strength: round1(avgCloseStrength),
      advancing,
      declining,
      stock_count: n,
      top_movers: topMovers,
      expected_move_bias,
      reasons,
    });
  }

  // Sort primarily by upside momentum + movement activity so rising sectors appear first
  return out.sort((a, b) => b.momentum_score - a.momentum_score || b.activity_score - a.activity_score);
}
