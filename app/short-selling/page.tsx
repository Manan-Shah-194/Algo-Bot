"use client";

import { useState } from "react";
import Link from "next/link";
import { formatINR, signPrefix } from "@/lib/format";
import { useScanContext, type ScanUniverse, type ShortCandidate } from "@/components/ScanProvider";

type Urgency = ShortCandidate["urgency"];

const UNIVERSES: { value: ScanUniverse; label: string }[] = [
  { value: "fno", label: "NSE F&O Stocks (185+)" },
  { value: "nifty50", label: "Nifty 50" },
  { value: "nifty_next50", label: "Nifty Next 50" },
  { value: "midcap100", label: "Midcap 100" },
  { value: "smallcap100", label: "Smallcap 100" },
  { value: "banknifty", label: "Banking (NSE)" },
  { value: "bse_sensex", label: "BSE Sensex 30 (.BO)" },
  { value: "bse100", label: "BSE 100 (.BO)" },
  { value: "all_bse", label: "All BSE Stocks (.BO)" },
  { value: "all_nse", label: "All NSE Stocks (Deep Scan)" },
  { value: "watchlist", label: "My Watchlist" },
  { value: "holdings", label: "My Holdings" },
];

const PRICE_RANGES = [
  { label: "All Prices", min: 0, max: Infinity },
  { label: "Under ₹100", min: 0, max: 100 },
  { label: "₹100 – ₹500", min: 100, max: 500 },
  { label: "₹500 – ₹2,000", min: 500, max: 2000 },
  { label: "₹2,000 – ₹5,000", min: 2000, max: 5000 },
  { label: "Above ₹5,000", min: 5000, max: Infinity },
];

const URGENCY_OPTIONS: { label: string; value: Urgency | "ALL" }[] = [
  { label: "All Categories", value: "ALL" },
  { label: "Flash Short", value: "FLASH_SHORT" },
  { label: "Short Candidate", value: "SHORT_CANDIDATE" },
  { label: "Watch List", value: "WATCH_FOR_SHORT" },
];

const SORT_OPTIONS = [
  { label: "Score (High → Low)", value: "score_desc" },
  { label: "Score (Low → High)", value: "score_asc" },
  { label: "Drop % (Biggest)", value: "drop_desc" },
  { label: "Price (Low → High)", value: "price_asc" },
  { label: "Price (High → Low)", value: "price_desc" },
  { label: "Volume (Highest)", value: "volume_desc" },
];

const SETUP_LABELS: Record<ShortCandidate["setup_type"], string> = {
  breakdown: "Support Breakdown",
  resistance_rejection: "Resistance Rejection",
  overbought_reversal: "Overbought Reversal",
  trend_continuation: "Trend Continuation",
  watch: "Watch",
};

const URGENCY_STYLES: Record<Urgency, { badge: string; border: string; label: string }> = {
  FLASH_SHORT: {
    badge: "bg-red-600 text-white",
    border: "border-red-500 dark:border-red-400",
    label: "Flash Short",
  },
  SHORT_CANDIDATE: {
    badge: "bg-orange-500 text-white",
    border: "border-orange-400 dark:border-orange-500",
    label: "Short Candidate",
  },
  WATCH_FOR_SHORT: {
    badge: "bg-yellow-500 text-white dark:bg-yellow-600",
    border: "border-yellow-400 dark:border-yellow-600",
    label: "Watch",
  },
  NOT_RECOMMENDED: {
    badge: "bg-slate-400 text-white",
    border: "border-slate-300 dark:border-navy-600",
    label: "Not Recommended",
  },
};

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-navy-700 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${score}%`,
          background: "linear-gradient(90deg, #f59e0b 0%, #ef4444 100%)",
        }}
      />
    </div>
  );
}

function CandidateCard({ c }: { c: ShortCandidate }) {
  const [expanded, setExpanded] = useState(false);
  const style = URGENCY_STYLES[c.urgency];
  const news = c.news_sentiment;

  return (
    <div className={`rounded-xl border-2 ${style.border} bg-white dark:bg-navy-900 shadow-card overflow-hidden`}>
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Link href={`/stock/${encodeURIComponent(c.ticker)}`} className="text-lg font-bold text-slate-800 dark:text-slate-100 hover:underline">
              {c.ticker}
            </Link>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${style.badge}`}>
              {style.label}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              c.is_fno ? "bg-indigo-500/15 text-indigo-400 border-indigo-500/30" : "bg-amber-500/15 text-amber-400 border-amber-500/30"
            }`}>
              {c.is_fno ? "F&O Eligible" : "Intraday Only"}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300">
              {SETUP_LABELS[c.setup_type]}
            </span>
          </div>
          <div className="text-right shrink-0">
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {formatINR(c.ltp, 2)}
            </div>
            <div className={`text-sm font-medium ${c.change_pct <= 0 ? "text-red-600 dark:text-red-400" : "text-emerald-500"}`}>
              {c.change_pct <= 0 ? "▼" : "▲"} {signPrefix(c.change_pct)}{c.change_pct.toFixed(2)}%
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>Short Score</span>
            <span className="font-bold text-red-600 dark:text-red-400">{c.short_score}/100</span>
          </div>
          <ScoreBar score={c.short_score} />
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300">{c.summary}</p>

        {(c.patterns?.length || (news && news.count > 0)) && (
          <div className="flex flex-wrap gap-1.5">
            {news && news.count > 0 && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${
                news.label === "negative" ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                : news.label === "positive" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                : "bg-slate-500/10 text-slate-400 border-slate-500/30"
              }`}>
                News: {news.label} ({news.avgScore}/100)
              </span>
            )}
            {c.patterns?.slice(0, 2).map((p, i) => (
              <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400">
                {p}
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="bg-slate-50 dark:bg-navy-800 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Resistance</div>
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              {c.key_levels.resistance != null ? formatINR(c.key_levels.resistance, 2) : "—"}
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-navy-800 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Support</div>
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              {c.key_levels.support != null ? formatINR(c.key_levels.support, 2) : "—"}
            </div>
          </div>
          <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Stop Loss</div>
            <div className="font-semibold text-red-600 dark:text-red-400">
              {c.key_levels.stop_loss != null ? formatINR(c.key_levels.stop_loss, 2) : "—"}
            </div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-2">
            <div className="text-slate-400 dark:text-slate-500">Target</div>
            <div className="font-semibold text-emerald-600 dark:text-emerald-400">
              {c.key_levels.target != null ? formatINR(c.key_levels.target, 2) : "—"}
            </div>
          </div>
        </div>

        <div className="flex gap-4 text-xs text-slate-500 dark:text-slate-400">
          {c.risk_reward != null && (
            <span>Risk:Reward <span className="font-semibold text-slate-700 dark:text-slate-200">1:{c.risk_reward}</span></span>
          )}
          {c.volume_ratio != null && (
            <span>Volume <span className="font-semibold text-slate-700 dark:text-slate-200">{c.volume_ratio.toFixed(1)}x</span></span>
          )}
        </div>

        {c.warnings && c.warnings.length > 0 && (
          <div className="text-xs text-amber-500 dark:text-amber-400">
            ⚠ {c.warnings[0]}
          </div>
        )}

        <button onClick={() => setExpanded(!expanded)} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
          {expanded ? "Hide" : "Show"} {c.signals.length} signals
        </button>

        {expanded && (
          <div className="space-y-1">
            {c.signals.map((s, i) => (
              <div
                key={i}
                className={`flex items-start gap-2 text-xs p-2 rounded-lg ${
                  s.type === "bearish"
                    ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
                    : s.type === "warning"
                      ? "bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300"
                      : "bg-slate-50 dark:bg-navy-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                <span className="font-medium whitespace-nowrap">{s.signal}</span>
                <span className="text-slate-500 dark:text-slate-400">{s.detail}</span>
                <span className="ml-auto font-mono text-[10px] opacity-60">
                  {s.weight >= 0 ? `+${s.weight}` : s.weight}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const selectClass = "px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer";

export default function ShortSellingPage() {
  const { short, setShortUniverse, setShortFnoOnly, startShortScan, stopShortScan } = useScanContext();
  const { universe, fnoOnly, scanning, progress, candidates, regime, error, scannedAt } = short;

  const [priceIdx, setPriceIdx] = useState(0);
  const [urgencyFilter, setUrgencyFilter] = useState<Urgency | "ALL">("ALL");
  const [sortBy, setSortBy] = useState("score_desc");
  const [tickerInput, setTickerInput] = useState("");
  const [singleResult, setSingleResult] = useState<ShortCandidate | null>(null);
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);

  async function analyseTicker(e: React.FormEvent) {
    e.preventDefault();
    const sym = tickerInput.trim().toUpperCase();
    if (!sym) return;
    setSingleLoading(true);
    setSingleError(null);
    setSingleResult(null);
    try {
      const res = await fetch(`/api/short-selling?ticker=${encodeURIComponent(sym)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ticker check failed");
      setSingleResult(data.candidate);
    } catch (err: any) {
      setSingleError(String(err?.message || err));
    } finally {
      setSingleLoading(false);
    }
  }

  const filtered = candidates.filter(c => {
    const range = PRICE_RANGES[priceIdx];
    if (c.ltp < range.min || c.ltp >= range.max) return false;
    if (urgencyFilter !== "ALL" && c.urgency !== urgencyFilter) return false;
    if (fnoOnly && !c.is_fno) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "score_asc": return a.short_score - b.short_score;
      case "drop_desc": return a.change_pct - b.change_pct;
      case "price_asc": return a.ltp - b.ltp;
      case "price_desc": return b.ltp - a.ltp;
      case "volume_desc": return (b.volume_ratio ?? 0) - (a.volume_ratio ?? 0);
      default: return b.short_score - a.short_score;
    }
  });

  const flash = sorted.filter(c => c.urgency === "FLASH_SHORT");
  const shorts = sorted.filter(c => c.urgency === "SHORT_CANDIDATE");
  const watch = sorted.filter(c => c.urgency === "WATCH_FOR_SHORT");

  const activeFilters = (priceIdx !== 0 ? 1 : 0) + (urgencyFilter !== "ALL" ? 1 : 0) + (sortBy !== "score_desc" ? 1 : 0);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Short Selling Scanner</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            NSE &amp; BSE short setups: resistance rejections, breakdowns, bearish patterns &amp; negative news (runs in background if you switch pages).
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {regime && (
            <span className={`text-xs px-3 py-1.5 rounded-lg border font-semibold ${
              regime.regime.includes("BEAR") ? "bg-red-500/10 text-red-400 border-red-500/30"
              : regime.regime.includes("BULL") ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
              : "bg-amber-500/10 text-amber-400 border-amber-500/30"
            }`}>
              NIFTY: {regime.regime.replaceAll("_", " ")}
            </span>
          )}
          {scannedAt && (
            <span className="text-xs text-slate-400 dark:text-slate-500">
              Last scanned: {new Date(scannedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {/* Scanner Controls */}
      <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1">
            <label htmlFor="short-universe" className="block text-xs font-semibold text-slate-500 mb-1.5">
              Market Universe (NSE &amp; BSE)
            </label>
            <select
              id="short-universe"
              value={universe}
              onChange={e => setShortUniverse(e.target.value as ScanUniverse)}
              disabled={scanning}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-sm text-navy-950 dark:text-white"
            >
              {UNIVERSES.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
            </select>
          </div>

          <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-navy-700 bg-slate-50 dark:bg-navy-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={fnoOnly}
              onChange={e => setShortFnoOnly(e.target.checked)}
              disabled={scanning}
              className="rounded"
            />
            F&amp;O Eligible Only (Overnight Shortable)
          </label>

          {scanning ? (
            <button
              onClick={stopShortScan}
              className="px-5 py-2.5 rounded-lg bg-red-500/15 text-red-400 border border-red-500/20 text-sm font-semibold"
            >
              Stop scan
            </button>
          ) : (
            <button
              onClick={() => startShortScan(universe, fnoOnly)}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              Scan Short Setups
            </button>
          )}
        </div>

        {(scanning || progress.total > 0) && (
          <div>
            <div className="flex justify-between text-xs text-slate-500 mb-1">
              <span>{scanning ? `Scanning ${universe.toUpperCase()} in background · safe to switch pages…` : "Scan complete"}</span>
              <span>{progress.scanned} / {progress.total}{progress.failed ? ` · ${progress.failed} unavailable` : ""}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-navy-800 overflow-hidden">
              <div className="h-full rounded-full bg-red-500 transition-all" style={{ width: `${progress.total ? (progress.scanned / progress.total) * 100 : 0}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-navy-800/50 rounded-xl border border-slate-200 dark:border-navy-700 p-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mr-1">Filters</span>

        <select value={priceIdx} onChange={e => setPriceIdx(Number(e.target.value))} className={selectClass}>
          {PRICE_RANGES.map((r, i) => <option key={i} value={i}>{r.label}</option>)}
        </select>

        <select value={urgencyFilter} onChange={e => setUrgencyFilter(e.target.value as Urgency | "ALL")} className={selectClass}>
          {URGENCY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        <select value={sortBy} onChange={e => setSortBy(e.target.value)} className={selectClass}>
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        {activeFilters > 0 && (
          <button
            onClick={() => { setPriceIdx(0); setUrgencyFilter("ALL"); setSortBy("score_desc"); }}
            className="text-xs text-red-500 hover:text-red-400"
          >
            Clear filters ({activeFilters})
          </button>
        )}

        <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto">
          {sorted.length} actionable of {candidates.length} scored
        </span>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4 text-sm text-red-700 dark:text-red-300">
          Error: {error}
        </div>
      )}

      {progress.total === 0 && !scanning && !error && (
        <div className="text-center py-12 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 text-sm text-slate-500">
          Choose any NSE or BSE universe above and click <strong>Scan Short Setups</strong> (results stream in live &amp; run in the background).
        </div>
      )}

      {candidates.length > 0 && (
        <>
          {urgencyFilter === "ALL" ? (
            <>
              {flash.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-red-500 mb-3">Flash Shorts <span className="text-sm font-normal text-slate-400">({flash.length})</span></h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{flash.map(c => <CandidateCard key={c.ticker} c={c} />)}</div>
                </div>
              )}
              {shorts.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-orange-500 mb-3">Short Candidates <span className="text-sm font-normal text-slate-400">({shorts.length})</span></h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shorts.map(c => <CandidateCard key={c.ticker} c={c} />)}</div>
                </div>
              )}
              {watch.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-yellow-500 mb-3">Watch List <span className="text-sm font-normal text-slate-400">({watch.length})</span></h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{watch.map(c => <CandidateCard key={c.ticker} c={c} />)}</div>
                </div>
              )}
            </>
          ) : (
            sorted.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sorted.map(c => <CandidateCard key={c.ticker} c={c} />)}
              </div>
            )
          )}

          {sorted.length === 0 && (
            <div className="text-center py-10 text-slate-400 dark:text-slate-500">
              No candidates match your current price/urgency/F&amp;O filters.
            </div>
          )}
        </>
      )}

      {/* Single-Ticker Short Check */}
      <section className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-4 shadow-card space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Check One Ticker for Short Setup</h2>
          <p className="text-xs text-slate-500">Test any NSE or BSE symbol (e.g. <code>TCS</code> or <code>INFY.BO</code>) for bearish breakdown/rejection signals.</p>
        </div>
        <form onSubmit={analyseTicker} className="flex flex-col sm:flex-row gap-2 max-w-xl">
          <input
            value={tickerInput}
            onChange={e => setTickerInput(e.target.value)}
            placeholder="Enter symbol, e.g. ADANIENT or SBIN.BO"
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 text-navy-950 dark:text-white text-sm"
          />
          <button type="submit" disabled={singleLoading} className="px-5 py-2.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold disabled:opacity-50">
            {singleLoading ? "Checking..." : "Check short setup"}
          </button>
        </form>
        {singleError && <div className="text-sm text-red-400">{singleError}</div>}
        {singleResult && <div className="max-w-lg"><CandidateCard c={singleResult} /></div>}
      </section>
    </div>
  );
}
