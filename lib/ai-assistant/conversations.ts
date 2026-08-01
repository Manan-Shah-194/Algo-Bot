import { run, one, all } from "../db";
import { ensureTables } from "../schema";

export interface AIMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  intent?: string;
  agents_used?: string[];
  confidence?: number;
  sources?: string[];
  multi_agent_analysis?: Record<string, any>;
}

export interface AIConversation {
  id: string;
  title: string;
  messages: AIMessage[];
  created_at: string;
  updated_at: string;
}

export async function createConversation(title?: string): Promise<string> {
  await ensureTables();
  const id = crypto.randomUUID();
  await run(
    "INSERT INTO ai_conversations (id, title) VALUES (?, ?)",
    [id, title ?? "New Conversation"],
  );
  return id;
}

export async function getConversation(id: string): Promise<AIConversation | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM ai_conversations WHERE id = ?", [id]);
  if (!row) return null;
  return parseConversation(row);
}

export async function listConversations(limit = 20): Promise<AIConversation[]> {
  await ensureTables();
  const rows = await all<any>("SELECT * FROM ai_conversations ORDER BY updated_at DESC LIMIT ?", [limit]);
  return rows.map(parseConversation);
}

export async function addMessage(conversationId: string, message: AIMessage): Promise<void> {
  await ensureTables();
  const row = await one<any>("SELECT messages FROM ai_conversations WHERE id = ?", [conversationId]);
  if (!row) throw new Error("Conversation not found");
  const msgs: AIMessage[] = safeJson(row.messages, []);
  msgs.push(message);
  await run(
    "UPDATE ai_conversations SET messages = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    [JSON.stringify(msgs), conversationId],
  );
}

export async function deleteConversation(id: string): Promise<void> {
  await ensureTables();
  await run("DELETE FROM ai_conversations WHERE id = ?", [id]);
}

function parseConversation(row: any): AIConversation {
  return {
    id: row.id,
    title: row.title,
    messages: safeJson(row.messages, []),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function safeJson<T>(str: string, fallback: T): T {
  try { return JSON.parse(str); } catch { return fallback; }
}
