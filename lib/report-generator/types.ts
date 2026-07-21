export type ReportType =
  | "company_analysis"
  | "portfolio_review"
  | "sector_review"
  | "investment_thesis"
  | "risk_assessment"
  | "watchlist_review"
  | "opportunity_report"
  | "macro_report";

export const REPORT_TYPES: { value: ReportType; label: string; description: string }[] = [
  { value: "company_analysis", label: "Company Analysis", description: "Full analysis of a single company" },
  { value: "portfolio_review", label: "Portfolio Review", description: "Comprehensive portfolio health report" },
  { value: "sector_review", label: "Sector Review", description: "Sector rotation and performance analysis" },
  { value: "investment_thesis", label: "Investment Thesis", description: "AI-generated investment thesis for a stock" },
  { value: "risk_assessment", label: "Risk Assessment", description: "Portfolio risk and stress analysis" },
  { value: "watchlist_review", label: "Watchlist Review", description: "Watchlist performance and recommendations" },
  { value: "opportunity_report", label: "Opportunity Report", description: "Top buy opportunities across the market" },
  { value: "macro_report", label: "Macro Report", description: "Economic intelligence and market outlook" },
];

export interface ReportSection {
  title: string;
  content: string;
  type: "text" | "table" | "metrics" | "list";
  data?: any;
}

export interface GeneratedReport {
  id: string;
  type: ReportType;
  title: string;
  subtitle: string;
  sections: ReportSection[];
  generated_at: string;
  ticker?: string;
}
