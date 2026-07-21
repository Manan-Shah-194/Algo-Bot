// Research Report — export pipeline. Converts generated reports into various
// output formats. Currently supports markdown and structured JSON.
// Designed so future formats (PDF, HTML, PPTX) can be added as new exporters.

import { generateResearchWorkspace, type WorkspaceOptions } from "./workspace";
import { generateReport, type ReportOptions, type GeneratedReport } from "./report";

export type ExportFormat = "markdown" | "structured_json" | "print_ready";

export interface ExportOptions extends ReportOptions {
  exportFormat?: ExportFormat;
  workspaceOptions?: WorkspaceOptions;
}

export interface ExportResult {
  report: GeneratedReport;
  output: string;
  filename: string;
  mime_type: string;
}

export async function exportResearchReport(
  symbol: string,
  options: ExportOptions = {}
): Promise<ExportResult> {
  const { exportFormat = "markdown", workspaceOptions, ...reportOptions } = options;

  const workspace = await generateResearchWorkspace(symbol, workspaceOptions);
  const report = await generateReport(workspace, {
    ...reportOptions,
    format: exportFormat === "structured_json" ? "structured" : "markdown",
  });

  const result = formatExport(report, exportFormat);

  return result;
}

function formatExport(report: GeneratedReport, format: ExportFormat): ExportResult {
  switch (format) {
    case "structured_json":
      return {
        report,
        output: report.content,
        filename: `${report.ticker}_research_${dateSlug()}.json`,
        mime_type: "application/json",
      };

    case "print_ready":
      return {
        report,
        output: toPrintReady(report),
        filename: `${report.ticker}_research_${dateSlug()}.md`,
        mime_type: "text/markdown",
      };

    case "markdown":
    default:
      return {
        report,
        output: report.content,
        filename: `${report.ticker}_research_${dateSlug()}.md`,
        mime_type: "text/markdown",
      };
  }
}

function toPrintReady(report: GeneratedReport): string {
  const lines: string[] = [];

  lines.push("<!-- Print-ready format: optimized for PDF conversion -->");
  lines.push(`<!-- Generated: ${report.generated_at} -->`);
  lines.push("");
  lines.push('<div style="page-break-after: always;">');
  lines.push("");

  // Title page
  lines.push(`# ${report.title}`);
  lines.push("");
  lines.push(`**Date:** ${new Date(report.generated_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`);
  lines.push("");
  lines.push("**Platform:** Stock Advisor — AI-Powered Equity Research");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("</div>");
  lines.push("");

  // Sections with page breaks between major sections
  const majorBreaks = new Set(["fundamental_analysis", "technical_analysis", "trade_plan", "final_recommendation"]);

  for (const section of report.sections) {
    if (!section.available) continue;

    if (majorBreaks.has(section.id)) {
      lines.push('<div style="page-break-before: always;">');
      lines.push("");
    }

    lines.push(`## ${section.title}`);
    lines.push("");
    lines.push(section.content);
    lines.push("");

    if (majorBreaks.has(section.id)) {
      lines.push("</div>");
      lines.push("");
    }

    lines.push("");
  }

  return lines.join("\n");
}

function dateSlug(): string {
  return new Date().toISOString().slice(0, 10).replace(/-/g, "");
}
