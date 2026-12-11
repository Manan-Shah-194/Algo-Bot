"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import TickerAutocomplete from "@/components/TickerAutocomplete";
import {
  useScanContext,
  type LongTermCandidate,
  type ScanUniverse,
} from "@/components/ScanProvider";
import type { LongTermConviction, LongTermStage } from "@/lib/long-term/radar";

const UNIVERSE_OPTIONS: { value: ScanUniverse; label: string }[] = [
  { value: "midcap100", label: "Midcap 100 (Sweet Spot)" },
  { value: "smallcap100", label: "Smallcap 100 (High Beta)" },
  { value: "nifty_next50", label: "Nifty Next 50" },
  { value: "nifty50", label: "Nifty 50" },
  { value: "fno", label: "F&O Stocks" },
  { value: "bse100", label: "BSE 100" },
  { value: "watchlist", label: "My Watchlist" },
  { value: "holdings", label: "My Holdings" },
  { value: "all_nse", label: "All NSE (2000+)" },
];

const STAGE_LABELS: Record<LongTermStage, string> = {
  BREAKOUT_IGNITION: "Breakout Ignition",
  COMPOUNDER_UPTREND: "Compounder Uptrend",
  TURNAROUND_WATCH: "Turnaround Watch",
  WAIT: "Wait / Forming",
};

const STAGE_STYLES: Record<LongTermStage, string> = {
  BREAKOUT_IGNITION: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  COMPOUNDER_UPTREND: "bg-sky-500/20 text-sky-300 border-sky-500/30",
  TURNAROUND_WATCH: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  WAIT: "bg-slate-600/30 text-slate-400 border-slate-600/40",
};

const CONVICTION_STYLES: Record<LongTermConviction, string> = {
  HIGH_CONVICTION: "bg-emerald-600 text-white",
  POTENTIAL_RADAR: "bg-gold-500 text-navy-950",
  WATCHLIST: "bg-slate-600 text-slate-100",
  AVOID: "bg-red-600/80 text-white",
};

const CONVICTION_LABELS: Record<LongTermConviction, string> = {
  HIGH_CONVICTION: "High Conviction",
  POTENTIAL_RADAR: "Potential Radar",
  WATCHLIST: "Watchlist",
  AVOID: "Avoid",
};

type SortKey = "score" | "institutional" | "technical" | "fundamental" | "upside";

function PillarBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  const color = pct >= 70 ? "bg-emerald-500" : pct >= 50 ? "bg-gold-400" : "bg-slate-500";
  return (
    <div>
      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
        <span>{label}</span>
        <span className="font-semibold text-slate-200">{value}/{max}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-navy-900">
        <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function fmtStakeDelta(change: number | null, rel: number | null): string {
  if (change === null) return "—";
  const sign = change >= 0 ? "+" : "";
  const relStr = rel !== null ? ` (${rel >= 0 ? "+" : ""}${rel.toFixed(1)}% QoQ)` : "";
  return `${sign}${change.toFixed(2)}% stake${relStr}`;
}

export default function LongTermRadarView() {
  const { longTerm, setLongTermUniverse, startLongTermScan, stopLongTermScan } = useScanContext();

  const [singleTicker, setSingleTicker] = useState("");
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<LongTermCandidate | null>(null);

  const [stageFilter, setStageFilter] = useState<"all" | LongTermStage>("all");
  const [instBuyingOnly, setInstBuyingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("score");

  async function analyzeSingle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = singleTicker.trim().toUpperCase();
    if (!clean) return;
    setSingleLoading(true);
    setSingleError(null);
    setSingleResult(null);
    try {
      const res = await fetch(`/api/long-term?ticker=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      setSingleResult(data.result);
    } catch (err: any) {
      setSingleError(String(err?.message || err));
    } finally {
      setSingleLoading(false);
    }
  }

  const displayedResults = useMemo(() => {
    let rows = [...longTerm.results];
    if (stageFilter !== "all") {
      rows = rows.filter((r) => r.stage === stageFilter);
    }
    if (instBuyingOnly) {
      rows = rows.filter(
        (r) =>
          r.institutional.stance === "accumulating" ||
          ((r.institutional.fii_change_qoq ?? 0) + (r.institutional.dii_change_qoq ?? 0) > 0.25)
      );
    }
    rows.sort((a, b) => {
      if (sortBy === "institutional") return b.pillars.institutional - a.pillars.institutional || b.multibagger_score - a.multibagger_score;
      if (sortBy === "technical") return b.pillars.technical - a.pillars.technical || b.multibagger_score - a.multibagger_score;
      if (sortBy === "fundamental") return b.pillars.fundamental - a.pillars.fundamental || b.multibagger_score - a.multibagger_score;
      if (sortBy === "upside") return b.plan.upside_3_6m_pct - a.plan.upside_3_6m_pct;
      return b.multibagger_score - a.multibagger_score;
    });
    return rows;
  }, [longTerm.results, stageFilter, instBuyingOnly, sortBy]);

  const progressPct =
    longTerm.progress.total > 0
      ? Math.min(100, Math.round((longTerm.progress.scanned / longTerm.progress.total) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-navy-800 rounded-2xl border border-slate-200 dark:border-navy-700 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-navy-950 dark:text-white">
              Long-Term Multibagger Radar (3–12 Months)
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Combines Stage-2 Base Breakout + Volume Accumulation + Real NSE Quarterly FII/DII Ownership Shifts + Business Turnaround & Valuation Re-Rating.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={longTerm.universe}
              onChange={(e) => setLongTermUniverse(e.target.value as ScanUniverse)}
              disabled={longTerm.scanning}
              className="px-3 py-2 rounded-xl bg-navy-900 border border-navy-600 text-xs text-slate-200"
            >
              {UNIVERSE_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>

            {longTerm.scanning ? (
              <button
                onClick={stopLongTermScan}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Stop Scan ({longTerm.progress.scanned}/{longTerm.progress.total || "…"})
              </button>
            ) : (
              <button
                onClick={() => startLongTermScan()}
                className="px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-600 text-navy-950 text-xs font-bold"
              >
                Scan for Long-Term Picks
              </button>
            )}
          </div>
        </div>

        {/* Single-Stock Deep Check */}
        <form onSubmit={analyzeSingle} className="mt-4 pt-4 border-t border-navy-700/60 flex flex-col sm:flex-row gap-2 max-w-xl">
          <div className="flex-1">
            <TickerAutocomplete
              value={singleTicker}
              onChange={setSingleTicker}
              placeholder="Check any single stock for 3–12M outlook (e.g. PCJEWELLER, HAL, CGPOWER)"
              className="px-3.5 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-xs w-full"
            />
          </div>
          <button
            type="submit"
            disabled={singleLoading}
            className="px-4 py-2 rounded-xl bg-navy-700 hover:bg-navy-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            {singleLoading ? "Analyzing…" : "Analyze Stock"}
          </button>
        </form>

        {longTerm.scanning && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Scanning in background (you can switch tabs safely)…</span>
              <span>{longTerm.progress.scanned} / {longTerm.progress.total || "…"} stocks ({progressPct}%)</span>
            </div>
            <div className="h-2 w-full rounded-full bg-navy-900 overflow-hidden">
              <div className="h-2 bg-gold-500 transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        )}

        {(longTerm.error || singleError) && (
          <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
            {singleError || longTerm.error}
          </div>
        )}
      </div>

      {/* Single Stock Result */}
      {singleResult && (
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-gold-400">
            Single Stock Long-Term Analysis
          </div>
          <CandidateCard candidate={singleResult} />
        </div>
      )}

      {/* Universe Scan Filters & List */}
      {longTerm.results.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-navy-800/60 p-3 rounded-xl border border-navy-700">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as "all" | LongTermStage)}
                className="px-3 py-1.5 rounded-lg bg-navy-900 border border-navy-600 text-slate-200"
              >
                <option value="all">All Stages ({longTerm.results.length})</option>
                <option value="BREAKOUT_IGNITION">Breakout Ignition</option>
                <option value="COMPOUNDER_UPTREND">Compounder Uptrend</option>
                <option value="TURNAROUND_WATCH">Turnaround Watch</option>
                <option value="WAIT">Wait / Forming</option>
              </select>

              <button
                type="button"
                onClick={() => setInstBuyingOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                  instBuyingOnly
                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                    : "bg-navy-900 border-navy-600 text-slate-300"
                }`}
              >
                {instBuyingOnly ? "✓ FII / DII Buying Only" : "FII / DII Buying Only"}
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="px-3 py-1.5 rounded-lg bg-navy-900 border border-navy-600 text-slate-200"
              >
                <option value="score">Multibagger Score</option>
                <option value="institutional">FII + DII Accumulation</option>
                <option value="technical">Base Breakout Strength</option>
                <option value="fundamental">Fundamentals & Turnaround</option>
                <option value="upside">3–6M Target Upside</option>
              </select>
            </div>
          </div>

          <div className="space-y-4">
            {displayedResults.slice(0, 60).map((candidate) => (
              <CandidateCard key={candidate.ticker} candidate={candidate} />
            ))}
            {displayedResults.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-500 bg-navy-800/40 rounded-xl border border-navy-700">
                No stocks match the selected stage / FII-DII filter.
              </div>
            )}
          </div>
        </div>
      )}

      {!longTerm.scanning && longTerm.results.length === 0 && !singleResult && (
        <div className="py-12 text-center text-sm text-slate-400 bg-navy-800/40 rounded-2xl border border-navy-700 px-4">
          Select a universe (recommended: <strong className="text-gold-400">Midcap 100</strong> or{" "}
          <strong className="text-gold-400">Smallcap 100</strong>) and click{" "}
          <strong>Scan for Long-Term Picks</strong>, or analyze any stock symbol above.
        </div>
      )}
    </div>
  );
}

function CandidateCard({ candidate: c }: { candidate: LongTermCandidate }) {
  return (
    <div className="bg-white dark:bg-navy-800 rounded-2xl border border-slate-200 dark:border-navy-700 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/stock/${encodeURIComponent(c.ticker)}`}
              className="text-lg font-bold text-navy-950 dark:text-white hover:text-gold-400"
            >
              {c.ticker}
            </Link>
            <span className="text-sm font-semibold text-slate-300">
              ₹{c.current_price.toLocaleString("en-IN")}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${CONVICTION_STYLES[c.conviction]}`}>
              {CONVICTION_LABELS[c.conviction]}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] border font-medium ${STAGE_STYLES[c.stage]}`}>
              {STAGE_LABELS[c.stage]}
            </span>
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {c.name}
            {c.sector ? ` · ${c.sector}` : ""}
            {c.metrics.market_cap_cr ? ` · MCap ₹${c.metrics.market_cap_cr.toLocaleString("en-IN")} Cr` : ""}
            {c.metrics.pe != null ? ` · P/E ${c.metrics.pe}x` : ""}
            {c.metrics.roe_pct != null ? ` · ROE ${c.metrics.roe_pct}%` : ""}
          </div>
        </div>

        <div className="text-right">
          <div className="text-2xl font-extrabold text-gold-400">
            {c.multibagger_score}
            <span className="text-xs font-normal text-slate-400">/100</span>
          </div>
          <div className="text-[11px] text-slate-400">Horizon: {c.horizon}</div>
        </div>
      </div>

      {/* 4 Pillar Breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <PillarBar label="Stage-2 Structure" value={c.pillars.technical} max={30} />
        <PillarBar label="FII / DII Accumulation" value={c.pillars.institutional} max={25} />
        <PillarBar label="Business & Turnaround" value={c.pillars.fundamental} max={30} />
        <PillarBar label="Valuation Room" value={c.pillars.valuation} max={15} />
      </div>

      {/* Institutional FII / DII Strip */}
      <div className="p-3 rounded-xl bg-navy-900/70 border border-navy-700/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <span className="text-slate-400 mr-1.5">Quarterly FII/DII ({c.institutional.latest_quarter || "N/A"}):</span>
          <span
            className={`font-semibold uppercase ${
              c.institutional.stance === "accumulating"
                ? "text-emerald-400"
                : c.institutional.stance === "distributing"
                ? "text-red-400"
                : "text-slate-300"
            }`}
          >
            {c.institutional.stance}
          </span>
        </div>
        <div className="flex flex-wrap gap-4">
          <span>
            FII:{" "}
            <strong className="text-slate-200">
              {c.institutional.fii_curr_pct !== null ? `${c.institutional.fii_curr_pct.toFixed(2)}%` : "—"}
            </strong>{" "}
            <span className={c.institutional.fii_change_qoq != null && c.institutional.fii_change_qoq >= 0 ? "text-emerald-400" : "text-red-400"}>
              ({fmtStakeDelta(c.institutional.fii_change_qoq, c.institutional.fii_rel_change_qoq)})
            </span>
          </span>
          <span>
            DII:{" "}
            <strong className="text-slate-200">
              {c.institutional.dii_curr_pct !== null ? `${c.institutional.dii_curr_pct.toFixed(2)}%` : "—"}
            </strong>{" "}
            <span className={c.institutional.dii_change_qoq != null && c.institutional.dii_change_qoq >= 0 ? "text-emerald-400" : "text-red-400"}>
              ({fmtStakeDelta(c.institutional.dii_change_qoq, c.institutional.dii_rel_change_qoq)})
            </span>
          </span>
          {c.institutional.promoter_curr_pct !== null && (
            <span>
              Promoter: <strong className="text-slate-200">{c.institutional.promoter_curr_pct.toFixed(2)}%</strong>
            </span>
          )}
        </div>
      </div>

      {/* 3-12 Month Accumulation Plan */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-700/60">
          <div className="text-slate-400 text-[11px]">Accumulation Zone</div>
          <div className="font-semibold text-white mt-0.5">
            ₹{c.plan.entry_low.toLocaleString("en-IN")}–{c.plan.entry_high.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-700/60">
          <div className="text-slate-400 text-[11px]">Structural Stop (Weekly)</div>
          <div className="font-semibold text-red-400 mt-0.5">
            ₹{c.plan.structural_stop.toLocaleString("en-IN")} (-{c.plan.risk_pct}%)
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-700/60">
          <div className="text-slate-400 text-[11px]">Target 1 (3–6M)</div>
          <div className="font-semibold text-emerald-400 mt-0.5">
            ₹{c.plan.target_3_6m.toLocaleString("en-IN")} (+{c.plan.upside_3_6m_pct}%)
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-700/60">
          <div className="text-slate-400 text-[11px]">Target 2 (6–12M)</div>
          <div className="font-semibold text-emerald-300 mt-0.5">
            ₹{c.plan.target_6_12m.toLocaleString("en-IN")} (+{c.plan.upside_6_12m_pct}%)
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-700/60">
          <div className="text-slate-400 text-[11px]">Risk : Reward (T1)</div>
          <div className="font-semibold text-gold-400 mt-0.5">1 : {c.plan.risk_reward}</div>
        </div>
      </div>

      {/* Catalysts & Warnings */}
      {(c.catalysts.length > 0 || c.warnings.length > 0) && (
        <div className="grid md:grid-cols-2 gap-3 text-xs">
          {c.catalysts.length > 0 && (
            <div className="space-y-1">
              {c.catalysts.map((item, idx) => (
                <div key={idx} className="text-emerald-300 flex items-start gap-1.5">
                  <span>✓</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          )}
          {c.warnings.length > 0 && (
            <div className="space-y-1">
              {c.warnings.map((item, idx) => (
                <div key={idx} className="text-amber-300 flex items-start gap-1.5">
                  <span>⚠</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
