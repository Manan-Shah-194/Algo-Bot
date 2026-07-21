// Research Report Generator — converts ResearchWorkspace into professional reports.
// Supports markdown output with optional LLM-enhanced summaries.
// Never invents data — only formats and summarizes existing engine outputs.

import type { ResearchWorkspace } from "./types";
import { renderAllSections, DEFAULT_SECTIONS, type ReportSection, type SectionOutput } from "./templates";
import { generateResponse, type LLMMessage } from "../chatbot/llm";

export interface ReportOptions {
  sections?: ReportSection[];
  includeTableOfContents?: boolean;
  includeDisclaimer?: boolean;
  enhanceWithLLM?: boolean;
  format?: "markdown" | "structured";
}

export interface GeneratedReport {
  ticker: string;
  title: string;
  format: "markdown" | "structured";
  content: string;
  sections: SectionOutput[];
  generated_at: string;
  enhanced: boolean;
}

export async function generateReport(
  workspace: ResearchWorkspace,
  options: ReportOptions = {}
): Promise<GeneratedReport> {
  const {
    sections = DEFAULT_SECTIONS,
    includeTableOfContents = true,
    includeDisclaimer = true,
    enhanceWithLLM = false,
    format = "markdown",
  } = options;

  const renderedSections = renderAllSections(workspace, sections);

  let content: string;
  if (format === "structured") {
    content = buildStructuredReport(workspace, renderedSections, includeTableOfContents, includeDisclaimer);
  } else {
    content = buildMarkdownReport(workspace, renderedSections, includeTableOfContents, includeDisclaimer);
  }

  let enhanced = false;
  if (enhanceWithLLM) {
    try {
      content = await enhanceReport(workspace, content);
      enhanced = true;
    } catch (e) {
      console.error("LLM report enhancement failed, using unenhanced:", e);
    }
  }

  return {
    ticker: workspace.ticker,
    title: `Investment Research Report — ${workspace.ticker}`,
    format,
    content,
    sections: renderedSections,
    generated_at: new Date().toISOString(),
    enhanced,
  };
}

function buildMarkdownReport(
  ws: ResearchWorkspace,
  sections: SectionOutput[],
  includeToc: boolean,
  includeDisclaimer: boolean
): string {
  const lines: string[] = [];

  // Header
  lines.push(`# Investment Research Report — ${ws.ticker}`);
  lines.push("");
  lines.push(`*Generated: ${new Date(ws.generated_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}*`);
  lines.push("");

  // Table of contents
  if (includeToc) {
    lines.push("## Table of Contents");
    lines.push("");
    sections.forEach((s, i) => {
      if (s.available) {
        lines.push(`${i + 1}. [${s.title}](#${s.id})`);
      }
    });
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Sections
  for (const section of sections) {
    if (!section.available) continue;
    lines.push(`## ${section.title}`);
    lines.push("");
    lines.push(section.content);
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Disclaimer
  if (includeDisclaimer) {
    lines.push("## Disclaimer");
    lines.push("");
    lines.push("This report is generated automatically by the Stock Advisor platform's analysis engines. All recommendations, scores, and metrics are produced by the platform's Recommendation Engine, Technical Intelligence, Fundamental Intelligence, and other internal modules.");
    lines.push("");
    lines.push("This is NOT investment advice. This is NOT an auto-trading bot. The platform is advisory only. Users should perform their own due diligence before making investment decisions.");
    lines.push("");
    lines.push("Past performance does not guarantee future results. Markets carry inherent risk.");
  }

  return lines.join("\n");
}

function buildStructuredReport(
  ws: ResearchWorkspace,
  sections: SectionOutput[],
  includeToc: boolean,
  includeDisclaimer: boolean
): string {
  const structured = {
    metadata: {
      ticker: ws.ticker,
      title: `Investment Research Report — ${ws.ticker}`,
      generated_at: ws.generated_at,
      recommendation: ws.investment_summary.medium_term.call,
      score: ws.investment_summary.medium_term.score,
      conviction: ws.investment_summary.overall_conviction,
    },
    sections: sections.map(s => ({
      id: s.id,
      title: s.title,
      available: s.available,
      content: s.content,
    })),
  };

  return JSON.stringify(structured, null, 2);
}

const ENHANCE_SYSTEM = `You are a professional equity research report editor. Your job is to improve the readability and flow of an investment research report.

CRITICAL RULES:
1. NEVER invent financial data, metrics, scores, or recommendations.
2. NEVER change any numbers, scores, or Buy/Sell/Hold calls.
3. NEVER add analysis that isn't in the original report.
4. Only improve language clarity, transitions between sections, and readability.
5. Keep all tables, data points, and lists intact.
6. You may add brief transitional sentences between sections.
7. You may rephrase bullet points for better readability.
8. Preserve all markdown formatting.

Output the improved report in full. Do not truncate or summarize sections.`;

async function enhanceReport(ws: ResearchWorkspace, report: string): Promise<string> {
  const messages: LLMMessage[] = [
    { role: "system", content: ENHANCE_SYSTEM },
    { role: "user", content: `Improve the readability of this investment research report for ${ws.ticker}. Keep all data intact. Only improve language flow and clarity.\n\n${report}` },
  ];

  const response = await generateResponse(messages, {
    temperature: 0.2,
    max_tokens: 8192,
  });

  if (!response.content || response.content.length < report.length * 0.5) {
    return report;
  }

  return response.content;
}
