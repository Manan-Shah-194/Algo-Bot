import type { MarketDataProvider } from "./provider";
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
import {
  fetchQuote as yQuote,
  fetchHistory as yHistory,
  fetchHistoryOHLCV as yHistoryOHLCV,
  fetchCrypto as yCrypto,
  analyzeScenario as yScenario,
  resolveYahoo,
} from "../markets";
import {
  fetchFundamentals as yFundamentals,
  fetchFinancials as yFinancials,
  fetchCalendar as yCalendar,
  fetchOHLC as yOHLC,
  searchSymbols as ySearch,
} from "../yahoo";

export class YahooProvider implements MarketDataProvider {
  readonly name = "yahoo";

  getQuote(symbol: string): Promise<Quote> {
    return yQuote(symbol);
  }

  getHistory(symbol: string): Promise<number[]> {
    return yHistory(symbol);
  }

  getHistoryOHLCV(symbol: string, range?: string): Promise<OHLCVBar[]> {
    return yHistoryOHLCV(symbol, range);
  }

  getOHLC(symbol: string, range: string): Promise<Candle[]> {
    return yOHLC(symbol, range);
  }

  getFundamentals(symbol: string): Promise<Fundamentals> {
    return yFundamentals(symbol);
  }

  getFinancials(symbol: string): Promise<Financials> {
    return yFinancials(symbol);
  }

  getCalendar(symbol: string): Promise<CalendarEvents> {
    return yCalendar(symbol);
  }

  searchSymbols(query: string): Promise<SearchResult[]> {
    return ySearch(query);
  }

  getCrypto(symbol: string): Promise<CryptoQuote> {
    return yCrypto(symbol);
  }

  analyzeScenario(closes: number[], hasEvent?: boolean): Scenario {
    return yScenario(closes, hasEvent);
  }

  resolveSymbol(symbol: string): string {
    return resolveYahoo(symbol);
  }
}
