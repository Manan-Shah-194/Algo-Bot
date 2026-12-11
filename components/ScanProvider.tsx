"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useRef, useState, useCallback } from "react";
import { emitAppNotification } from "./NotificationMonitor";
import type { LongTermCandidate } from "@/lib/long-term/radar";
import type { MACrossoverEntry } from "@/lib/ma-scanner";

export type { LongTermCandidate, MACrossoverEntry };

export type ScanUniverse =
  | "fno"
  | "nifty50"
  | "nifty_next50"
  | "midcap"
  | "midcap100"
  | "smallcap100"
  | "banknifty"
  | "bse_sensex"
  | "bse100"
  | "all_bse"
  | "watchlist"
  | "holdings"
  | "nse_liquid"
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

interface LongTermState {
  universe: ScanUniverse;
  scanning: boolean;
  progress: ScanProgress;
  results: LongTermCandidate[];
  error: string | null;
  scannedAt: string | null;
}

interface MAState {
  universe: ScanUniverse;
  scanning: boolean;
  progress: ScanProgress;
  results: MACrossoverEntry[];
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

  longTerm: LongTermState;
  setLongTermUniverse: (u: ScanUniverse) => void;
  startLongTermScan: (u?: ScanUniverse) => Promise<void>;
  stopLongTermScan: () => void;

  ma: MAState;
  setMaUniverse: (u: ScanUniverse) => void;
  startMaScan: (u?: ScanUniverse) => Promise<void>;
  stopMaScan: () => void;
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
        const confirmed = accumulated.filter(r => r.status === "confirmed" && r.direction === "long" && r.risk_reward >= 2);
        const formingCount = accumulated.filter(r => r.status === "forming" && r.trend !== "downtrend").length;
        setSwing(prev => ({ ...prev, scanning: false, scannedAt: new Date().toISOString() }));
        emitAppNotification({
          id: `swing_done_${targetUniverse}_${Date.now()}`,
          type: "scan_complete",
          priority: "high",
          ticker: "SWING",
          title: `Swing Scan Complete (${targetUniverse.toUpperCase()})`,
          message: `Scanned ${finalScanned}/${finalTotal} stocks: ${confirmed.length} confirmed longs, ${formingCount} forming setups.`,
          href: "/swing-analysis",
          timestamp: new Date().toISOString(),
        });
        if (confirmed[0]) {
          const top = confirmed[0];
          emitAppNotification({
            id: `swing_buy_${top.ticker}_${new Date().toISOString().slice(0, 10)}`,
            type: "buy_signal",
            priority: "high",
            ticker: top.ticker,
            title: `Top Swing BUY: ${top.ticker} (${top.setup_score}/100)`,
            message: `Confirmed ${top.category} setup · Entry ₹${top.entry_low.toFixed(0)}–${top.entry_high.toFixed(0)} · Target ₹${top.target.toFixed(0)} (R:R ${top.risk_reward.toFixed(1)})`,
            href: `/stock/${encodeURIComponent(top.ticker)}`,
            timestamp: new Date().toISOString(),
          });
        }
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

  // ── Long-Term Multibagger Radar State ───────────────────────────────
  const [longTerm, setLongTerm] = useState<LongTermState>({
    universe: "midcap100",
    scanning: false,
    progress: { scanned: 0, total: 0, failed: 0 },
    results: [],
    error: null,
    scannedAt: null,
  });
  const longTermRun = useRef(0);
  const longTermController = useRef<AbortController | null>(null);

  const setLongTermUniverse = useCallback((u: ScanUniverse) => {
    setLongTerm(prev => ({ ...prev, universe: u }));
  }, []);

  const stopLongTermScan = useCallback(() => {
    longTermRun.current += 1;
    longTermController.current?.abort();
    longTermController.current = null;
    setLongTerm(prev => ({ ...prev, scanning: false }));
  }, []);

  const startLongTermScan = useCallback(async (overrideUniverse?: ScanUniverse) => {
    longTermController.current?.abort();
    const controller = new AbortController();
    longTermController.current = controller;
    const runId = ++longTermRun.current;
    const targetUniverse = overrideUniverse ?? longTerm.universe;

    setLongTerm(prev => ({
      ...prev,
      universe: targetUniverse,
      scanning: true,
      error: null,
      results: [],
      progress: { scanned: 0, total: 0, failed: 0 },
    }));

    let offset = 0;
    const pageSize = 15;
    let accumulated: LongTermCandidate[] = [];
    let finalScanned = 0;
    let finalTotal = 0;

    try {
      while (runId === longTermRun.current) {
        const res = await fetch(
          `/api/long-term?universe=${targetUniverse}&offset=${offset}&limit=${pageSize}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Long-term radar scan failed");

        const batchScanned = Math.min(data.total, offset + data.scanned);
        finalScanned = batchScanned;
        finalTotal = data.total;
        accumulated = [...accumulated, ...(data.results || [])].sort(
          (a, b) => b.multibagger_score - a.multibagger_score
        );
        const failedCount = Array.isArray(data.failed) ? data.failed.length : 0;

        setLongTerm(prev => ({
          ...prev,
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

      if (runId === longTermRun.current) {
        const highConviction = accumulated.filter(r => r.conviction === "HIGH_CONVICTION");
        const radarCount = accumulated.filter(
          r => r.conviction === "HIGH_CONVICTION" || r.conviction === "POTENTIAL_RADAR"
        ).length;
        setLongTerm(prev => ({ ...prev, scanning: false, scannedAt: new Date().toISOString() }));
        emitAppNotification({
          id: `longterm_done_${targetUniverse}_${Date.now()}`,
          type: "scan_complete",
          priority: "high",
          ticker: "LONGTERM",
          title: `Long-Term Radar Complete (${targetUniverse.toUpperCase()})`,
          message: `Scanned ${finalScanned}/${finalTotal} stocks: ${highConviction.length} high-conviction, ${radarCount} total radar picks.`,
          href: "/screener?tab=long-term",
          timestamp: new Date().toISOString(),
        });
        if (highConviction[0]) {
          const top = highConviction[0];
          emitAppNotification({
            id: `longterm_buy_${top.ticker}_${new Date().toISOString().slice(0, 10)}`,
            type: "buy_signal",
            priority: "high",
            ticker: top.ticker,
            title: `Long-Term Radar Pick: ${top.ticker} (${top.multibagger_score}/100)`,
            message: `${top.stage.replace(/_/g, " ")} · Target 3–6M ₹${top.plan.target_3_6m.toFixed(0)} (+${top.plan.upside_3_6m_pct}%) · 6–12M ₹${top.plan.target_6_12m.toFixed(0)}`,
            href: `/stock/${encodeURIComponent(top.ticker)}`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch (err: any) {
      if (runId === longTermRun.current && err?.name !== "AbortError") {
        setLongTerm(prev => ({ ...prev, scanning: false, error: String(err?.message || err) }));
      }
    }
  }, [longTerm.universe]);

  // ── MA Crossover Background Scan State ──────────────────────────────
  const [ma, setMa] = useState<MAState>({
    universe: "nifty50",
    scanning: false,
    progress: { scanned: 0, total: 0, failed: 0 },
    results: [],
    error: null,
    scannedAt: null,
  });
  const maRun = useRef(0);
  const maController = useRef<AbortController | null>(null);

  const setMaUniverse = useCallback((u: ScanUniverse) => {
    setMa(prev => ({ ...prev, universe: u }));
  }, []);

  const stopMaScan = useCallback(() => {
    maRun.current += 1;
    maController.current?.abort();
    maController.current = null;
    setMa(prev => ({ ...prev, scanning: false }));
  }, []);

  const startMaScan = useCallback(async (overrideUniverse?: ScanUniverse) => {
    maController.current?.abort();
    const controller = new AbortController();
    maController.current = controller;
    const runId = ++maRun.current;
    const targetUniverse = overrideUniverse ?? ma.universe;

    setMa(prev => ({
      ...prev,
      universe: targetUniverse,
      scanning: true,
      error: null,
      results: [],
      progress: { scanned: 0, total: 0, failed: 0 },
    }));

    let offset = 0;
    const pageSize = 25;
    let accumulated: MACrossoverEntry[] = [];
    let finalScanned = 0;
    let finalTotal = 0;

    try {
      while (runId === maRun.current) {
        const res = await fetch(
          `/api/ma-scanner?universe=${targetUniverse}&offset=${offset}&limit=${pageSize}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "MA scan failed");

        const batchScanned = Math.min(data.total, offset + data.scanned);
        finalScanned = batchScanned;
        finalTotal = data.total;
        accumulated = [...accumulated, ...(data.results || [])];
        const failedCount = Array.isArray(data.failed) ? data.failed.length : 0;

        setMa(prev => ({
          ...prev,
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

      if (runId === maRun.current) {
        const goldenCount = accumulated.filter(r => r.golden_cross).length;
        const ema921Bull = accumulated.filter(r => r.ema_9_21_cross === "bullish").length;
        const crossAbove20 = accumulated.filter(r => r.crossed_20 === "above").length;
        setMa(prev => ({ ...prev, scanning: false, scannedAt: new Date().toISOString() }));
        emitAppNotification({
          id: `ma_done_${targetUniverse}_${Date.now()}`,
          type: "scan_complete",
          priority: "medium",
          ticker: "MA",
          title: `MA Scan Complete (${targetUniverse.toUpperCase()})`,
          message: `Scanned ${finalScanned}/${finalTotal} stocks: ${goldenCount} Golden Crosses, ${ema921Bull} bullish 9/21 EMA crosses, ${crossAbove20} crossed above 20 DMA.`,
          href: "/screener?tab=ma-scanner",
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      if (runId === maRun.current && err?.name !== "AbortError") {
        setMa(prev => ({ ...prev, scanning: false, error: String(err?.message || err) }));
      }
    }
  }, [ma.universe]);

  const showSwingPill = swing.scanning && pathname !== "/swing-analysis";
  const showShortPill = short.scanning && pathname !== "/short-selling";
  const showLongTermPill = longTerm.scanning && pathname !== "/screener";
  const showMaPill = ma.scanning && pathname !== "/screener";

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
        longTerm,
        setLongTermUniverse,
        startLongTermScan,
        stopLongTermScan,
        ma,
        setMaUniverse,
        startMaScan,
        stopMaScan,
      }}
    >
      {children}

      {(showSwingPill || showShortPill || showLongTermPill || showMaPill) && (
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
          {showLongTermPill && (
            <Link
              href="/screener?tab=long-term"
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-navy-900/95 border border-gold-500/40 shadow-lg text-xs text-slate-100 hover:border-gold-400 transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-gold-400 animate-pulse" />
              <span>
                Long-Term Radar ({longTerm.universe.toUpperCase()}):{" "}
                <strong>{longTerm.progress.scanned} / {longTerm.progress.total || "…"}</strong>
              </span>
            </Link>
          )}
          {showMaPill && (
            <Link
              href="/screener?tab=ma-scanner"
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-navy-900/95 border border-emerald-500/40 shadow-lg text-xs text-slate-100 hover:border-emerald-400 transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                MA Scan ({ma.universe.toUpperCase()}):{" "}
                <strong>{ma.progress.scanned} / {ma.progress.total || "…"}</strong>
              </span>
            </Link>
          )}
        </div>
      )}
    </ScanContext.Provider>
  );
}
