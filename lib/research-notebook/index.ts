import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import type { ResearchNote, NoteSearchParams, NoteSummary, NoteCategory } from "./types";

export type { ResearchNote, NoteCategory, NoteSummary, NoteSearchParams } from "./types";
export { NOTE_CATEGORIES } from "./types";

export async function createNote(data: {
  title: string;
  content?: string;
  category?: NoteCategory;
  tags?: string[];
  linked_tickers?: string[];
}): Promise<ResearchNote> {
  await ensureTables();
  const rs = await run(
    `INSERT INTO research_notes (title, content, category, tags, linked_tickers)
     VALUES (?, ?, ?, ?, ?)`,
    [
      data.title,
      data.content ?? "",
      data.category ?? "general",
      JSON.stringify(data.tags ?? []),
      JSON.stringify(data.linked_tickers ?? []),
    ],
  );
  const id = Number(rs.lastInsertRowid ?? 0);
  return (await getNoteById(id))!;
}

export async function updateNote(
  id: number,
  data: Partial<{
    title: string;
    content: string;
    category: NoteCategory;
    tags: string[];
    linked_tickers: string[];
    favorite: boolean;
    archived: boolean;
  }>,
): Promise<ResearchNote | null> {
  await ensureTables();
  const sets: string[] = [];
  const args: any[] = [];

  if (data.title !== undefined) { sets.push("title = ?"); args.push(data.title); }
  if (data.content !== undefined) { sets.push("content = ?"); args.push(data.content); }
  if (data.category !== undefined) { sets.push("category = ?"); args.push(data.category); }
  if (data.tags !== undefined) { sets.push("tags = ?"); args.push(JSON.stringify(data.tags)); }
  if (data.linked_tickers !== undefined) { sets.push("linked_tickers = ?"); args.push(JSON.stringify(data.linked_tickers)); }
  if (data.favorite !== undefined) { sets.push("favorite = ?"); args.push(data.favorite ? 1 : 0); }
  if (data.archived !== undefined) { sets.push("archived = ?"); args.push(data.archived ? 1 : 0); }

  if (sets.length === 0) return getNoteById(id);

  sets.push("updated_at = CURRENT_TIMESTAMP");
  args.push(id);

  await run(`UPDATE research_notes SET ${sets.join(", ")} WHERE id = ?`, args);
  return getNoteById(id);
}

export async function deleteNote(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM research_notes WHERE id = ?", [id]);
}

export async function getNoteById(id: number): Promise<ResearchNote | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM research_notes WHERE id = ?", [id]);
  return row ? parseNoteRow(row) : null;
}

export async function searchNotes(params: NoteSearchParams = {}): Promise<ResearchNote[]> {
  await ensureTables();
  const conditions: string[] = [];
  const args: any[] = [];

  if (params.archived !== undefined) {
    conditions.push("archived = ?");
    args.push(params.archived ? 1 : 0);
  } else {
    conditions.push("archived = 0");
  }

  if (params.favorite) {
    conditions.push("favorite = 1");
  }

  if (params.category) {
    conditions.push("category = ?");
    args.push(params.category);
  }

  if (params.query) {
    conditions.push("(title LIKE ? OR content LIKE ?)");
    const q = `%${params.query}%`;
    args.push(q, q);
  }

  if (params.ticker) {
    conditions.push("linked_tickers LIKE ?");
    args.push(`%"${params.ticker}"%`);
  }

  if (params.tags && params.tags.length > 0) {
    for (const tag of params.tags) {
      conditions.push("tags LIKE ?");
      args.push(`%"${tag}"%`);
    }
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = params.limit ?? 50;
  const offset = params.offset ?? 0;

  const rows = await all<any>(
    `SELECT * FROM research_notes ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`,
    [...args, limit, offset],
  );
  return rows.map(parseNoteRow);
}

export function summarizeNote(content: string): NoteSummary {
  const lines = content.split("\n").map(l => l.trim()).filter(Boolean);
  const keyPoints: string[] = [];
  const actionItems: string[] = [];
  const themes: string[] = [];

  const bullishWords = ["bullish", "buy", "upside", "growth", "strong", "beat", "outperform", "rally", "breakout"];
  const bearishWords = ["bearish", "sell", "downside", "decline", "weak", "miss", "underperform", "crash", "breakdown"];

  let bullishCount = 0;
  let bearishCount = 0;
  const contentLower = content.toLowerCase();

  for (const w of bullishWords) if (contentLower.includes(w)) bullishCount++;
  for (const w of bearishWords) if (contentLower.includes(w)) bearishCount++;

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.startsWith("- ") || lower.startsWith("* ") || lower.startsWith("• ")) {
      const text = line.slice(2).trim();
      if (lower.includes("action") || lower.includes("todo") || lower.includes("buy") || lower.includes("sell") || lower.includes("review") || lower.includes("monitor")) {
        actionItems.push(text);
      } else {
        keyPoints.push(text);
      }
    } else if (line.startsWith("#")) {
      themes.push(line.replace(/^#+\s*/, ""));
    } else if (keyPoints.length < 5 && line.length > 20) {
      keyPoints.push(line.length > 100 ? line.slice(0, 100) + "…" : line);
    }
  }

  const sentiment: NoteSummary["sentiment"] =
    bullishCount > bearishCount + 1 ? "bullish"
    : bearishCount > bullishCount + 1 ? "bearish"
    : bullishCount > 0 && bearishCount > 0 ? "mixed"
    : "neutral";

  return {
    key_points: keyPoints.slice(0, 5),
    action_items: actionItems.slice(0, 5),
    sentiment,
    linked_themes: themes.slice(0, 5),
  };
}

function parseNoteRow(row: any): ResearchNote {
  return {
    id: Number(row.id),
    title: row.title,
    content: row.content,
    category: row.category,
    tags: safeJsonParse(row.tags, []),
    linked_tickers: safeJsonParse(row.linked_tickers, []),
    favorite: row.favorite === 1,
    archived: row.archived === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function safeJsonParse<T>(str: string, fallback: T): T {
  try { return JSON.parse(str); } catch { return fallback; }
}
