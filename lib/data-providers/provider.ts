import type {
  Quote,
  OHLCVBar,
  Candle,
  Fundamentals,
  Financials,
  CalendarEvents,
  SearchResult,
  CryptoQuote,
  Scenario,
} from "./types";

export interface MarketDataProvider {
  readonly name: string;

  getQuote(symbol: string): Promise<Quote>;
  getHistory(symbol: string): Promise<number[]>;
  getHistoryOHLCV(symbol: string, range?: string): Promise<OHLCVBar[]>;
  getOHLC(symbol: string, range: string): Promise<Candle[]>;
  getFundamentals(symbol: string): Promise<Fundamentals>;
  getFinancials(symbol: string): Promise<Financials>;
  getCalendar(symbol: string): Promise<CalendarEvents>;
  searchSymbols(query: string): Promise<SearchResult[]>;
  getCrypto(symbol: string): Promise<CryptoQuote>;
  analyzeScenario(closes: number[], hasEvent?: boolean): Scenario;
  resolveSymbol(symbol: string): string;
}
