import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import type { KnowledgeDoc, DocType, DocChunk, SearchResult, KnowledgeSearchParams } from "./types";

export type { KnowledgeDoc, DocType, SearchResult, KnowledgeSearchParams } from "./types";
export { DOC_TYPES } from "./types";

const CHUNK_SIZE = 500;

export async function addDocument(data: {
  filename: string;
  content: string;
  doc_type?: DocType;
  linked_tickers?: string[];
}): Promise<KnowledgeDoc> {
  await ensureTables();
  const chunks = chunkText(data.content);
  const rs = await run(
    `INSERT INTO knowledge_docs (filename, doc_type, content, chunks, linked_tickers, size_bytes) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      data.filename,
      data.doc_type ?? "other",
      data.content,
      JSON.stringify(chunks),
      JSON.stringify(data.linked_tickers ?? []),
      data.content.length,
    ],
  );
  const id = Number(rs.lastInsertRowid ?? 0);
  return (await getDocById(id))!;
}

export async function deleteDocument(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM knowledge_docs WHERE id = ?", [id]);
}

export async function getDocById(id: number): Promise<KnowledgeDoc | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM knowledge_docs WHERE id = ?", [id]);
  return row ? parseDocRow(row) : null;
}

export async function listDocuments(opts?: { doc_type?: DocType; ticker?: string; limit?: number }): Promise<KnowledgeDoc[]> {
  await ensureTables();
  const conditions: string[] = [];
  const args: any[] = [];

  if (opts?.doc_type) { conditions.push("doc_type = ?"); args.push(opts.doc_type); }
  if (opts?.ticker) { conditions.push("linked_tickers LIKE ?"); args.push(`%"${opts.ticker}"%`); }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = await all<any>(
    `SELECT id, filename, doc_type, linked_tickers, size_bytes, created_at FROM knowledge_docs ${where} ORDER BY created_at DESC LIMIT ?`,
    [...args, opts?.limit ?? 50],
  );

  return rows.map(r => ({
    id: Number(r.id),
    filename: r.filename,
    doc_type: r.doc_type,
    content: "",
    chunks: [],
    linked_tickers: safeJson(r.linked_tickers, []),
    size_bytes: Number(r.size_bytes),
    created_at: r.created_at,
  }));
}

export async function searchKnowledge(params: KnowledgeSearchParams): Promise<SearchResult[]> {
  await ensureTables();
  const conditions: string[] = [];
  const args: any[] = [];

  if (params.doc_type) { conditions.push("doc_type = ?"); args.push(params.doc_type); }
  if (params.ticker) { conditions.push("linked_tickers LIKE ?"); args.push(`%"${params.ticker}"%`); }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = await all<any>(
    `SELECT id, filename, doc_type, chunks, linked_tickers FROM knowledge_docs ${where}`,
    args,
  );

  const queryTerms = params.query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
  const results: SearchResult[] = [];

  for (const row of rows) {
    const chunks: DocChunk[] = safeJson(row.chunks, []);
    const tickers: string[] = safeJson(row.linked_tickers, []);

    for (const chunk of chunks) {
      const lower = chunk.text.toLowerCase();
      let score = 0;

      for (const term of queryTerms) {
        const count = (lower.match(new RegExp(escapeRegex(term), "g")) ?? []).length;
        score += count;
      }

      if (score > 0) {
        results.push({
          doc_id: Number(row.id),
          filename: row.filename,
          doc_type: row.doc_type,
          chunk_index: chunk.index,
          text: chunk.text,
          score,
          linked_tickers: tickers,
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, params.limit ?? 10);
}

function chunkText(text: string): DocChunk[] {
  const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0);
  const chunks: DocChunk[] = [];
  let current = "";
  let index = 0;

  for (const para of paragraphs) {
    if ((current + "\n\n" + para).length > CHUNK_SIZE && current.length > 0) {
      chunks.push({ index: index++, text: current.trim(), tokens_approx: Math.ceil(current.length / 4) });
      current = para;
    } else {
      current = current ? current + "\n\n" + para : para;
    }
  }

  if (current.trim().length > 0) {
    chunks.push({ index: index++, text: current.trim(), tokens_approx: Math.ceil(current.length / 4) });
  }

  return chunks;
}

function parseDocRow(row: any): KnowledgeDoc {
  return {
    id: Number(row.id),
    filename: row.filename,
    doc_type: row.doc_type,
    content: row.content,
    chunks: safeJson(row.chunks, []),
    linked_tickers: safeJson(row.linked_tickers, []),
    size_bytes: Number(row.size_bytes),
    created_at: row.created_at,
  };
}

function safeJson<T>(str: string, fallback: T): T {
  try { return JSON.parse(str); } catch { return fallback; }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
