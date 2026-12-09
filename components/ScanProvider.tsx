"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useRef, useState, useCallback } from "react";
import { emitAppNotification } from "./NotificationMonitor";

export type ScanUniverse =
  | "fno"
  | "nifty50"
  | "nifty_next50"
  | "midcap100"
  | "smallcap100"
  | "banknifty"
  | "bse_sensex"
  | "bse100"
  | "all_bse"
  | "watchlist"
  | "holdings"
  | "all_nse";

export interface SwingScanResult {
  ticker: string;
  current_price: number;
  setup_score: number;
  category: "breakout" | "pullback" | "reversal" | "watch";
  direction: "long" | "watch";
  status: "confirmed" | "forming" | "not_ready";
  trend: "uptrend" | "downtrend" | "sideways";
  trend_confidence: number;
  entry_low: number;
  entry_high: number;
  stop_loss: number;
  target: number;
  risk_reward: number;
  support: number | null;
  resistance: number | null;
  confirmations: string[];
  warnings: string[];
  reasons: string[];
  patterns?: string[];
  news_sentiment?: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    count: number;
    topHeadline: string | null;
  } | null;
  market_regime?: string | null;
  indicators: {
    sma20: number | null;
    sma50: number | null;
    sma200: number | null;
    rsi14: number | null;
    volume_ratio: number | null;
    atr_percent: number | null;
  };
}

export interface ShortCandidate {
  ticker: string;
  ltp: number;
  change_pct: number;
  short_score: number;
  urgency: "FLASH_SHORT" | "SHORT_CANDIDATE" | "WATCH_FOR_SHORT" | "NOT_RECOMMENDED";
  is_fno: boolean;
  setup_type: "breakdown" | "resistance_rejection" | "trend_continuation" | "overbought_reversal" | "watch";
  signals: { signal: string; type: "bearish" | "neutral" | "warning"; detail: string; weight: number }[];
  warnings?: string[];
  patterns?: string[];
  news_sentiment?: {
    label: "positive" | "negative" | "neutral";
    avgScore: number;
    count: number;
    topHeadline: string | null;
  } | null;
  key_levels: {
    resistance: number | null;
    support: number | null;
    stop_loss: number | null;
    target: number | null;
  };
  risk_reward: number | null;
  volume_ratio: number | null;
  summary: string;
}

export interface MarketRegimeInfo {
  regime: string;
  confidence: number;
  volatility_state?: string;
}

interface ScanProgress {
  scanned: number;
  total: number;
  failed: number;
}

interface SwingState {
  universe: ScanUniverse;
  scanning: boolean;
  progress: ScanProgress;
  results: SwingScanResult[];
  regime: MarketRegimeInfo | null;
  error: string | null;
  scannedAt: string | null;
}

interface ShortState {
  universe: ScanUniverse;
  fnoOnly: boolean;
  scanning: boolean;
  progress: ScanProgress;
  candidates: ShortCandidate[];
  regime: MarketRegimeInfo | null;
  error: string | null;
  scannedAt: string | null;
}

interface ScanContextValue {
  swing: SwingState;
  setSwingUniverse: (u: ScanUniverse) => void;
  startSwingScan: (u?: ScanUniverse) => Promise<void>;
  stopSwingScan: () => void;

  short: ShortState;
  setShortUniverse: (u: ScanUniverse) => void;
  setShortFnoOnly: (v: boolean) => void;
  startShortScan: (u?: ScanUniverse, fnoOnly?: boolean) => Promise<void>;
  stopShortScan: () => void;
}

const ScanContext = createContext<ScanContextValue | null>(null);

export function useScanContext(): ScanContextValue {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error("useScanContext must be used inside ScanProvider");
  return ctx;
}

export default function ScanProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // ── Swing Scan State ────────────────────────────────────────────────
  const [swing, setSwing] = useState<SwingState>({
    universe: "nifty50",
    scanning: false,
    progress: { scanned: 0, total: 0, failed: 0 },
    results: [],
    regime: null,
    error: null,
    scannedAt: null,
  });
  const swingRun = useRef(0);
  const swingController = useRef<AbortController | null>(null);

  const setSwingUniverse = useCallback((u: ScanUniverse) => {
    setSwing(prev => ({ ...prev, universe: u }));
  }, []);

  const stopSwingScan = useCallback(() => {
    swingRun.current += 1;
    swingController.current?.abort();
    swingController.current = null;
    setSwing(prev => ({ ...prev, scanning: false }));
  }, []);

  const startSwingScan = useCallback(async (overrideUniverse?: ScanUniverse) => {
    swingController.current?.abort();
    const controller = new AbortController();
    swingController.current = controller;
    const runId = ++swingRun.current;
    const targetUniverse = overrideUniverse ?? swing.universe;

    setSwing(prev => ({
      ...prev,
      universe: targetUniverse,
      scanning: true,
      error: null,
      results: [],
      regime: null,
      progress: { scanned: 0, total: 0, failed: 0 },
    }));

    let offset = 0;
    const pageSize = 20;
    let accumulated: SwingScanResult[] = [];
    let finalScanned = 0;
    let finalTotal = 0;

    try {
      while (runId === swingRun.current) {
        const res = await fetch(
          `/api/swing-scan?universe=${targetUniverse}&offset=${offset}&limit=${pageSize}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Swing scan failed");

        const batchScanned = Math.min(data.total, offset + data.scanned);
        finalScanned = batchScanned;
        finalTotal = data.total;
        accumulated = [...accumulated, ...(data.results || [])].sort((a, b) => b.setup_score - a.setup_score);
        const failedCount = Array.isArray(data.failed) ? data.failed.length : 0;

        setSwing(prev => ({
          ...prev,
          regime: data.market_regime ?? prev.regime,
          results: accumulated,
          progress: {
            scanned: batchScanned,
            total: data.total,
            failed: prev.progress.failed + failedCount,
          },
        }));

        if (data.next_offset == null) break;
        offset = data.next_offset;
      }

      if (runId === swingRun.current) {
        const confirmedCount = accumulated.filter(r => r.status === "confirmed" && r.direction === "long" && r.risk_reward >= 2).length;
        const formingCount = accumulated.filter(r => r.status === "forming" && r.trend !== "downtrend").length;
        setSwing(prev => ({ ...prev, scanning: false, scannedAt: new Date().toISOString() }));
        emitAppNotification({
          id: `swing_done_${targetUniverse}_${Date.now()}`,
          type: "scan_complete",
          priority: "high",
          ticker: "SWING",
          title: `Swing Scan Complete (${targetUniverse.toUpperCase()})`,
          message: `Scanned ${finalScanned}/${finalTotal} stocks: ${confirmedCount} confirmed longs, ${formingCount} forming setups.`,
          href: "/swing-analysis",
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      if (runId === swingRun.current && err?.name !== "AbortError") {
        setSwing(prev => ({ ...prev, scanning: false, error: String(err?.message || err) }));
      }
    }
  }, [swing.universe]);

  // ── Short Selling Scan State ────────────────────────────────────────
  const [short, setShort] = useState<ShortState>({
    universe: "fno",
    fnoOnly: true,
    scanning: false,
    progress: { scanned: 0, total: 0, failed: 0 },
    candidates: [],
    regime: null,
    error: null,
    scannedAt: null,
  });
  const shortRun = useRef(0);
  const shortController = useRef<AbortController | null>(null);

  const setShortUniverse = useCallback((u: ScanUniverse) => {
    setShort(prev => ({ ...prev, universe: u }));
  }, []);

  const setShortFnoOnly = useCallback((v: boolean) => {
    setShort(prev => ({ ...prev, fnoOnly: v }));
  }, []);

  const stopShortScan = useCallback(() => {
    shortRun.current += 1;
    shortController.current?.abort();
    shortController.current = null;
    setShort(prev => ({ ...prev, scanning: false }));
  }, []);

  const startShortScan = useCallback(async (overrideUniverse?: ScanUniverse, overrideFnoOnly?: boolean) => {
    shortController.current?.abort();
    const controller = new AbortController();
    shortController.current = controller;
    const runId = ++shortRun.current;
    const targetUniverse = overrideUniverse ?? short.universe;
    const targetFno = overrideFnoOnly ?? short.fnoOnly;

    setShort(prev => ({
      ...prev,
      universe: targetUniverse,
      fnoOnly: targetFno,
      scanning: true,
      error: null,
      candidates: [],
      regime: null,
      progress: { scanned: 0, total: 0, failed: 0 },
    }));

    let offset = 0;
    const pageSize = 20;
    let accumulated: ShortCandidate[] = [];
    let finalScanned = 0;
    let finalTotal = 0;

    try {
      while (runId === shortRun.current) {
        const res = await fetch(
          `/api/short-selling?universe=${targetUniverse}&offset=${offset}&limit=${pageSize}&fno=${targetFno}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Short scan failed");

        const batchScanned = Math.min(data.total, offset + data.scanned);
        finalScanned = batchScanned;
        finalTotal = data.total;
        accumulated = [...accumulated, ...(data.candidates || [])].sort((a, b) => b.short_score - a.short_score);
        const failedCount = Array.isArray(data.failed) ? data.failed.length : 0;

        setShort(prev => ({
          ...prev,
          regime: data.market_regime ?? prev.regime,
          candidates: accumulated,
          progress: {
            scanned: batchScanned,
            total: data.total,
            failed: prev.progress.failed + failedCount,
          },
        }));

        if (data.next_offset == null) break;
        offset = data.next_offset;
      }

      if (runId === shortRun.current) {
        const actionable = accumulated.filter(c => c.short_score >= 40);
        setShort(prev => ({ ...prev, scanning: false, scannedAt: new Date().toISOString() }));
        emitAppNotification({
          id: `short_done_${targetUniverse}_${Date.now()}`,
          type: "scan_complete",
          priority: "high",
          ticker: "SHORT",
          title: `Short Scan Complete (${targetUniverse.toUpperCase()})`,
          message: `Scanned ${finalScanned}/${finalTotal} stocks: ${actionable.length} short setups found.`,
          href: "/short-selling",
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      if (runId === shortRun.current && err?.name !== "AbortError") {
        setShort(prev => ({ ...prev, scanning: false, error: String(err?.message || err) }));
      }
    }
  }, [short.universe, short.fnoOnly]);

  const showSwingPill = swing.scanning && pathname !== "/swing-analysis";
  const showShortPill = short.scanning && pathname !== "/short-selling";

  return (
    <ScanContext.Provider
      value={{
        swing,
        setSwingUniverse,
        startSwingScan,
        stopSwingScan,
        short,
        setShortUniverse,
        setShortFnoOnly,
        startShortScan,
        stopShortScan,
      }}
    >
      {children}

      {(showSwingPill || showShortPill) && (
        <div className="fixed bottom-4 left-4 z-[90] flex flex-col gap-2">
          {showSwingPill && (
            <Link
              href="/swing-analysis"
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-navy-900/95 border border-accent-500/40 shadow-lg text-xs text-slate-100 hover:border-accent-400 transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-accent-400 animate-pulse" />
              <span>
                Swing Scan ({swing.universe.toUpperCase()}):{" "}
                <strong>{swing.progress.scanned} / {swing.progress.total || "…"}</strong>
              </span>
            </Link>
          )}
          {showShortPill && (
            <Link
              href="/short-selling"
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-navy-900/95 border border-red-500/40 shadow-lg text-xs text-slate-100 hover:border-red-400 transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse" />
              <span>
                Short Scan ({short.universe.toUpperCase()}):{" "}
                <strong>{short.progress.scanned} / {short.progress.total || "…"}</strong>
              </span>
            </Link>
          )}
        </div>
      )}
    </ScanContext.Provider>
  );
}
