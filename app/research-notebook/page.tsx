"use client";

import { useState, useEffect, useCallback } from "react";

interface ResearchNote {
  id: number; title: string; content: string; category: string;
  tags: string[]; linked_tickers: string[]; favorite: boolean;
  archived: boolean; created_at: string; updated_at: string;
}

const CATEGORIES = [
  { value: "general", label: "General" }, { value: "stock_analysis", label: "Stock Analysis" },
  { value: "sector_analysis", label: "Sector" }, { value: "portfolio", label: "Portfolio" },
  { value: "macro", label: "Macro" }, { value: "earnings", label: "Earnings" },
  { value: "thesis", label: "Thesis" }, { value: "trade_idea", label: "Trade Idea" },
];

export default function ResearchNotebookPage() {
  const [notes, setNotes] = useState<ResearchNote[]>([]);
  const [selected, setSelected] = useState<ResearchNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: "", content: "", category: "general", tags: "", linked_tickers: "" });

  const loadNotes = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (catFilter) params.set("category", catFilter);
    if (showArchived) params.set("archived", "true");
    const res = await fetch(`/api/research-notes?${params}`);
    const data = await res.json();
    setNotes(data.notes ?? []);
    setLoading(false);
  }, [search, catFilter, showArchived]);

  useEffect(() => { loadNotes(); }, [loadNotes]);

  async function createNote() {
    const res = await fetch("/api/research-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title || "Untitled Note",
        content: form.content,
        category: form.category,
        tags: form.tags.split(",").map(t => t.trim()).filter(Boolean),
        linked_tickers: form.linked_tickers.split(",").map(t => t.trim().toUpperCase()).filter(Boolean),
      }),
    });
    if (res.ok) {
      const note = await res.json();
      setForm({ title: "", content: "", category: "general", tags: "", linked_tickers: "" });
      setEditing(false);
      setSelected(note);
      loadNotes();
    }
  }

  async function saveNote() {
    if (!selected) return;
    await fetch("/api/research-notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selected.id,
        title: form.title,
        content: form.content,
        category: form.category,
        tags: form.tags.split(",").map(t => t.trim()).filter(Boolean),
        linked_tickers: form.linked_tickers.split(",").map(t => t.trim().toUpperCase()).filter(Boolean),
      }),
    });
    setEditing(false);
    loadNotes();
  }

  async function toggleFavorite(note: ResearchNote) {
    await fetch("/api/research-notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: note.id, favorite: !note.favorite }),
    });
    loadNotes();
  }

  async function archiveNote(note: ResearchNote) {
    await fetch("/api/research-notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: note.id, archived: !note.archived }),
    });
    if (selected?.id === note.id) setSelected(null);
    loadNotes();
  }

  async function removeNote(id: number) {
    await fetch(`/api/research-notes?id=${id}`, { method: "DELETE" });
    if (selected?.id === id) setSelected(null);
    loadNotes();
  }

  function startEdit(note?: ResearchNote) {
    if (note) {
      setForm({
        title: note.title,
        content: note.content,
        category: note.category,
        tags: note.tags.join(", "),
        linked_tickers: note.linked_tickers.join(", "),
      });
      setSelected(note);
    } else {
      setForm({ title: "", content: "", category: "general", tags: "", linked_tickers: "" });
      setSelected(null);
    }
    setEditing(true);
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Research Notebook</h1>
          <p className="text-sm text-slate-400">Persistent research notes linked to stocks, sectors, and portfolios.</p>
        </div>
        <button onClick={() => startEdit()} className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-4 py-2 rounded-xl text-sm transition-colors">
          + New Note
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search notes…"
          className="flex-1 min-w-[200px] max-w-xs px-4 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm" />
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm">
          <option value="">All Categories</option>
          {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-400 cursor-pointer">
          <input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} className="rounded" />
          Archived
        </label>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Note List */}
        <div className="space-y-2 md:col-span-1">
          {loading && <div className="text-center py-8 text-slate-400">Loading…</div>}
          {!loading && notes.length === 0 && <div className="text-center py-8 text-slate-400">No notes yet. Create one!</div>}
          {notes.map(note => (
            <button key={note.id} onClick={() => { setSelected(note); setEditing(false); }}
              className={`w-full text-left p-3 rounded-xl border transition-all ${
                selected?.id === note.id
                  ? "bg-gold-500/10 border-gold-500/30"
                  : "bg-white dark:bg-navy-800 border-slate-200 dark:border-navy-700 hover:border-gold-500/20"
              }`}>
              <div className="flex items-center gap-2">
                {note.favorite && <span className="text-gold-500 text-xs">★</span>}
                <span className="font-medium text-navy-950 dark:text-white text-sm truncate">{note.title}</span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{note.category}</span>
                <span className="text-[10px] text-slate-500">{new Date(note.updated_at).toLocaleDateString("en-IN")}</span>
              </div>
              {note.linked_tickers.length > 0 && (
                <div className="flex gap-1 mt-1">
                  {note.linked_tickers.slice(0, 3).map(t => (
                    <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-gold-500/10 text-gold-500">{t}</span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Note Detail / Editor */}
        <div className="md:col-span-2">
          {editing ? (
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6 space-y-4">
              <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Note title"
                className="w-full px-4 py-2.5 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm font-medium" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                  className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
                  {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
                <input value={form.linked_tickers} onChange={e => setForm({ ...form, linked_tickers: e.target.value })}
                  placeholder="Tickers (comma-separated)" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
              </div>
              <input value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })} placeholder="Tags (comma-separated)"
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
              <textarea value={form.content} onChange={e => setForm({ ...form, content: e.target.value })}
                placeholder="Write your research notes here… (Markdown supported)"
                rows={16} className="w-full px-4 py-3 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm font-mono resize-y" />
              <div className="flex gap-3">
                <button onClick={selected ? saveNote : createNote}
                  className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-5 py-2 rounded-xl text-sm transition-colors">
                  {selected ? "Save Changes" : "Create Note"}
                </button>
                <button onClick={() => setEditing(false)} className="px-5 py-2 rounded-xl text-sm text-slate-400 hover:text-white transition-colors">Cancel</button>
              </div>
            </div>
          ) : selected ? (
            <div className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold text-navy-950 dark:text-white">{selected.title}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs px-2 py-0.5 rounded bg-navy-700 text-slate-300">{selected.category}</span>
                    <span className="text-xs text-slate-500">Updated {new Date(selected.updated_at).toLocaleString("en-IN")}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => toggleFavorite(selected)} className={`text-sm px-2 py-1 rounded ${selected.favorite ? "text-gold-500" : "text-slate-400"}`}>
                    {selected.favorite ? "★" : "☆"}
                  </button>
                  <button onClick={() => startEdit(selected)} className="text-xs px-3 py-1 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600">Edit</button>
                  <button onClick={() => archiveNote(selected)} className="text-xs px-3 py-1 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600">
                    {selected.archived ? "Unarchive" : "Archive"}
                  </button>
                  <button onClick={() => removeNote(selected.id)} className="text-xs px-3 py-1 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">Delete</button>
                </div>
              </div>
              {selected.linked_tickers.length > 0 && (
                <div className="flex gap-1 mb-3">
                  {selected.linked_tickers.map(t => <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-gold-500/10 text-gold-500">{t}</span>)}
                </div>
              )}
              {selected.tags.length > 0 && (
                <div className="flex gap-1 mb-4">
                  {selected.tags.map(t => <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-navy-700 text-slate-300">#{t}</span>)}
                </div>
              )}
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <pre className="whitespace-pre-wrap text-sm text-slate-300 font-sans leading-relaxed">{selected.content || "No content yet."}</pre>
              </div>
            </div>
          ) : (
            <div className="text-center py-16 text-slate-400">
              <p className="text-lg mb-2">Select a note or create a new one.</p>
              <p className="text-sm">Your research notes are persisted across sessions.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
