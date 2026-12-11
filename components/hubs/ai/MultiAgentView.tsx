"use client";

import { useState, useEffect } from "react";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface AgentOutput {
  agent: string; ticker: string; confidence: number; signal: string;
  score: number; findings: string[]; risks: string[]; method: "llm" | "deterministic"; model?: string;
}

interface AgentConflict { agents: [string, string]; disagreement: string; resolution: string; }

interface OrchestratorResult {
  ticker: string; agents: AgentOutput[];
  consensus_signal: string; consensus_confidence: number; consensus_score: number;
  conflicts: AgentConflict[]; final_reasoning: string;
  key_findings: string[]; key_risks: string[];
  agent_agreement_pct: number;
  strongest_signal: { agent: string; signal: string; confidence: number };
  weakest_signal: { agent: string; signal: string; confidence: number };
  recommended_action: string;
}

const AGENT_COLORS: Record<string, string> = {
  technical: "text-blue-400", fundamental: "text-green-400", valuation: "text-purple-400",
  risk: "text-red-400", macro: "text-teal-400", portfolio: "text-gold-500",
  dividend: "text-yellow-400", research: "text-indigo-400", news: "text-orange-400", sentiment: "text-pink-400",
};

export default function MultiAgentView({ initialTicker = "" }: { initialTicker?: string }) {
  const [ticker, setTicker] = useState(initialTicker);
  const [result, setResult] = useState<OrchestratorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);

  async function analyze(sym?: string) {
    const target = (sym ?? ticker).trim().toUpperCase();
    if (!target) return;
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`/api/multi-agent?ticker=${encodeURIComponent(target)}`);
      setResult(await res.json());
    } catch { /* ignore */ }
    setLoading(false);
  }

  useEffect(() => {
    if (initialTicker) {
      setTicker(initialTicker);
      analyze(initialTicker);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTicker]);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-navy-950 dark:text-white">Multi-Agent AI Analysis</h2>
        <p className="text-sm text-slate-400">Independent specialist roles review the stock, then an orchestrator resolves conflicts and builds consensus. Model-backed agents are marked below; deterministic fallbacks remain available.</p>
      </div>

      <div className="flex gap-2 mb-6">
        <div className="w-56">
          <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="Enter ticker (e.g. TCS)"
            className="px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm w-full" />
        </div>
        <button onClick={() => analyze()} disabled={loading} className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-6 py-2.5 rounded-xl text-sm">
          {loading ? "Running 10 Agents…" : "Run Analysis"}
        </button>
      </div>

      {loading && (
        <div className="text-center py-16">
          <div className="text-slate-400 animate-pulse">Running 10 AI agents in parallel… This may take a moment.</div>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          <div className={`rounded-xl p-6 border ${result.consensus_signal === "bullish" ? "bg-green-500/5 border-green-500/20" : result.consensus_signal === "bearish" ? "bg-red-500/5 border-red-500/20" : "bg-navy-800 border-navy-700"}`}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-xl font-bold text-navy-950 dark:text-white">{result.ticker} — Consensus</h3>
                <div className="flex items-center gap-3 mt-1">
                  <span className={`text-sm font-bold px-3 py-1 rounded-xl ${result.recommended_action === "BUY" ? "bg-green-500/20 text-green-400" : result.recommended_action === "SELL" ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>{result.recommended_action}</span>
                  <span className={`text-sm capitalize ${result.consensus_signal === "bullish" ? "text-green-400" : result.consensus_signal === "bearish" ? "text-red-400" : "text-yellow-400"}`}>{result.consensus_signal}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-gold-500">{result.consensus_score}</div>
                <div className="text-xs text-slate-400">{result.consensus_confidence}% confidence</div>
              </div>
            </div>
            <div className="text-sm text-slate-300 mb-3">{result.final_reasoning}</div>
            <div className="text-xs text-slate-500">{result.agent_agreement_pct}% agent agreement</div>
          </div>

          <div>
            <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Agent Outputs ({result.agents.length})</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {result.agents.map(agent => (
                <button key={agent.agent} onClick={() => setExpandedAgent(expandedAgent === agent.agent ? null : agent.agent)}
                  className={`text-left p-3 rounded-xl border transition-all ${expandedAgent === agent.agent ? "bg-gold-500/10 border-gold-500/30" : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700 hover:border-gold-500/20"}`}>
                  <div className={`text-xs font-bold capitalize ${AGENT_COLORS[agent.agent] ?? "text-slate-300"}`}>{agent.agent}</div>
                  <div className="text-lg font-bold text-navy-950 dark:text-white mt-1">{agent.score}</div>
                  <div className={`text-[10px] capitalize ${agent.signal === "bullish" ? "text-green-400" : agent.signal === "bearish" ? "text-red-400" : "text-slate-400"}`}>{agent.signal}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{agent.confidence}% conf · <span className={agent.method === "llm" ? "text-emerald-400" : "text-slate-500"}>{agent.method === "llm" ? "LLM" : "fallback"}</span></div>
                </button>
              ))}
            </div>
          </div>

          {expandedAgent && (() => {
            const agent = result.agents.find(a => a.agent === expandedAgent);
            if (!agent) return null;
            return (
              <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5">
                <h3 className={`font-bold capitalize ${AGENT_COLORS[agent.agent]}`}>{agent.agent} Agent</h3>
                <div className="grid grid-cols-2 gap-4 mt-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-1">Findings</div>
                    {agent.findings.map((f, i) => <div key={i} className="text-xs text-slate-300 mb-1">+ {f}</div>)}
                    {agent.findings.length === 0 && <div className="text-xs text-slate-500">No specific findings</div>}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-1">Risks</div>
                    {agent.risks.map((r, i) => <div key={i} className="text-xs text-slate-300 mb-1">- {r}</div>)}
                    {agent.risks.length === 0 && <div className="text-xs text-slate-500">No risks identified</div>}
                  </div>
                </div>
              </div>
            );
          })()}

          {result.conflicts.length > 0 && (
            <div>
              <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Agent Conflicts ({result.conflicts.length})</h3>
              <div className="space-y-2">
                {result.conflicts.map((c, i) => (
                  <div key={i} className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4">
                    <div className="text-sm text-yellow-400 font-medium">{c.agents.join(" vs ")}</div>
                    <div className="text-xs text-slate-300 mt-1">{c.disagreement}</div>
                    <div className="text-xs text-gold-500 mt-1">Resolution: {c.resolution}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5">
              <h3 className="font-semibold text-green-400 mb-3">Key Findings</h3>
              {result.key_findings.map((f, i) => <div key={i} className="text-xs text-slate-300 mb-1">{f}</div>)}
            </div>
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-5">
              <h3 className="font-semibold text-red-400 mb-3">Key Risks</h3>
              {result.key_risks.map((r, i) => <div key={i} className="text-xs text-slate-300 mb-1">{r}</div>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
