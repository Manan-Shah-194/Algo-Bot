import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { isValidStock } from "../lib/universe";
import {
  normalizeNSEUrl,
  getNSECircuitGroup,
  isNSECircuitOpen,
  resetNSECircuitForTests,
} from "../lib/next-day-picks/nse-data";
import {
  normalizeInsiderSymbol,
  relativePctChange,
  resolveFilingPeriod,
  buildInstitutionalSignalFromQuarters,
  analyzeInsiderActivity,
} from "../lib/insider-activity";

const ROOT = path.resolve(__dirname, "..");

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Phase 4 consolidated navigation & redirects", () => {
  const redirectCases: [string, string][] = [
    ["app/chat/page.tsx", 'redirect("/ai-assistant?tab=chat")'],
    ["app/copilot/page.tsx", 'redirect("/ai-assistant?tab=copilot")'],
    ["app/multi-agent/page.tsx", 'redirect("/ai-assistant?tab=multi-agent")'],
    ["app/holdings/page.tsx", 'redirect("/portfolio-tracking")'],
    ["app/analytics/page.tsx", 'redirect("/portfolio-tracking?tab=analytics")'],
    ["app/portfolio-review/page.tsx", 'redirect("/exit-planning?tab=review")'],
    ["app/discover/page.tsx", 'redirect("/screener?tab=discovery")'],
    ["app/opportunities/page.tsx", 'redirect("/screener?tab=opportunities")'],
    ["app/ma-scanner/page.tsx", 'redirect("/screener?tab=ma-scanner")'],
    ["app/strategy-builder/page.tsx", 'redirect("/screener?tab=strategies")'],
  ];

  it.each(redirectCases)("redirects %s cleanly", (file, expectedCall) => {
    const src = read(file);
    expect(src).toContain(expectedCall);
  });

  it("declutters Navbar to a focused trading desk without duplicate or clutter routes", () => {
    const nav = read("components/Navbar.tsx");
    const removed = [
      '"/research-notebook"',
      '"/knowledge-base"',
      '"/reports"',
      '"/behavioral-insights"',
      '"/forecast"',
      '"/risk-simulator"',
      '"/correlation"',
      '"/recommendations"',
      '"/explain"',
      '"/economic"',
      '"/dividends"',
      '"/discover"',
      '"/opportunities"',
      '"/ma-scanner"',
      '"/strategy-builder"',
      '"/analytics"',
      '"/portfolio-review"',
      '"/multi-agent"',
    ];
    for (const r of removed) {
      expect(nav).not.toContain(r);
    }
    expect(nav).toContain('"/portfolio-tracking"');
    expect(nav).toContain('"/screener"');
    expect(nav).toContain('"/next-day-picks"');
    expect(nav).toContain('"/ai-assistant"');
    expect(nav).toContain('"/exit-planning"');
    expect(nav).toContain('"/sector-rotation"');
    expect(nav).toContain('"/index-weight"');
    expect(nav).toContain('"/risk-management"');
    expect(nav).toContain('"/backtesting"');
    expect(nav).toContain('"/ipo"');
    expect(nav).toContain('"/insider"');
    expect(nav).toContain('"/earnings"');
    expect(nav).toContain('"/compliance"');
    expect(nav).toContain('"/journal"');
  });

  it("removed useless standalone UI pages from app/", () => {
    const removedPages = [
      "app/forecast/page.tsx",
      "app/behavioral-insights/page.tsx",
      "app/research-notebook/page.tsx",
      "app/knowledge-base/page.tsx",
      "app/research/page.tsx",
      "app/reports/page.tsx",
      "app/risk-simulator/page.tsx",
      "app/correlation/page.tsx",
      "app/recommendations/page.tsx",
      "app/explain/page.tsx",
      "app/economic/page.tsx",
      "app/dividends/page.tsx",
    ];
    for (const rel of removedPages) {
      expect(fs.existsSync(path.join(ROOT, rel))).toBe(false);
    }
  });

  it("wraps useSearchParams hub pages in Suspense boundaries", () => {
    for (const hub of [
      "app/ai-assistant/page.tsx",
      "app/portfolio-tracking/page.tsx",
      "app/exit-planning/page.tsx",
      "app/screener/page.tsx",
    ]) {
      const src = read(hub);
      expect(src).toContain("<Suspense");
      expect(src).toContain("useSearchParams");
    }
  });

  it("wires locked picks read-only endpoint for Home Action Center", () => {
    const api = read("app/api/next-day-picks/route.ts");
    expect(api).toContain('mode === "locked"');
    expect(api).toContain("getLockedAINextDayPicks");

    const home = read("app/page.tsx");
    expect(home).toContain("/api/next-day-picks?mode=locked");
    expect(home).toContain("Portfolio Today");
    expect(home).toContain("useScanContext");
  });

  it("covers broad buy signals, next-day picks, and user-scoped alerts in notifications", () => {
    const notifyRoute = read("app/api/notify/check/route.ts");
    expect(notifyRoute).toContain("evaluateUserNotifications");

    const evaluator = read("lib/notify-evaluator.ts");
    expect(evaluator).toContain("getLockedReport");
    expect(evaluator).toContain("FROM rec_history");
    expect(evaluator).toContain("watchlistOnly.slice(0, 30)");
    expect(evaluator).toContain('type: "buy_signal"');

    const alertsLib = read("lib/alerts.ts");
    expect(alertsLib).toContain("WHERE user_id = ? OR (user_id IS NULL AND ticker IN");

    const monitor = read("components/NotificationMonitor.tsx");
    expect(monitor).toContain('n.type === "buy_signal"');
    expect(monitor).toContain("TRIGGER_NOTIFY_CHECK_EVENT");

    // Never fire stock buy/sell alerts on indices like NIFTY or BANKNIFTY
    expect(isValidStock("NIFTY")).toBe(false);
    expect(isValidStock("BANKNIFTY")).toBe(false);
    expect(isValidStock("SENSEX")).toBe(false);
    expect(isValidStock("RELIANCE")).toBe(true);
    expect(evaluator).toContain("isValidStock");
  });

  it("locks All-NSE (2000+) at 7 PM IST and preserves latest locked report between 15:35 and 19:00", () => {
    const scheduler = read("lib/next-day-picks/scheduler.ts");
    expect(scheduler).toContain('"all_nse"');
    const cron = read("app/api/cron/next-day-picks/route.ts");
    expect(cron).toContain('"all_nse"');
    const aiPicks = read("lib/next-day-picks/ai-picks.ts");
    expect(aiPicks).toContain("inPostCloseWaitWindow");
    expect(aiPicks).toContain("getLatestLockedReport");
    expect(aiPicks).toContain("isFinalizedAfter7PM");
    expect(aiPicks).toContain("stalePre7PM");
    const ui = read("app/next-day-picks/page.tsx");
    expect(ui).toContain("pending_next_scan_note");
    expect(ui).toContain('useState<ScanScope>("all_nse")');
    const indexWeight = read("lib/index-weight.ts");
    expect(indexWeight).toContain('getLockedAINextDayPicks("all_nse")');
    expect(indexWeight).not.toContain('generateAINextDayPicks("liquid")');
  });

  it("normalizes NSE .com -> .in and isolates institutional/corporate circuits from market_data timeouts", () => {
    expect(normalizeNSEUrl("https://www.nseindia.com/api/fiidiiTradeReact"))
      .toBe("https://www.nseindia.in/api/fiidiiTradeReact");
    expect(normalizeNSEUrl("https://nsearchives.nseindia.com/corporate/xbrl/test.xml"))
      .toBe("https://nsearchives.nseindia.in/corporate/xbrl/test.xml");

    expect(getNSECircuitGroup("https://www.nseindia.in/api/fiidiiTradeReact")).toBe("institutional");
    expect(getNSECircuitGroup("https://www.nseindia.in/api/snapshot-capital-market-largedeal")).toBe("institutional");
    expect(getNSECircuitGroup("https://www.nseindia.in/api/corporate-share-holdings-master?symbol=TCS")).toBe("corporate");
    expect(getNSECircuitGroup("https://www.nseindia.in/api/market-data-pre-open?key=ALL")).toBe("market_data");

    resetNSECircuitForTests();
    expect(isNSECircuitOpen("institutional")).toBe(false);
    expect(isNSECircuitOpen("corporate")).toBe(false);
    expect(isNSECircuitOpen("market_data")).toBe(false);
  });

  it("computes QoQ pp + relative % institutional change and handles suffix/index normalization", async () => {
    expect(normalizeInsiderSymbol("reliance.ns")).toBe("RELIANCE");
    expect(normalizeInsiderSymbol("NSE.BO")).toBe("NSE");
    expect(relativePctChange(12, 10)).toBe(20);
    expect(relativePctChange(8, 10)).toBe(-20);
    expect(relativePctChange(5, 0)).toBeNull();

    const accSignal = buildInstitutionalSignalFromQuarters("TCS", [
      { quarter_end: "2026-09-30", quarter_label: "Sep 2026", filing_date: null, submission_date: null, source_url: null, promoter_pct: 71.7, fii_pct: 14.0, dii_pct: 11.0, public_pct: 3.3, pledge_pct: null },
      { quarter_end: "2026-06-30", quarter_label: "Jun 2026", filing_date: null, submission_date: null, source_url: null, promoter_pct: 71.7, fii_pct: 12.0, dii_pct: 10.0, public_pct: 6.3, pledge_pct: null },
    ]);
    expect(accSignal).not.toBeNull();
    expect(accSignal!.fii_change_qoq).toBe(2);
    expect(accSignal!.fii_rel_change_qoq).toBe(16.7);
    expect(accSignal!.dii_change_qoq).toBe(1);
    expect(accSignal!.dii_rel_change_qoq).toBe(10);
    expect(accSignal!.stance).toBe("accumulating");
    expect(accSignal!.institutional_score).toBeGreaterThan(70);

    const distSignal = buildInstitutionalSignalFromQuarters("ABC", [
      { quarter_end: "2026-09-30", quarter_label: "Sep 2026", filing_date: null, submission_date: null, source_url: null, promoter_pct: 50, fii_pct: 8.0, dii_pct: 7.0, public_pct: 35, pledge_pct: null },
      { quarter_end: "2026-06-30", quarter_label: "Jun 2026", filing_date: null, submission_date: null, source_url: null, promoter_pct: 50, fii_pct: 10.0, dii_pct: 9.0, public_pct: 31, pledge_pct: null },
    ]);
    expect(distSignal!.stance).toBe("distributing");
    expect(distSignal!.institutional_score).toBeLessThan(30);

    const invalidAnalysis = await analyzeInsiderActivity("NSE.BO");
    expect(invalidAnalysis.quarterly_shareholding).toEqual([]);
    expect(invalidAnalysis.ai_summary).toContain("NSE-listed");

    const insiderPage = read("app/insider/page.tsx");
    expect(insiderPage).toContain("fii_change_qoq");
    expect(insiderPage).toContain("fii_rel_change_qoq");
    expect(insiderPage).toContain("calcQoq");
    expect(insiderPage).toContain("% stake");

    // Off-cycle mid-quarter filings (e.g. 20 Nov 2026) must NOT snap forward to future 31 Dec 2026
    const nowDec9 = new Date("2026-12-09T11:00:00Z").getTime();
    const offCycle = resolveFilingPeriod(new Date("2026-11-20T00:00:00Z"), nowDec9);
    expect(offCycle.isStandardQuarter).toBe(false);
    expect(offCycle.quarterEnd).toBe("2026-11-20");

    const stdSept = resolveFilingPeriod(new Date("2026-09-30T00:00:00Z"), nowDec9);
    expect(stdSept.isStandardQuarter).toBe(true);
    expect(stdSept.quarterEnd).toBe("2026-09-30");

    // Ensure /api/insider?ticker=CGPOWER routes to analyzeInsiderActivity, not mode="market"
    const insiderRoute = read("app/api/insider/route.ts");
    const tickerIdx = insiderRoute.indexOf("if (ticker)");
    const marketIdx = insiderRoute.indexOf('mode === "market"');
    expect(tickerIdx).toBeGreaterThan(-1);
    expect(marketIdx).toBeGreaterThan(tickerIdx);
  });

  it("provides add and remove from watchlist across watchlist-manager, watchlist, and stock page", () => {
    const wlManager = read("app/watchlist-manager/page.tsx");
    expect(wlManager).toContain('method: "DELETE"');
    expect(wlManager).toContain("Remove from Watchlist");

    const wlPage = read("app/watchlist/page.tsx");
    expect(wlPage).toContain('method: "DELETE"');
    expect(wlPage).toContain("Remove from Watchlist");

    const stockPage = read("app/stock/[symbol]/page.tsx");
    expect(stockPage).toContain("Remove from Watchlist");
    expect(stockPage).toContain("inWatchlist");
  });
});
