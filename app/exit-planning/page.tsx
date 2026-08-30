"use client";

import { useEffect, useState, useCallback } from "react";
import type { PositionExitAnalysis } from "@/lib/exit-intelligence";

type SortKey = "urgency" | "pnl" | "weight";

const CLASS_COLORS: Record<string, { border: string; bg: string; text: string }> = {
  hold: { border: "border-emerald-500", bg: "bg-emerald-500/20", text: "text-emerald-400" },
  watch: { border: "border-amber-500", bg: "bg-amber-500/20", text: "text-amber-400" },
  reduce: { border: "border-orange-500", bg: "bg-orange-500/20", text: "text-orange-400" },
  exit: { border: "border-red-500", bg: "bg-red-500/20", text: "text-red-400" },
};

function formatINR(n: number): string {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function UrgencyBar({ score }: { score: number }) {
  const color =
    score >= 75 ? "bg-red-500" : score >= 55 ? "bg-orange-500" : score >= 35 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
      <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${score}%` }} />
    </div>
  );
}

function ClassBadge({ classification }: { classification: string }) {
  const c = CLASS_COLORS[classification] || CLASS_COLORS.hold;
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full uppercase ${c.bg} ${c.text}`}>
      {classification}
    </span>
  );
}

function SignalIcon({ type }: { type: string }) {
  if (type === "bullish") return <span className="text-emerald-400">&#9650;</span>;
  if (type === "bearish") return <span className="text-red-400">&#9660;</span>;
  return <span className="text-gray-400">&#9679;</span>;
}

// ── Grid View ──────────────────────────────────────────────────────────

function HoldingsGrid({
  positions,
  sortKey,
  onSortChange,
  tolerance,
  onToleranceChange,
  onSelect,
  loading,
}: {
  positions: PositionExitAnalysis[];
  sortKey: SortKey;
  onSortChange: (k: SortKey) => void;
  tolerance: number;
  onToleranceChange: (v: number) => void;
  onSelect: (ticker: string) => void;
  loading: boolean;
}) {
  const sorted = [...positions].sort((a, b) => {
    if (sortKey === "urgency") return b.urgency_score - a.urgency_score;
    if (sortKey === "pnl") return a.pnl_pct - b.pnl_pct;
    return b.portfolio_weight - a.portfolio_weight;
  });

  return (
    <div>
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-400">Sort:</label>
          <select
            value={sortKey}
            onChange={(e) => onSortChange(e.target.value as SortKey)}
            className="bg-navy-800 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white"
          >
            <option value="urgency">Urgency</option>
            <option value="pnl">P&amp;L %</option>
            <option value="weight">Portfolio Weight</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-400">Loss Tolerance:</label>
          <input
            type="number"
            min={1}
            max={50}
            value={tolerance}
            onChange={(e) => onToleranceChange(parseInt(e.target.value) || 15)}
            className="bg-navy-800 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white w-20"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
        {loading && <span className="text-sm text-blue-400 animate-pulse">Analyzing...</span>}
      </div>

      {/* Grid */}
      {sorted.length === 0 && !loading && (
        <div className="text-center text-gray-500 py-20">No active positions found.</div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {sorted.map((p) => {
          const c = CLASS_COLORS[p.classification] || CLASS_COLORS.hold;
          return (
            <button
              key={p.ticker}
              onClick={() => onSelect(p.ticker)}
              className={`text-left bg-navy-900 border-2 ${c.border} rounded-xl p-4 hover:bg-navy-800 transition-colors`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-white text-lg">{p.ticker}</span>
                <ClassBadge classification={p.classification} />
              </div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-gray-400">LTP {formatINR(p.current_price)}</span>
                <span className={p.pnl_pct >= 0 ? "text-emerald-400" : "text-red-400"}>
                  {p.pnl_pct >= 0 ? "+" : ""}
                  {p.pnl_pct.toFixed(1)}%
                </span>
              </div>
              <UrgencyBar score={p.urgency_score} />
              {p.profit_advisor && p.pnl_pct > 0 && (
                <div className={`mt-2 px-2 py-1.5 rounded-lg text-xs font-semibold ${
                  p.profit_advisor.verdict === "HOLD_FOR_TARGET"
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : p.profit_advisor.verdict === "SELL_NOW"
                    ? "bg-red-500/15 text-red-400 border border-red-500/30"
                    : "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                }`}>
                  {p.profit_advisor.verdict === "HOLD_FOR_TARGET" && p.profit_advisor.target_price
                    ? `HOLD → Target ₹${p.profit_advisor.target_price.toFixed(0)} (+${p.profit_advisor.target_pnl_pct?.toFixed(0)}%)`
                    : p.profit_advisor.verdict === "SELL_NOW"
                    ? "SELL NOW — Momentum Fading"
                    : p.profit_advisor.target_price
                    ? `TRAIL STOP → Target ₹${p.profit_advisor.target_price.toFixed(0)}`
                    : "TRAIL STOP"}
                </div>
              )}
              <div className="text-xs text-gray-400 mt-2 line-clamp-1">{p.summary}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Deep Dive View ─────────────────────────────────────────────────────

function SignalSection({
  title,
  signals,
}: {
  title: string;
  signals: { signal: string; type: "bullish" | "bearish" | "neutral"; detail: string }[];
}) {
  const [open, setOpen] = useState(true);
  if (signals.length === 0) return null;
  return (
    <div className="border border-white/10 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 bg-navy-800 hover:bg-navy-700 transition-colors"
      >
        <span className="font-semibold text-white text-sm">{title} ({signals.length})</span>
        <span className="text-gray-400 text-xs">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="divide-y divide-white/5">
          {signals.map((s, i) => (
            <div key={i} className="px-4 py-2.5 flex items-start gap-2">
              <SignalIcon type={s.type} />
              <div>
                <div className="text-sm text-white font-medium">{s.signal}</div>
                <div className="text-xs text-gray-400">{s.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DeepDive({ position, onBack }: { position: PositionExitAnalysis; onBack: () => void }) {
  const p = position;
  const c = CLASS_COLORS[p.classification] || CLASS_COLORS.hold;

  return (
    <div>
      <button onClick={onBack} className="text-sm text-blue-400 hover:text-blue-300 mb-4 flex items-center gap-1">
        ← Back to Holdings
      </button>

      {/* Header */}
      <div className="bg-navy-900 rounded-xl p-6 border border-white/10 mb-4">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <h2 className="text-2xl font-bold text-white">{p.ticker}</h2>
          <ClassBadge classification={p.classification} />
          <span className="text-sm text-gray-400">Urgency {p.urgency_score}/100</span>
        </div>
        <div className="max-w-md mb-3">
          <UrgencyBar score={p.urgency_score} />
        </div>
        <p className="text-gray-300 text-sm">{p.summary}</p>
      </div>

      {/* Profit Advisor */}
      {p.profit_advisor && (
        <div className={`rounded-xl p-5 border-2 mb-4 ${
          p.profit_advisor.verdict === "HOLD_FOR_TARGET"
            ? "bg-emerald-500/10 border-emerald-500/40"
            : p.profit_advisor.verdict === "SELL_NOW"
            ? "bg-red-500/10 border-red-500/40"
            : p.profit_advisor.verdict === "IN_LOSS"
            ? "bg-orange-500/10 border-orange-500/40"
            : "bg-blue-500/10 border-blue-500/40"
        }`}>
          <div className="flex items-center gap-3 mb-3">
            <span className={`text-xl ${
              p.profit_advisor.verdict === "HOLD_FOR_TARGET" ? "text-emerald-400"
                : p.profit_advisor.verdict === "SELL_NOW" ? "text-red-400"
                : p.profit_advisor.verdict === "IN_LOSS" ? "text-orange-400"
                : "text-blue-400"
            }`}>
              {p.profit_advisor.verdict === "HOLD_FOR_TARGET" ? "🚀" : p.profit_advisor.verdict === "SELL_NOW" ? "🔴" : p.profit_advisor.verdict === "IN_LOSS" ? "⚠️" : "🔵"}
            </span>
            <h3 className={`text-lg font-bold ${
              p.profit_advisor.verdict === "HOLD_FOR_TARGET" ? "text-emerald-400"
                : p.profit_advisor.verdict === "SELL_NOW" ? "text-red-400"
                : p.profit_advisor.verdict === "IN_LOSS" ? "text-orange-400"
                : "text-blue-400"
            }`}>
              {p.profit_advisor.verdict === "HOLD_FOR_TARGET" ? "DON'T SELL — HOLD FOR TARGET"
                : p.profit_advisor.verdict === "SELL_NOW" ? "SELL NOW — BOOK PROFITS"
                : p.profit_advisor.verdict === "TRAIL_STOP" ? "TRAIL YOUR STOP"
                : p.profit_advisor.verdict === "IN_LOSS" ? "POSITION IN LOSS"
                : "NO POSITION DATA"}
            </h3>
          </div>
          <p className="text-gray-200 text-sm mb-3">{p.profit_advisor.reasoning}</p>
          <div className="flex flex-wrap gap-4 text-sm">
            {p.profit_advisor.target_price != null && (
              <div>
                <span className="text-gray-500">Target: </span>
                <span className="text-white font-bold">₹{p.profit_advisor.target_price.toFixed(2)}</span>
                {p.profit_advisor.target_pnl_pct != null && (
                  <span className="text-emerald-400 ml-1">(+{p.profit_advisor.target_pnl_pct.toFixed(1)}%)</span>
                )}
              </div>
            )}
            {p.profit_advisor.stop_price != null && (
              <div>
                <span className="text-gray-500">Stop: </span>
                <span className="text-white font-bold">₹{p.profit_advisor.stop_price.toFixed(2)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Price Levels */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
        {[
          { label: "Entry", value: formatINR(p.entry_price) },
          { label: "Current", value: formatINR(p.current_price) },
          { label: "Stop Loss", value: p.stop_loss != null ? formatINR(p.stop_loss) : "—" },
          ...p.targets.map((t) => ({ label: t.label, value: `${formatINR(t.price)} (${t.pct > 0 ? "+" : ""}${t.pct.toFixed(1)}%)` })),
        ].map((item) => (
          <div key={item.label} className="bg-navy-900 rounded-xl p-3 border border-white/10 text-center">
            <div className="text-xs text-gray-500 uppercase">{item.label}</div>
            <div className="text-sm font-semibold text-white mt-1">{item.value}</div>
          </div>
        ))}
      </div>

      {/* P&L Card */}
      <div className="bg-navy-900 rounded-xl p-5 border border-white/10 mb-4">
        <h3 className="text-sm font-semibold text-gray-400 uppercase mb-3">Profit & Loss</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-gray-500">Invested</div>
            <div className="text-white font-semibold">{formatINR(p.entry_price * p.quantity)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Current Value</div>
            <div className="text-white font-semibold">{formatINR(p.current_value)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">P&L ₹</div>
            <div className={`font-semibold ${p.pnl_abs >= 0 ? "text-emerald-400" : "text-red-400"}`}>
              {p.pnl_abs >= 0 ? "+" : ""}
              {formatINR(p.pnl_abs)}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500">P&L %</div>
            <div className={`font-semibold ${p.pnl_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
              {p.pnl_pct >= 0 ? "+" : ""}
              {p.pnl_pct.toFixed(2)}%
            </div>
          </div>
        </div>
      </div>

      {/* Reasons */}
      <div className="bg-navy-900 rounded-xl p-5 border border-white/10 mb-4">
        <h3 className="text-sm font-semibold text-gray-400 uppercase mb-3">Reasons</h3>
        <ul className="space-y-1.5">
          {p.reasons.map((r, i) => (
            <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
              <span className="text-gray-500 mt-0.5">•</span>
              {r}
            </li>
          ))}
        </ul>
      </div>

      {/* Signal Breakdown */}
      <div className="space-y-3 mb-4">
        <SignalSection title="Technical Signals" signals={p.signals.technical} />
        <SignalSection title="Fundamental Signals" signals={p.signals.fundamental} />
        <SignalSection title="Valuation Signals" signals={p.signals.valuation} />
      </div>

      {/* Suggested Action + Portfolio Weight */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-navy-900 rounded-xl p-5 border border-white/10">
          <h3 className="text-sm font-semibold text-gray-400 uppercase mb-2">Suggested Action</h3>
          <p className={`font-bold ${c.text}`}>{p.suggested_action}</p>
        </div>
        <div className="bg-navy-900 rounded-xl p-5 border border-white/10">
          <h3 className="text-sm font-semibold text-gray-400 uppercase mb-2">Portfolio Weight</h3>
          <div className="flex items-center gap-3">
            <div className="text-2xl font-bold text-white">{p.portfolio_weight.toFixed(1)}%</div>
            <div className="flex-1">
              <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full"
                  style={{ width: `${Math.min(p.portfolio_weight, 100)}%` }}
                />
              </div>
            </div>
          </div>
          {p.risk_reward != null && (
            <div className="text-xs text-gray-500 mt-2">Risk/Reward: {p.risk_reward.toFixed(2)}:1</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────

export default function ExitPlanningPage() {
  const [positions, setPositions] = useState<PositionExitAnalysis[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("urgency");
  const [tolerance, setTolerance] = useState(15);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/exit-planning?tolerance=${tolerance}`);
      if (!res.ok) throw new Error((await res.json()).error || res.statusText);
      const data = await res.json();
      setPositions(data.positions || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tolerance]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedPos = positions.find((p) => p.ticker === selected) || null;

  return (
    <div className="min-h-screen bg-navy-950 text-white p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">Exit Intelligence</h1>
      <p className="text-gray-400 text-sm mb-6">
        Unified position exit analysis — technical signals, fundamental review, and actionable levels.
      </p>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl px-4 py-3 mb-4 text-sm">
          {error}
        </div>
      )}

      {selectedPos ? (
        <DeepDive position={selectedPos} onBack={() => setSelected(null)} />
      ) : (
        <HoldingsGrid
          positions={positions}
          sortKey={sortKey}
          onSortChange={setSortKey}
          tolerance={tolerance}
          onToleranceChange={setTolerance}
          onSelect={setSelected}
          loading={loading}
        />
      )}
    </div>
  );
}
