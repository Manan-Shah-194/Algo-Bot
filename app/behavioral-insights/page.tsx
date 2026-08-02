"use client";

import { useState, useEffect, useCallback } from "react";

type Tab = "score" | "monthly" | "peer" | "coaching" | "leaderboard" | "lessons";

const TABS: { key: Tab; label: string }[] = [
  { key: "score", label: "Behavior Score" },
  { key: "monthly", label: "Monthly Report" },
  { key: "peer", label: "Peer Percentile" },
  { key: "coaching", label: "Coaching" },
  { key: "leaderboard", label: "Leaderboard" },
  { key: "lessons", label: "Lessons" },
];

export default function BehavioralInsightsPage() {
  const [tab, setTab] = useState<Tab>("score");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchTab = useCallback(async (t: Tab) => {
    setLoading(true);
    try {
      const map: Record<Tab, string> = {
        score: "overview",
        monthly: "monthly",
        peer: "peer-stats",
        coaching: "coaching",
        leaderboard: "leaderboard",
        lessons: "lessons",
      };
      const res = await fetch(`/api/behavioral?tab=${map[t]}`);
      setData(await res.json());
    } catch {
      setData(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchTab(tab); }, [tab, fetchTab]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a1628] to-[#1a1a2e] text-white p-4 md:p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">Behavioral Insights</h1>
      <p className="text-slate-400 text-sm mb-6">Understand your trading psychology and improve decision-making</p>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto pb-2 mb-6">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-1.5 rounded text-sm whitespace-nowrap transition-colors ${
              tab === t.key
                ? "bg-amber-500/20 text-amber-400 font-medium"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin h-8 w-8 border-2 border-amber-500 border-t-transparent rounded-full" />
        </div>
      ) : !data ? (
        <div className="text-center text-slate-400 py-20">No data available. Start tracking trades to see insights.</div>
      ) : (
        <>
          {tab === "score" && <ScoreTab data={data} />}
          {tab === "monthly" && <MonthlyTab data={data} />}
          {tab === "peer" && <PeerTab data={data} />}
          {tab === "coaching" && <CoachingTab data={data} />}
          {tab === "leaderboard" && <LeaderboardTab data={data} />}
          {tab === "lessons" && <LessonsTab data={data} />}
        </>
      )}
    </div>
  );
}

// ── Score Card Tab ──────────────────────────────────────────────────────────

function ScoreTab({ data }: { data: any }) {
  const analysis = data.analysis;
  const scores = analysis?.scores;
  if (!scores) return <EmptyState text="No behavior data yet. Log trades to see your score." />;

  const scoreItems = [
    { label: "Discipline", value: scores.discipline, color: "text-blue-400" },
    { label: "FOMO Control", value: scores.fomo, color: "text-purple-400" },
    { label: "Patience", value: scores.patience, color: "text-green-400" },
    { label: "Loss Management", value: scores.lossAversion, color: "text-red-400" },
  ];

  const patterns = analysis.patterns || [];

  return (
    <div className="space-y-6">
      {/* Overall Score */}
      <div className="bg-white/5 rounded-xl p-6 border border-white/10 text-center">
        <div className="text-5xl font-bold text-amber-400">{scores.overall}</div>
        <div className="text-slate-400 text-sm mt-1">Overall Behavior Score</div>
        <div className="text-xs text-slate-500 mt-1">
          Based on {analysis.totalTrades} trades | Win Rate: {analysis.winRate}%
        </div>
      </div>

      {/* 4-axis scores */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {scoreItems.map((s) => (
          <div key={s.label} className="bg-white/5 rounded-lg p-4 border border-white/10">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-400 mt-1">{s.label}</div>
            <div className="mt-2 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${s.value >= 70 ? "bg-green-500" : s.value >= 40 ? "bg-amber-500" : "bg-red-500"}`}
                style={{ width: `${s.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Detected Patterns */}
      {patterns.length > 0 && (
        <div className="bg-white/5 rounded-xl p-5 border border-white/10">
          <h3 className="font-semibold mb-3">Detected Patterns</h3>
          <div className="space-y-2">
            {patterns.map((p: any, i: number) => (
              <div
                key={i}
                className={`flex items-center gap-3 p-3 rounded-lg ${
                  p.detected ? "bg-red-500/10 border border-red-500/20" : "bg-green-500/10 border border-green-500/20"
                }`}
              >
                <span className={`text-lg ${p.detected ? "text-red-400" : "text-green-400"}`}>
                  {p.detected ? "⚠" : "✓"}
                </span>
                <div>
                  <div className="text-sm font-medium">{p.name}</div>
                  <div className="text-xs text-slate-400">{p.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Key Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Trades/Month" value={analysis.tradesPerMonth} />
        <StatCard label="Avg Holding" value={`${analysis.avgHoldingDays}d`} />
        <StatCard label="Profit Factor" value={analysis.profitFactor} />
        <StatCard label="Current Streak" value={`${analysis.currentStreak?.count || 0} ${analysis.currentStreak?.type || ""}`} />
      </div>
    </div>
  );
}

// ── Monthly Report Tab ──────────────────────────────────────────────────────

function MonthlyTab({ data }: { data: any }) {
  if (!data) return <EmptyState text="No monthly report data." />;

  return (
    <div className="space-y-6">
      <div className="bg-white/5 rounded-xl p-5 border border-white/10">
        <h3 className="font-semibold mb-2">Summary</h3>
        <p className="text-slate-300 text-sm">{data.summary}</p>
      </div>

      {data.scoreChange !== undefined && (
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Score Change" value={data.scoreChange > 0 ? `+${data.scoreChange}` : data.scoreChange} />
          <StatCard label="Improvement" value={data.improved ? "Yes" : "No"} />
          <StatCard label="Total Trades" value={data.totalTrades} />
        </div>
      )}

      {data.improvements?.length > 0 && (
        <div className="bg-green-500/10 rounded-xl p-5 border border-green-500/20">
          <h3 className="font-semibold text-green-400 mb-2">Improvements</h3>
          <ul className="space-y-1.5">
            {data.improvements.map((imp: string, i: number) => (
              <li key={i} className="text-sm text-slate-300 flex gap-2">
                <span className="text-green-400">+</span> {imp}
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.keyMetrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Object.entries(data.keyMetrics).map(([k, v]: [string, any]) => (
            <StatCard key={k} label={k.replace(/_/g, " ")} value={v} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Peer Percentile Tab ─────────────────────────────────────────────────────

function PeerTab({ data }: { data: any }) {
  if (!data?.rankings) return <EmptyState text="No peer data available." />;

  return (
    <div className="space-y-6">
      <div className="bg-white/5 rounded-xl p-5 border border-white/10 text-center">
        <div className="text-sm text-slate-400">Portfolio Bucket</div>
        <div className="text-xl font-bold text-amber-400 mt-1">{data.portfolioBucket}</div>
        <div className="text-xs text-slate-500 mt-1">Compared against {data.totalPeers} peers</div>
      </div>

      <div className="space-y-3">
        {data.rankings.map((r: any, i: number) => (
          <div key={i} className="bg-white/5 rounded-lg p-4 border border-white/10">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium">{r.metric}</span>
              <span className={`text-sm font-bold ${r.percentile >= 50 ? "text-green-400" : "text-red-400"}`}>
                {r.label}
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span>You: <span className="text-white font-medium">{r.userValue}</span></span>
              <span>Cohort Avg: <span className="text-white">{r.cohortAvg}</span></span>
            </div>
            <div className="mt-2 h-2 bg-white/10 rounded-full overflow-hidden relative">
              <div
                className={`h-full rounded-full ${r.percentile >= 50 ? "bg-green-500" : "bg-amber-500"}`}
                style={{ width: `${r.percentile}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Coaching Tab ────────────────────────────────────────────────────────────

function CoachingTab({ data }: { data: any }) {
  const insights = Array.isArray(data) ? data : data?.insights || [];
  if (insights.length === 0) return <EmptyState text="No coaching insights yet." />;

  const severityColors: Record<string, string> = {
    critical: "border-red-500/30 bg-red-500/10",
    warning: "border-amber-500/30 bg-amber-500/10",
    info: "border-blue-500/30 bg-blue-500/10",
  };
  const severityDot: Record<string, string> = {
    critical: "bg-red-500",
    warning: "bg-amber-500",
    info: "bg-blue-500",
  };

  return (
    <div className="space-y-3">
      {insights.map((ins: any, i: number) => (
        <div key={i} className={`rounded-lg p-4 border ${severityColors[ins.severity] || severityColors.info}`}>
          <div className="flex items-center gap-2 mb-1.5">
            <span className={`w-2 h-2 rounded-full ${severityDot[ins.severity] || severityDot.info}`} />
            <span className="text-sm font-medium">{ins.title || ins.type}</span>
            <span className="text-xs text-slate-500 ml-auto capitalize">{ins.severity}</span>
          </div>
          <p className="text-sm text-slate-300">{ins.message}</p>
          {ins.suggestion && <p className="text-xs text-slate-400 mt-1.5 italic">{ins.suggestion}</p>}
        </div>
      ))}
    </div>
  );
}

// ── Leaderboard Tab ─────────────────────────────────────────────────────────

function LeaderboardTab({ data }: { data: any }) {
  if (!data?.entries) return <EmptyState text="Leaderboard not available." />;

  return (
    <div className="space-y-4">
      <div className="text-xs text-slate-400">
        Timeframe: <span className="text-white">{(data.timeframe || "").replace(/_/g, " ")}</span>
      </div>

      <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-slate-400">
              <th className="p-3 text-left">#</th>
              <th className="p-3 text-left">User</th>
              <th className="p-3 text-right">Return %</th>
              <th className="p-3 text-right hidden md:table-cell">Sharpe</th>
              <th className="p-3 text-right hidden md:table-cell">Win Rate</th>
              <th className="p-3 text-right">Size</th>
            </tr>
          </thead>
          <tbody>
            {data.entries.map((e: any) => (
              <tr key={e.rank} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-3 font-medium">
                  {e.rank <= 3 ? ["🥇", "🥈", "🥉"][e.rank - 1] : e.rank}
                </td>
                <td className="p-3 font-mono text-xs">{e.userHash}</td>
                <td className="p-3 text-right text-green-400 font-medium">+{e.returnPct}%</td>
                <td className="p-3 text-right hidden md:table-cell">{e.sharpe}</td>
                <td className="p-3 text-right hidden md:table-cell">{e.winRate}%</td>
                <td className="p-3 text-right text-xs text-slate-400">{e.portfolioSize}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!data.userIncluded && (
        <p className="text-xs text-slate-500 text-center">
          You are not on the leaderboard. Opt in from settings to compare your performance.
        </p>
      )}
    </div>
  );
}

// ── Lessons Tab ─────────────────────────────────────────────────────────────

function LessonsTab({ data }: { data: any }) {
  if (!data) return <EmptyState text="No lessons data." />;

  return (
    <div className="space-y-6">
      <div className="bg-white/5 rounded-xl p-5 border border-white/10">
        <h3 className="font-semibold mb-2">Summary — {data.month}</h3>
        <p className="text-sm text-slate-300">{data.summary}</p>
      </div>

      {data.costBreakdown?.length > 0 && (
        <div className="bg-red-500/10 rounded-xl p-5 border border-red-500/20">
          <h3 className="font-semibold text-red-400 mb-3">Cost of Mistakes</h3>
          <div className="space-y-2">
            {data.costBreakdown.map((c: any, i: number) => (
              <div key={i} className="flex justify-between text-sm">
                <span className="text-slate-300">{c.category} ({c.trades} trades)</span>
                <span className="text-red-400 font-medium">₹{c.cost}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {data.successStories?.length > 0 && (
        <div className="bg-green-500/10 rounded-xl p-5 border border-green-500/20">
          <h3 className="font-semibold text-green-400 mb-3">Success Stories</h3>
          <ul className="space-y-1.5">
            {data.successStories.map((s: string, i: number) => (
              <li key={i} className="text-sm text-slate-300">{s}</li>
            ))}
          </ul>
        </div>
      )}

      {data.suggestions?.length > 0 && (
        <div className="bg-amber-500/10 rounded-xl p-5 border border-amber-500/20">
          <h3 className="font-semibold text-amber-400 mb-3">Suggestions</h3>
          <ul className="space-y-1.5">
            {data.suggestions.map((s: string, i: number) => (
              <li key={i} className="text-sm text-slate-300">{s}</li>
            ))}
          </ul>
        </div>
      )}

      {data.lessons?.length > 0 && (
        <div className="bg-white/5 rounded-xl p-5 border border-white/10">
          <h3 className="font-semibold mb-3">All Lessons ({data.totalLessons})</h3>
          <div className="space-y-2">
            {data.lessons.map((l: any) => (
              <div key={l.id} className="p-3 rounded-lg bg-white/5 border border-white/5">
                <div className="text-sm">{l.lessonText || l.lesson_text}</div>
                <div className="flex gap-3 mt-1.5 text-xs text-slate-400">
                  {(l.relatedTicker || l.related_ticker) && (
                    <span className="text-amber-400">{l.relatedTicker || l.related_ticker}</span>
                  )}
                  <span>{l.lessonDate || l.lesson_date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared Components ───────────────────────────────────────────────────────

function StatCard({ label, value }: { label: string; value: any }) {
  return (
    <div className="bg-white/5 rounded-lg p-3 border border-white/10">
      <div className="text-lg font-bold">{value}</div>
      <div className="text-xs text-slate-400 capitalize">{label}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="text-center text-slate-400 py-20 text-sm">{text}</div>;
}
