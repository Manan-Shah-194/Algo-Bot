export type { MarketDataProvider } from "./provider";
export {
  type Quote,
  type OHLCVBar,
  type Candle,
  type Fundamentals,
  type Financials,
  type CalendarEvents,
  type SearchResult,
  type CryptoQuote,
  type Scenario,
  type StatementRow,
  type Statement,
  OHLC_RANGES,
} from "./types";
export { YahooProvider } from "./yahoo-provider";

// Alpha Vantage supplementary data (additive — does not replace Yahoo)
export {
  type CompanyOverview,
  type EarningsResult,
  type AnnualEarning,
  type QuarterlyEarning,
  type EconomicIndicator,
  getCompanyOverview,
  getEarnings,
  getEconomicIndicator,
  getGlobalQuote,
  getDailyOHLCV,
  overviewToFundamentals,
  isAlphaVantageConfigured,
} from "./alpha-provider";

// Normalized models (provider-agnostic)
export {
  type DataSource,
  type DataMeta,
  type NormalizedQuote,
  type NormalizedOHLCVBar,
  type NormalizedCandle,
  type NormalizedFundamentals,
  type NormalizedFinancials,
  type NormalizedCompanyOverview,
  type NormalizedEarnings,
  type NormalizedSearchResult,
  type NormalizedCalendar,
  type NormalizedCryptoQuote,
  type NormalizedScenario,
  type NormalizedStatementRow,
  type NormalizedStatement,
  type NormalizedQuarterlyEarning,
  type NormalizedAnnualEarning,
} from "./models";

// Normalizer functions
export {
  normalizeQuote,
  normalizeOHLCVBar,
  normalizeOHLCVBars,
  normalizeCandle,
  normalizeCandles,
  normalizeYahooFundamentals,
  normalizeAlphaFundamentals,
  mergeFundamentals,
  normalizeFinancials,
  normalizeYahooCompanyOverview,
  normalizeAlphaCompanyOverview,
  mergeCompanyOverview,
  normalizeEarnings,
  normalizeSearchResult,
  normalizeSearchResults,
  normalizeCalendar,
  normalizeCryptoQuote,
  normalizeScenario,
  toQuote,
  toFundamentals,
  toSearchResult,
} from "./normalizers";

import { YahooProvider } from "./yahoo-provider";
import type { MarketDataProvider } from "./provider";

let _provider: MarketDataProvider = new YahooProvider();

export function getProvider(): MarketDataProvider {
  return _provider;
}

export function setProvider(provider: MarketDataProvider): void {
  _provider = provider;
}
