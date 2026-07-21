import { all, one, run } from "../db";
import { ensureTables } from "../schema";
import type { JournalEntry, JournalSearchParams, JournalSummary, MonthlyReview } from "./types";

function safeJson<T>(val: any, fallback: T): T {
  if (!val) return fallback;
  try { return typeof val === "string" ? JSON.parse(val) : val; } catch { return fallback; }
}

function parseEntry(row: any): JournalEntry {
  return {
    ...row,
    linked_tickers: safeJson(row.linked_tickers, []),
    linked_portfolios: safeJson(row.linked_portfolios, []),
    tags: safeJson(row.tags, []),
    lessons: safeJson(row.lessons, []),
    mistakes: safeJson(row.mistakes, []),
    favorite: !!row.favorite,
    archived: !!row.archived,
  };
}

export async function createEntry(data: Partial<JournalEntry>): Promise<JournalEntry> {
  await ensureTables();
  const rs = await run(
    `INSERT INTO journal_entries (title, content, entry_type, mood, confidence_before, confidence_after, expected_return, actual_return, linked_tickers, linked_portfolios, tags, category, lessons, mistakes, favorite) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.title ?? "Untitled", data.content ?? "", data.entry_type ?? "general",
      data.mood ?? null, data.confidence_before ?? null, data.confidence_after ?? null,
      data.expected_return ?? null, data.actual_return ?? null,
      JSON.stringify(data.linked_tickers ?? []), JSON.stringify(data.linked_portfolios ?? []),
      JSON.stringify(data.tags ?? []), data.category ?? "general",
      JSON.stringify(data.lessons ?? []), JSON.stringify(data.mistakes ?? []),
      data.favorite ? 1 : 0,
    ]
  );
  return getEntry(Number(rs.lastInsertRowid)) as Promise<JournalEntry>;
}

export async function updateEntry(id: number, data: Partial<JournalEntry>): Promise<JournalEntry | null> {
  await ensureTables();
  const existing = await getEntry(id);
  if (!existing) return null;

  await run(
    `UPDATE journal_entries SET title = ?, content = ?, entry_type = ?, mood = ?, confidence_before = ?, confidence_after = ?, expected_return = ?, actual_return = ?, linked_tickers = ?, linked_portfolios = ?, tags = ?, category = ?, lessons = ?, mistakes = ?, favorite = ?, archived = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [
      data.title ?? existing.title, data.content ?? existing.content,
      data.entry_type ?? existing.entry_type, data.mood ?? existing.mood,
      data.confidence_before ?? existing.confidence_before,
      data.confidence_after ?? existing.confidence_after,
      data.expected_return ?? existing.expected_return,
      data.actual_return ?? existing.actual_return,
      JSON.stringify(data.linked_tickers ?? existing.linked_tickers),
      JSON.stringify(data.linked_portfolios ?? existing.linked_portfolios),
      JSON.stringify(data.tags ?? existing.tags),
      data.category ?? existing.category,
      JSON.stringify(data.lessons ?? existing.lessons),
      JSON.stringify(data.mistakes ?? existing.mistakes),
      data.favorite !== undefined ? (data.favorite ? 1 : 0) : (existing.favorite ? 1 : 0),
      data.archived !== undefined ? (data.archived ? 1 : 0) : (existing.archived ? 1 : 0),
      id,
    ]
  );
  return getEntry(id);
}

export async function deleteEntry(id: number): Promise<void> {
  await ensureTables();
  await run("DELETE FROM journal_entries WHERE id = ?", [id]);
}

export async function getEntry(id: number): Promise<JournalEntry | null> {
  await ensureTables();
  const row = await one<any>("SELECT * FROM journal_entries WHERE id = ?", [id]);
  return row ? parseEntry(row) : null;
}

export async function searchEntries(params: JournalSearchParams = {}): Promise<JournalEntry[]> {
  await ensureTables();
  let sql = "SELECT * FROM journal_entries WHERE 1=1";
  const args: any[] = [];

  if (params.q) { sql += " AND (title LIKE ? OR content LIKE ?)"; args.push(`%${params.q}%`, `%${params.q}%`); }
  if (params.category) { sql += " AND category = ?"; args.push(params.category); }
  if (params.entry_type) { sql += " AND entry_type = ?"; args.push(params.entry_type); }
  if (params.ticker) { sql += " AND linked_tickers LIKE ?"; args.push(`%${params.ticker}%`); }
  if (params.tag) { sql += " AND tags LIKE ?"; args.push(`%${params.tag}%`); }
  if (params.favorite) { sql += " AND favorite = 1"; }
  if (params.archived !== undefined) { sql += params.archived ? " AND archived = 1" : " AND archived = 0"; }
  if (params.from) { sql += " AND created_at >= ?"; args.push(params.from); }
  if (params.to) { sql += " AND created_at <= ?"; args.push(params.to); }

  sql += " ORDER BY created_at DESC LIMIT ?";
  args.push(params.limit ?? 50);

  const rows = await all<any>(sql, args);
  return rows.map(parseEntry);
}

export async function generateSummary(): Promise<JournalSummary> {
  await ensureTables();
  const entries = await all<any>("SELECT * FROM journal_entries WHERE archived = 0 ORDER BY created_at DESC");
  const parsed = entries.map(parseEntry);

  const now = new Date();
  const thisMonth = parsed.filter(e => {
    const d = new Date(e.created_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const confidences = parsed.filter(e => e.confidence_before !== null).map(e => e.confidence_before!);
  const avg_confidence = confidences.length ? Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length) : 0;

  const mistakeMap: Record<string, number> = {};
  const lessonMap: Record<string, number> = {};
  const tickerMap: Record<string, number> = {};
  const moodMap: Record<string, number> = {};

  for (const e of parsed) {
    for (const m of e.mistakes) mistakeMap[m] = (mistakeMap[m] ?? 0) + 1;
    for (const l of e.lessons) lessonMap[l] = (lessonMap[l] ?? 0) + 1;
    for (const t of e.linked_tickers) tickerMap[t] = (tickerMap[t] ?? 0) + 1;
    if (e.mood) moodMap[e.mood] = (moodMap[e.mood] ?? 0) + 1;
  }

  const common_mistakes = Object.entries(mistakeMap).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([mistake, count]) => ({ mistake, count }));
  const common_lessons = Object.entries(lessonMap).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([lesson, count]) => ({ lesson, count }));
  const most_journaled_tickers = Object.entries(tickerMap).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([ticker, count]) => ({ ticker, count }));

  const behavior_insights: string[] = [];
  if (common_mistakes.length > 0) behavior_insights.push(`Most common mistake: "${common_mistakes[0].mistake}" (${common_mistakes[0].count} times)`);
  if (avg_confidence > 70) behavior_insights.push("Generally high confidence in decisions");
  if (avg_confidence < 40) behavior_insights.push("Often uncertain — consider waiting for clearer signals");
  if (thisMonth.length < 2) behavior_insights.push("Low journaling frequency this month — try to document more decisions");

  const tradesWithReturn = parsed.filter(e => e.actual_return !== null);
  const performance_correlation = tradesWithReturn.length >= 3
    ? `Based on ${tradesWithReturn.length} logged trades with outcomes`
    : "Not enough data for performance correlation (need 3+ trades with actual returns)";

  return {
    total_entries: parsed.length,
    entries_this_month: thisMonth.length,
    avg_confidence,
    common_mistakes,
    common_lessons,
    mood_distribution: moodMap as any,
    most_journaled_tickers,
    behavior_insights,
    performance_correlation,
  };
}

export async function generateMonthlyReview(year: number, month: number): Promise<MonthlyReview> {
  await ensureTables();
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const endMonth = month === 12 ? 1 : month + 1;
  const endYear = month === 12 ? year + 1 : year;
  const endDate = `${endYear}-${String(endMonth).padStart(2, "0")}-01`;

  const entries = await searchEntries({ from: startDate, to: endDate, limit: 200, archived: false });

  const confidences = entries.filter(e => e.confidence_before !== null).map(e => e.confidence_before!);
  const avg_confidence = confidences.length ? Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length) : 0;

  const allLessons = entries.flatMap(e => e.lessons);
  const allMistakes = entries.flatMap(e => e.mistakes);
  const tickers = [...new Set(entries.flatMap(e => e.linked_tickers))];

  const moodCounts: Record<string, number> = {};
  for (const e of entries) if (e.mood) moodCounts[e.mood] = (moodCounts[e.mood] ?? 0) + 1;
  const topMood = Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0];
  const mood_trend = topMood ? `Mostly ${topMood[0]} (${topMood[1]} entries)` : "No mood data";

  return {
    month: `${year}-${String(month).padStart(2, "0")}`,
    total_entries: entries.length,
    trades_logged: entries.filter(e => e.entry_type === "buy" || e.entry_type === "sell").length,
    avg_confidence,
    top_lessons: [...new Set(allLessons)].slice(0, 5),
    top_mistakes: [...new Set(allMistakes)].slice(0, 5),
    mood_trend,
    tickers_mentioned: tickers.slice(0, 10),
    performance_notes: entries.filter(e => e.actual_return !== null).length > 0
      ? `${entries.filter(e => (e.actual_return ?? 0) > 0).length} profitable / ${entries.filter(e => (e.actual_return ?? 0) < 0).length} loss-making trades logged`
      : "No trade outcomes recorded this month",
  };
}
