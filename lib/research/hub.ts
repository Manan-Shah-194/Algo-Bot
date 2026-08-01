import { run, one, all } from "../db";

export interface ResearchItem {
  id: string;
  type: "note" | "document";
  title: string;
  content: string;
  category: string;
  tags: string[];
  ticker_associations: string[];
  folder: string;
  created_at: string;
  updated_at: string;
}

export async function ensureResearchTables(): Promise<void> {
  await run(`CREATE TABLE IF NOT EXISTS research_items (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL DEFAULT 'note',
    title TEXT NOT NULL,
    content TEXT DEFAULT '',
    category TEXT DEFAULT 'general',
    tags TEXT DEFAULT '[]',
    ticker_associations TEXT DEFAULT '[]',
    folder TEXT DEFAULT 'Uncategorized',
    created_at TEXT,
    updated_at TEXT
  )`);
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function rowToItem(row: any): ResearchItem {
  return {
    ...row,
    tags: JSON.parse(row.tags || "[]"),
    ticker_associations: JSON.parse(row.ticker_associations || "[]"),
  };
}

export async function createResearchItem(
  item: Omit<ResearchItem, "id" | "created_at" | "updated_at">
): Promise<string> {
  await ensureResearchTables();
  const id = generateId();
  const now = new Date().toISOString();
  await run(
    `INSERT INTO research_items (id, type, title, content, category, tags, ticker_associations, folder, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, item.type, item.title, item.content, item.category, JSON.stringify(item.tags), JSON.stringify(item.ticker_associations), item.folder, now, now]
  );
  return id;
}

export async function getResearchItem(id: string): Promise<ResearchItem | null> {
  await ensureResearchTables();
  const row = await one(`SELECT * FROM research_items WHERE id = ?`, [id]);
  return row ? rowToItem(row) : null;
}

export async function listResearchItems(filters?: {
  type?: string; category?: string; tag?: string; ticker?: string; folder?: string; search?: string;
}): Promise<ResearchItem[]> {
  await ensureResearchTables();
  let sql = `SELECT * FROM research_items WHERE 1=1`;
  const args: any[] = [];

  if (filters?.type) { sql += ` AND type = ?`; args.push(filters.type); }
  if (filters?.category) { sql += ` AND category = ?`; args.push(filters.category); }
  if (filters?.folder) { sql += ` AND folder = ?`; args.push(filters.folder); }
  if (filters?.tag) { sql += ` AND tags LIKE ?`; args.push(`%"${filters.tag}"%`); }
  if (filters?.ticker) { sql += ` AND ticker_associations LIKE ?`; args.push(`%"${filters.ticker}"%`); }
  if (filters?.search) {
    sql += ` AND (title LIKE ? OR content LIKE ?)`;
    const q = `%${filters.search}%`;
    args.push(q, q);
  }

  sql += ` ORDER BY updated_at DESC`;
  const rows = await all(sql, args);
  return rows.map(rowToItem);
}

export async function updateResearchItem(id: string, updates: Partial<ResearchItem>): Promise<void> {
  await ensureResearchTables();
  const fields: string[] = [];
  const args: any[] = [];

  if (updates.type !== undefined) { fields.push("type = ?"); args.push(updates.type); }
  if (updates.title !== undefined) { fields.push("title = ?"); args.push(updates.title); }
  if (updates.content !== undefined) { fields.push("content = ?"); args.push(updates.content); }
  if (updates.category !== undefined) { fields.push("category = ?"); args.push(updates.category); }
  if (updates.tags !== undefined) { fields.push("tags = ?"); args.push(JSON.stringify(updates.tags)); }
  if (updates.ticker_associations !== undefined) { fields.push("ticker_associations = ?"); args.push(JSON.stringify(updates.ticker_associations)); }
  if (updates.folder !== undefined) { fields.push("folder = ?"); args.push(updates.folder); }

  if (fields.length === 0) return;
  fields.push("updated_at = ?");
  args.push(new Date().toISOString());
  args.push(id);

  await run(`UPDATE research_items SET ${fields.join(", ")} WHERE id = ?`, args);
}

export async function deleteResearchItem(id: string): Promise<void> {
  await ensureResearchTables();
  await run(`DELETE FROM research_items WHERE id = ?`, [id]);
}

export async function searchResearch(query: string): Promise<ResearchItem[]> {
  return listResearchItems({ search: query });
}
