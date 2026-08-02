"use client";

import { useState, useEffect } from "react";

type Section = "patterns" | "ichimoku" | "elliott" | "volume";

const SECTIONS: { key: Section; label: string }[] = [
  { key: "patterns", label: "Chart Patterns" },
  { key: "ichimoku", label: "Ichimoku Cloud" },
  { key: "elliott", label: "Elliott Waves" },
  { key: "volume", label: "Volume Profile" },
];

export default function ChartPatterns({ symbol }: { symbol: string }) {
  const [section, setSection] = useState<Section>("patterns");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!symbol) return;
    setLoading(true);
    setData(null);
    fetch(`/api/patterns?tab=${section}&ticker=${encodeURIComponent(symbol)}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [symbol, section]);

  return (
    <div className="bg-white/5 rounded-xl border border-white/10 p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-lg">Technical Analysis</h3>
        <div className="flex gap-1">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                section === s.key
                  ? "bg-amber-500/20 text-amber-400 font-medium"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-6 w-6 border-2 border-amber-500 border-t-transparent rounded-full" />
        </div>
      ) : !data || data.error ? (
        <div className="text-center text-slate-500 py-8 text-sm">{data?.error || "No data available"}</div>
      ) : (
        <>
          {section === "patterns" && <PatternsSection data={data} />}
          {section === "ichimoku" && <IchimokuSection data={data} />}
          {section === "elliott" && <ElliottSection data={data} />}
          {section === "volume" && <VolumeSection data={data} />}
        </>
      )}
    </div>
  );
}

// ── Patterns Section ────────────────────────────────────────────────────────

function PatternsSection({ data }: { data: any[] }) {
  if (!Array.isArray(data) || data.length === 0) {
    return <div className="text-slate-500 text-sm text-center py-6">No patterns detected in recent price history.</div>;
  }

  return (
    <div className="space-y-2">
      {data.map((p: any, i: number) => (
        <div
          key={i}
          className={`p-3 rounded-lg border ${
            p.direction === "bullish"
              ? "bg-green-500/5 border-green-500/20"
              : "bg-red-500/5 border-red-500/20"
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                p.direction === "bullish" ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"
              }`}>
                {p.direction === "bullish" ? "BULLISH" : "BEARISH"}
              </span>
              <span className="font-medium text-sm">{p.patternType || p.pattern_type}</span>
            </div>
            <ConfidenceBadge value={p.confidence} />
          </div>

          <div className="grid grid-cols-4 gap-3 text-xs mt-2">
            <div>
              <span className="text-slate-500">Target</span>
              <div className="text-white font-medium">₹{fmt(p.targetPrice || p.target_price)}</div>
            </div>
            <div>
              <span className="text-slate-500">Stop Loss</span>
              <div className="text-red-400 font-medium">₹{fmt(p.stopLoss || p.stop_loss)}</div>
            </div>
            <div>
              <span className="text-slate-500">Breakout</span>
              <div className="text-amber-400 font-medium">₹{fmt(p.breakoutPrice || p.breakout_price)}</div>
            </div>
            <div>
              <span className="text-slate-500">Formation</span>
              <div className="text-white">{p.daysToFormation || p.days_to_formation}d</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Ichimoku Section ────────────────────────────────────────────────────────

function IchimokuSection({ data }: { data: any }) {
  const cloud = data.cloud;
  const signals = data.signals || [];
  const sr = data.sr;
  const latest = data.latestValues;

  return (
    <div className="space-y-4">
      {/* Cloud Status */}
      <div className={`p-4 rounded-lg border ${
        cloud?.cloudColor === "green" ? "bg-green-500/5 border-green-500/20" : "bg-red-500/5 border-red-500/20"
      }`}>
        <div className="flex items-center gap-2 mb-2">
          <span className={`w-3 h-3 rounded-full ${cloud?.cloudColor === "green" ? "bg-green-500" : "bg-red-500"}`} />
          <span className="font-medium text-sm">
            {cloud?.cloudColor === "green" ? "Bullish" : "Bearish"} Cloud — Price {cloud?.pricePosition}
          </span>
          <span className="text-xs text-slate-500 ml-auto">{cloud?.cloudStrength} strength</span>
        </div>
        <p className="text-xs text-slate-400">{cloud?.summary}</p>
      </div>

      {/* Latest Values */}
      {latest && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          <MiniStat label="Tenkan" value={fmt(latest.tenkan)} color="text-blue-400" />
          <MiniStat label="Kijun" value={fmt(latest.kijun)} color="text-red-400" />
          <MiniStat label="Span A" value={fmt(latest.senkouA)} color="text-green-400" />
          <MiniStat label="Span B" value={fmt(latest.senkouB)} color="text-purple-400" />
          <MiniStat label="Chikou" value={fmt(latest.chikou)} color="text-amber-400" />
          <MiniStat label="Close" value={fmt(latest.close)} color="text-white" />
        </div>
      )}

      {/* Signals */}
      {signals.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs text-slate-500 font-medium">Active Signals</div>
          {signals.map((s: any, i: number) => (
            <div key={i} className={`flex items-center gap-2 p-2 rounded text-xs ${
              s.direction === "bullish" ? "bg-green-500/10" : "bg-red-500/10"
            }`}>
              <span className={`font-medium ${s.direction === "bullish" ? "text-green-400" : "text-red-400"}`}>
                {s.type}
              </span>
              <span className="text-slate-400 flex-1">{s.description}</span>
              <span className="text-slate-500 capitalize">{s.strength}</span>
            </div>
          ))}
        </div>
      )}

      {/* S/R */}
      {sr && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <MiniStat label="Support" value={`₹${fmt(sr.support)}`} color="text-green-400" />
          <MiniStat label="Resistance" value={`₹${fmt(sr.resistance)}`} color="text-red-400" />
          <MiniStat label="Dyn. Support" value={`₹${fmt(sr.dynamicSupport)}`} color="text-green-300" />
          <MiniStat label="Dyn. Resistance" value={`₹${fmt(sr.dynamicResistance)}`} color="text-red-300" />
        </div>
      )}
    </div>
  );
}

// ── Elliott Section ─────────────────────────────────────────────────────────

function ElliottSection({ data }: { data: any }) {
  const result = data.result;
  const projection = data.projection;
  const stats = data.stats;

  if (!result) {
    return <div className="text-slate-500 text-sm text-center py-6">No Elliott Wave pattern detected.</div>;
  }

  return (
    <div className="space-y-4">
      {/* Current Wave */}
      <div className="bg-white/5 p-4 rounded-lg border border-white/10 text-center">
        <div className="text-3xl font-bold text-amber-400">
          Wave {result.currentWave}
        </div>
        <div className="text-sm text-slate-400 mt-1">
          {result.waveStructure === "12345" ? "Impulse Pattern" : "Corrective Pattern (ABC)"}
        </div>
        <div className="text-xs text-slate-500 mt-1">Confidence: {result.confidence}%</div>
      </div>

      {/* Summary & Projection */}
      <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 text-sm text-slate-300">
        {result.summary}
      </div>

      {projection && projection.targetPrice > 0 && (
        <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
          <div className="text-xs text-slate-500 mb-1">Projection</div>
          <div className="text-sm text-white font-medium">Target: ₹{fmt(projection.targetPrice)}</div>
          <div className="text-xs text-slate-400 mt-1">{projection.summary}</div>
        </div>
      )}

      {/* Wave Points */}
      {result.waves?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-500">
                <th className="p-2 text-left">Wave</th>
                <th className="p-2 text-right">Price</th>
                <th className="p-2 text-right">Date</th>
              </tr>
            </thead>
            <tbody>
              {result.waves.map((w: any, i: number) => {
                const labels = result.waveStructure === "12345"
                  ? ["Start", "1", "2", "3", "4", "5"]
                  : ["Start", "A", "B", "C"];
                return (
                  <tr key={i} className="border-b border-white/5">
                    <td className="p-2 font-medium">{labels[i] || i}</td>
                    <td className="p-2 text-right">₹{fmt(w.price)}</td>
                    <td className="p-2 text-right text-slate-400">{w.date}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Fibonacci Levels */}
      {result.retracementLevels?.length > 0 && (
        <div>
          <div className="text-xs text-slate-500 font-medium mb-2">Fibonacci Levels</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5">
            {result.retracementLevels.slice(0, 8).map((l: any, i: number) => (
              <div key={i} className="bg-white/5 rounded p-2 text-xs">
                <span className="text-slate-500">{l.level}</span>
                <span className="text-white ml-2 font-medium">₹{fmt(l.price)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Wave Ratios */}
      {stats && Object.keys(stats).length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {Object.entries(stats).map(([k, v]: [string, any]) => (
            <MiniStat key={k} label={k.replace(/_/g, " ")} value={v} color="text-white" />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Volume Profile Section ──────────────────────────────────────────────────

function VolumeSection({ data }: { data: any }) {
  const poc = data.poc;
  const va = data.valueArea;
  const nodes = data.nodes || [];
  const profile = data.profile;

  if (!poc) {
    return <div className="text-slate-500 text-sm text-center py-6">No volume profile data.</div>;
  }

  const maxVol = profile?.bins ? Math.max(...profile.bins.map((b: any) => b.volume)) : 1;

  return (
    <div className="space-y-4">
      {/* POC & Value Area */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3">
          <div className="text-xs text-slate-500">Point of Control</div>
          <div className="text-lg font-bold text-amber-400">₹{fmt(poc.pocPrice)}</div>
          <div className="text-xs text-slate-400 mt-1">{poc.significance?.split(".")[0]}</div>
        </div>
        <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3">
          <div className="text-xs text-slate-500">Value Area (70%)</div>
          <div className="text-sm font-medium text-blue-400">
            ₹{fmt(va.valueAreaLow)} — ₹{fmt(va.valueAreaHigh)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Width: ₹{fmt(va.vaWidth)}</div>
        </div>
      </div>

      {/* Volume Histogram */}
      {profile?.bins?.length > 0 && (
        <div>
          <div className="text-xs text-slate-500 font-medium mb-2">Volume Distribution</div>
          <div className="space-y-0.5 max-h-48 overflow-y-auto">
            {profile.bins
              .filter((_: any, i: number) => i % Math.max(1, Math.floor(profile.bins.length / 25)) === 0)
              .reverse()
              .map((bin: any, i: number) => {
                const isPOC = Math.abs(bin.priceLevel - poc.pocPrice) < profile.binSize;
                const inVA = bin.priceLevel >= va.valueAreaLow && bin.priceLevel <= va.valueAreaHigh;
                return (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-16 text-right text-slate-400 shrink-0">₹{fmt(bin.priceLevel)}</span>
                    <div className="flex-1 h-3 bg-white/5 rounded overflow-hidden">
                      <div
                        className={`h-full rounded ${
                          isPOC ? "bg-amber-500" : inVA ? "bg-blue-500/60" : "bg-white/20"
                        }`}
                        style={{ width: `${(bin.volume / maxVol) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Volume Nodes */}
      {nodes.length > 0 && (
        <div>
          <div className="text-xs text-slate-500 font-medium mb-2">Key Volume Nodes</div>
          <div className="space-y-1">
            {nodes.slice(0, 6).map((n: any, i: number) => (
              <div key={i} className={`flex items-center justify-between p-2 rounded text-xs ${
                n.type === "support" ? "bg-green-500/5" : n.type === "resistance" ? "bg-red-500/5" : "bg-amber-500/5"
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${
                    n.type === "support" ? "bg-green-500" : n.type === "resistance" ? "bg-red-500" : "bg-amber-500"
                  }`} />
                  <span className="capitalize text-slate-300">{n.type.replace("_", " ")}</span>
                </div>
                <span className="text-white font-medium">₹{fmt(n.price)}</span>
                <span className="text-slate-500 capitalize">{n.strength}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared Components ───────────────────────────────────────────────────────

function ConfidenceBadge({ value }: { value: number }) {
  const color = value >= 75 ? "text-green-400" : value >= 50 ? "text-amber-400" : "text-red-400";
  return <span className={`text-xs font-medium ${color}`}>{value}%</span>;
}

function MiniStat({ label, value, color }: { label: string; value: any; color: string }) {
  return (
    <div className="bg-white/5 rounded p-2">
      <div className={`text-sm font-medium ${color}`}>{value}</div>
      <div className="text-[10px] text-slate-500 capitalize">{label}</div>
    </div>
  );
}

function fmt(n: number | undefined | null): string {
  if (n == null || isNaN(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
