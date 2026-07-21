export interface KnowledgeDoc {
  id: number;
  filename: string;
  doc_type: DocType;
  content: string;
  chunks: DocChunk[];
  linked_tickers: string[];
  size_bytes: number;
  created_at: string;
}

export type DocType =
  | "annual_report"
  | "quarterly_report"
  | "investor_presentation"
  | "conference_call"
  | "financial_statement"
  | "research_report"
  | "company_filing"
  | "other";

export const DOC_TYPES: { value: DocType; label: string }[] = [
  { value: "annual_report", label: "Annual Report" },
  { value: "quarterly_report", label: "Quarterly Report" },
  { value: "investor_presentation", label: "Investor Presentation" },
  { value: "conference_call", label: "Conference Call Transcript" },
  { value: "financial_statement", label: "Financial Statement" },
  { value: "research_report", label: "Research Report" },
  { value: "company_filing", label: "Company Filing" },
  { value: "other", label: "Other" },
];

export interface DocChunk {
  index: number;
  text: string;
  tokens_approx: number;
}

export interface SearchResult {
  doc_id: number;
  filename: string;
  doc_type: DocType;
  chunk_index: number;
  text: string;
  score: number;
  linked_tickers: string[];
}

export interface KnowledgeSearchParams {
  query: string;
  doc_type?: DocType;
  ticker?: string;
  limit?: number;
}
