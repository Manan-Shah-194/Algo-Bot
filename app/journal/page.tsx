"use client";

import { useState, useEffect, useCallback } from "react";

interface JournalEntry {
  id: number; title: string; content: string; entry_type: string; mood: string | null;
  confidence_before: number | null; confidence_after: number | null;
  expected_return: number | null; actual_return: number | null;
  linked_tickers: string[]; tags: string[]; category: string;
  lessons: string[]; mistakes: string[]; favorite: boolean; archived: boolean;
  created_at: string; updated_at: string;
}

interface Summary {
  total_entries: number; entries_this_month: number; avg_confidence: number;
  common_mistakes: { mistake: string; count: number }[];
  common_lessons: { lesson: string; count: number }[];
  behavior_insights: string[];
}

const ENTRY_TYPES = ["general", "buy", "sell", "hold", "research", "review", "lesson"];
const MOODS = ["confident", "anxious", "neutral", "excited", "fearful", "uncertain"];
const CATEGORIES = ["general", "trade", "portfolio", "research", "review", "lesson", "mistake", "strategy"];

export default function JournalPage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<JournalEntry | null>(null);
  const [catFilter, setCatFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showSummary, setShowSummary] = useState(false);

  const [form, setForm] = useState({
    title: "", content: "", entry_type: "general", mood: "", category: "general",
    confidence_before: "", confidence_after: "", expected_return: "", actual_return: "",
    linked_tickers: "", tags: "", lessons: "", mistakes: "",
  });

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (catFilter) params.set("category", catFilter);
    const res = await fetch(`/api/journal?${params}`);
    const data = await res.json();
    setEntries(data.entries ?? []);
    setLoading(false);
  }, [search, catFilter]);

  useEffect(() => { load(); }, [load]);

  async function loadSummary() {
    const res = await fetch("/api/journal?action=summary");
    setSummary(await res.json());
    setShowSummary(true);
  }

  async function save() {
    const body = {
      ...(selected ? { id: selected.id } : {}),
      title: form.title || "Untitled Entry",
      content: form.content,
      entry_type: form.entry_type,
      mood: form.mood || null,
      category: form.category,
      confidence_before: form.confidence_before ? Number(form.confidence_before) : null,
      confidence_after: form.confidence_after ? Number(form.confidence_after) : null,
      expected_return: form.expected_return ? Number(form.expected_return) : null,
      actual_return: form.actual_return ? Number(form.actual_return) : null,
      linked_tickers: form.linked_tickers.split(",").map(t => t.trim().toUpperCase()).filter(Boolean),
      tags: form.tags.split(",").map(t => t.trim()).filter(Boolean),
      lessons: form.lessons.split("\n").filter(Boolean),
      mistakes: form.mistakes.split("\n").filter(Boolean),
    };

    await fetch("/api/journal", {
      method: selected ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setEditing(false);
    setSelected(null);
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/journal?id=${id}`, { method: "DELETE" });
    if (selected?.id === id) setSelected(null);
    load();
  }

  function startEdit(entry?: JournalEntry) {
    if (entry) {
      setForm({
        title: entry.title, content: entry.content, entry_type: entry.entry_type,
        mood: entry.mood ?? "", category: entry.category,
        confidence_before: entry.confidence_before?.toString() ?? "",
        confidence_after: entry.confidence_after?.toString() ?? "",
        expected_return: entry.expected_return?.toString() ?? "",
        actual_return: entry.actual_return?.toString() ?? "",
        linked_tickers: entry.linked_tickers.join(", "),
        tags: entry.tags.join(", "),
        lessons: entry.lessons.join("\n"), mistakes: entry.mistakes.join("\n"),
      });
      setSelected(entry);
    } else {
      setForm({ title: "", content: "", entry_type: "general", mood: "", category: "general", confidence_before: "", confidence_after: "", expected_return: "", actual_return: "", linked_tickers: "", tags: "", lessons: "", mistakes: "" });
      setSelected(null);
    }
    setEditing(true);
    setShowSummary(false);
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Investment Journal</h1>
          <p className="text-sm text-slate-400">Document decisions, track lessons, and analyze investment behavior.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={loadSummary} className="text-sm px-3 py-2 rounded-xl bg-navy-700 text-slate-300 hover:bg-navy-600">AI Summary</button>
          <button onClick={() => startEdit()} className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-4 py-2 rounded-xl text-sm">+ New Entry</button>
        </div>
      </div>

      {showSummary && summary && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-navy-950 dark:text-white">Behavior Analysis</h3>
            <button onClick={() => setShowSummary(false)} className="text-xs text-slate-400">Close</button>
          </div>
          <div className="grid grid-cols-3 gap-4 mb-4">
            <div className="text-center"><div className="text-xl font-bold text-gold-500">{summary.total_entries}</div><div className="text-[10px] text-slate-400">Total Entries</div></div>
            <div className="text-center"><div className="text-xl font-bold text-gold-500">{summary.entries_this_month}</div><div className="text-[10px] text-slate-400">This Month</div></div>
            <div className="text-center"><div className="text-xl font-bold text-gold-500">{summary.avg_confidence}%</div><div className="text-[10px] text-slate-400">Avg Confidence</div></div>
          </div>
          {summary.behavior_insights.map((ins, i) => <div key={i} className="text-sm text-slate-300 mb-1">- {ins}</div>)}
          {summary.common_mistakes.length > 0 && (
            <div className="mt-3"><div className="text-xs font-semibold text-red-400 mb-1">Common Mistakes</div>
              {summary.common_mistakes.map((m, i) => <div key={i} className="text-xs text-slate-400">{m.mistake} ({m.count}x)</div>)}
            </div>
          )}
          {summary.common_lessons.length > 0 && (
            <div className="mt-3"><div className="text-xs font-semibold text-green-400 mb-1">Key Lessons</div>
              {summary.common_lessons.map((l, i) => <div key={i} className="text-xs text-slate-400">{l.lesson} ({l.count}x)</div>)}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3 mb-6">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search journal…"
          className="flex-1 min-w-[200px] max-w-xs px-4 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm" />
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm">
          <option value="">All Categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {editing ? (
        <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6 space-y-4">
          <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Entry title"
            className="w-full px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm font-medium" />
          <div className="grid grid-cols-3 gap-3">
            <select value={form.entry_type} onChange={e => setForm({ ...form, entry_type: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
              {ENTRY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={form.mood} onChange={e => setForm({ ...form, mood: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
              <option value="">Mood (optional)</option>
              {MOODS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-4 gap-3">
            <input value={form.confidence_before} onChange={e => setForm({ ...form, confidence_before: e.target.value })} placeholder="Confidence before %" type="number"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.confidence_after} onChange={e => setForm({ ...form, confidence_after: e.target.value })} placeholder="Confidence after %" type="number"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.expected_return} onChange={e => setForm({ ...form, expected_return: e.target.value })} placeholder="Expected return %" type="number"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.actual_return} onChange={e => setForm({ ...form, actual_return: e.target.value })} placeholder="Actual return %" type="number"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input value={form.linked_tickers} onChange={e => setForm({ ...form, linked_tickers: e.target.value })} placeholder="Tickers (comma-separated)"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <input value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })} placeholder="Tags (comma-separated)"
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
          </div>
          <textarea value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} placeholder="Write your journal entry…" rows={10}
            className="w-full px-4 py-3 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm font-mono resize-y" />
          <div className="grid grid-cols-2 gap-3">
            <textarea value={form.lessons} onChange={e => setForm({ ...form, lessons: e.target.value })} placeholder="Lessons learned (one per line)" rows={3}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm resize-y" />
            <textarea value={form.mistakes} onChange={e => setForm({ ...form, mistakes: e.target.value })} placeholder="Mistakes (one per line)" rows={3}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm resize-y" />
          </div>
          <div className="flex gap-3">
            <button onClick={save} className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-xl text-sm">{selected ? "Save Changes" : "Create Entry"}</button>
            <button onClick={() => setEditing(false)} className="px-5 py-2 rounded-xl text-sm text-slate-400 hover:text-white">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {loading && <div className="text-center py-8 text-slate-400">Loading…</div>}
          {!loading && entries.length === 0 && <div className="text-center py-8 text-slate-400">No journal entries yet. Start documenting your investment decisions.</div>}
          {entries.map(entry => (
            <div key={entry.id} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    {entry.favorite && <span className="text-gold-500 text-xs">★</span>}
                    <span className="font-medium text-sm text-navy-950 dark:text-white">{entry.title}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{entry.entry_type}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{entry.category}</span>
                    {entry.mood && <span className="text-[10px] text-slate-500">{entry.mood}</span>}
                    <span className="text-[10px] text-slate-500">{new Date(entry.created_at).toLocaleDateString("en-IN")}</span>
                  </div>
                  {entry.linked_tickers.length > 0 && (
                    <div className="flex gap-1 mt-1">{entry.linked_tickers.map(t => <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-gold-500/10 text-gold-500">{t}</span>)}</div>
                  )}
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{entry.content}</p>
                </div>
                <div className="flex gap-2 ml-3">
                  <button onClick={() => startEdit(entry)} className="text-xs px-3 py-1 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600">Edit</button>
                  <button onClick={() => remove(entry.id)} className="text-xs px-3 py-1 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">Delete</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
