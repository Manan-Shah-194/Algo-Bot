import { runAgent, ALL_AGENTS } from "./agents";
import { computeScoring, type ScoringResult } from "../scoring";
import type { AgentOutput, AgentConflict, OrchestratorResult, MultiAgentConfig, AgentType } from "./types";

export async function orchestrate(config: MultiAgentConfig): Promise<OrchestratorResult> {
  const agents = config.agents ?? ALL_AGENTS;
  const ticker = config.ticker;

  let scoring: ScoringResult | null = null;
  try {
    scoring = await computeScoring(ticker);
  } catch {}

  const outputs = await Promise.all(agents.map(a => runAgent(a, ticker, scoring)));

  const conflicts = detectConflicts(outputs);
  const consensus = buildConsensus(outputs);
  const findings = mergeFindings(outputs);
  const risks = mergeRisks(outputs);

  const sorted = [...outputs].sort((a, b) => b.confidence - a.confidence);
  const strongest = sorted[0];
  const weakest = sorted[sorted.length - 1];

  const bullish = outputs.filter(o => o.signal === "bullish").length;
  const bearish = outputs.filter(o => o.signal === "bearish").length;
  const agreement = Math.round((Math.max(bullish, bearish, outputs.length - bullish - bearish) / outputs.length) * 100);

  const action = consensus.signal === "bullish" && consensus.confidence > 60 ? "BUY"
    : consensus.signal === "bearish" && consensus.confidence > 60 ? "SELL" : "HOLD";

  const reasoning = buildReasoning(outputs, conflicts, consensus, action);

  return {
    ticker,
    agents: outputs,
    consensus_signal: consensus.signal,
    consensus_confidence: consensus.confidence,
    consensus_score: consensus.score,
    conflicts,
    final_reasoning: reasoning,
    key_findings: findings,
    key_risks: risks,
    agent_agreement_pct: agreement,
    strongest_signal: { agent: strongest.agent, signal: strongest.signal, confidence: strongest.confidence },
    weakest_signal: { agent: weakest.agent, signal: weakest.signal, confidence: weakest.confidence },
    recommended_action: action,
    data_sources: outputs.map(o => o.agent),
  };
}

function detectConflicts(outputs: AgentOutput[]): AgentConflict[] {
  const conflicts: AgentConflict[] = [];

  for (let i = 0; i < outputs.length; i++) {
    for (let j = i + 1; j < outputs.length; j++) {
      const a = outputs[i], b = outputs[j];
      if ((a.signal === "bullish" && b.signal === "bearish") || (a.signal === "bearish" && b.signal === "bullish")) {
        conflicts.push({
          agents: [a.agent, b.agent],
          disagreement: `${a.agent} says ${a.signal} (${a.score}) while ${b.agent} says ${b.signal} (${b.score})`,
          resolution: a.confidence > b.confidence
            ? `Deferring to ${a.agent} (higher confidence: ${a.confidence}%)`
            : `Deferring to ${b.agent} (higher confidence: ${b.confidence}%)`,
        });
      }
    }
  }

  return conflicts;
}

function buildConsensus(outputs: AgentOutput[]): { signal: "bullish" | "bearish" | "neutral" | "mixed"; confidence: number; score: number } {
  let totalWeight = 0;
  let weightedScore = 0;
  let bullishWeight = 0;
  let bearishWeight = 0;
  let neutralWeight = 0;

  for (const o of outputs) {
    const w = o.confidence / 100;
    totalWeight += w;
    weightedScore += o.score * w;
    if (o.signal === "bullish") bullishWeight += w;
    else if (o.signal === "bearish") bearishWeight += w;
    else neutralWeight += w;
  }

  const score = totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 50;
  const confidence = Math.round((totalWeight / outputs.length) * 100);

  let signal: "bullish" | "bearish" | "neutral" | "mixed";
  if (bullishWeight > bearishWeight * 1.5 && bullishWeight > neutralWeight) signal = "bullish";
  else if (bearishWeight > bullishWeight * 1.5 && bearishWeight > neutralWeight) signal = "bearish";
  else if (bullishWeight > 0 && bearishWeight > 0 && Math.abs(bullishWeight - bearishWeight) < 0.3) signal = "mixed";
  else signal = "neutral";

  return { signal, confidence, score };
}

function mergeFindings(outputs: AgentOutput[]): string[] {
  const findings: string[] = [];
  for (const o of outputs) {
    for (const f of o.findings.slice(0, 2)) {
      findings.push(`[${o.agent}] ${f}`);
    }
  }
  return findings.slice(0, 15);
}

function mergeRisks(outputs: AgentOutput[]): string[] {
  const risks: string[] = [];
  for (const o of outputs) {
    for (const r of o.risks.slice(0, 1)) {
      risks.push(`[${o.agent}] ${r}`);
    }
  }
  return risks.slice(0, 10);
}

function buildReasoning(outputs: AgentOutput[], conflicts: AgentConflict[], consensus: { signal: string; confidence: number; score: number }, action: string): string {
  const parts: string[] = [];

  const llmAgents = outputs.filter(o => o.method === "llm").length;
  parts.push(`${llmAgents > 0 ? "LLM specialist" : "Deterministic specialist"} analysis with ${outputs.length} agents (${llmAgents} model-backed).`);
  parts.push(`Consensus: ${consensus.signal} with ${consensus.confidence}% confidence (score: ${consensus.score}/100).`);

  if (conflicts.length > 0) {
    parts.push(`${conflicts.length} conflict(s) detected between agents.`);
    parts.push(conflicts[0].resolution);
  }

  const bullishAgents = outputs.filter(o => o.signal === "bullish").map(o => o.agent);
  const bearishAgents = outputs.filter(o => o.signal === "bearish").map(o => o.agent);

  if (bullishAgents.length > 0) parts.push(`Bullish: ${bullishAgents.join(", ")}.`);
  if (bearishAgents.length > 0) parts.push(`Bearish: ${bearishAgents.join(", ")}.`);

  parts.push(`Recommended action: ${action}.`);

  return parts.join(" ");
}
