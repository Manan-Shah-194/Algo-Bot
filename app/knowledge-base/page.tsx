"use client";

import { useState, useEffect, useCallback } from "react";

interface KnowledgeDoc {
  id: number; filename: string; doc_type: string; content: string;
  chunks: { text: string; index: number }[]; linked_tickers: string[];
  size_bytes: number; created_at: string;
}

interface SearchResult { doc_id: number; filename: string; doc_type: string; chunk_text: string; score: number; chunk_index: number; }

const DOC_TYPES = [
  { value: "annual_report", label: "Annual Report" }, { value: "quarterly_report", label: "Quarterly Report" },
  { value: "research_report", label: "Research Report" }, { value: "news_article", label: "News Article" },
  { value: "earnings_transcript", label: "Earnings Transcript" }, { value: "investor_presentation", label: "Investor Presentation" },
  { value: "regulatory_filing", label: "Regulatory Filing" }, { value: "other", label: "Other" },
];

export default function KnowledgeBasePage() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [tickerFilter, setTickerFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ filename: "", doc_type: "other", content: "", linked_tickers: "" });
  const [selected, setSelected] = useState<KnowledgeDoc | null>(null);

  const loadDocs = useCallback(async () => {
    const params = new URLSearchParams();
    if (typeFilter) params.set("doc_type", typeFilter);
    if (tickerFilter) params.set("ticker", tickerFilter.toUpperCase());
    const res = await fetch(`/api/knowledge-base?${params}`);
    const data = await res.json();
    setDocs(data.documents ?? []);
    setLoading(false);
  }, [typeFilter, tickerFilter]);

  useEffect(() => { loadDocs(); }, [loadDocs]);

  async function searchDocs() {
    if (!searchQ.trim()) return;
    setSearching(true);
    const params = new URLSearchParams({ q: searchQ });
    if (typeFilter) params.set("doc_type", typeFilter);
    if (tickerFilter) params.set("ticker", tickerFilter.toUpperCase());
    const res = await fetch(`/api/knowledge-base?${params}`);
    const data = await res.json();
    setResults(data.results ?? []);
    setSearching(false);
  }

  async function addDoc() {
    const res = await fetch("/api/knowledge-base", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...addForm,
        linked_tickers: addForm.linked_tickers.split(",").map(t => t.trim().toUpperCase()).filter(Boolean),
      }),
    });
    if (res.ok) {
      setShowAdd(false);
      setAddForm({ filename: "", doc_type: "other", content: "", linked_tickers: "" });
      loadDocs();
    }
  }

  async function removeDoc(id: number) {
    await fetch(`/api/knowledge-base?id=${id}`, { method: "DELETE" });
    if (selected?.id === id) setSelected(null);
    loadDocs();
  }

  async function viewDoc(id: number) {
    const res = await fetch(`/api/knowledge-base?id=${id}`);
    const doc = await res.json();
    setSelected(doc);
  }

  function formatSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Knowledge Base</h1>
          <p className="text-sm text-slate-400">Upload and search research documents with keyword matching.</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-4 py-2 rounded-xl text-sm transition-colors">
          + Add Document
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="flex flex-1 min-w-[250px] max-w-lg gap-2">
          <input value={searchQ} onChange={e => setSearchQ(e.target.value)}
            onKeyDown={e => e.key === "Enter" && searchDocs()}
            placeholder="Search knowledge base…"
            className="flex-1 px-4 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm" />
          <button onClick={searchDocs} disabled={searching}
            className="px-4 py-2 bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold rounded-xl text-sm disabled:opacity-50">
            {searching ? "…" : "Search"}
          </button>
        </div>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm">
          <option value="">All Types</option>
          {DOC_TYPES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
        <input value={tickerFilter} onChange={e => setTickerFilter(e.target.value)} placeholder="Ticker filter"
          className="w-28 px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-xl text-sm" />
      </div>

      {/* Add Document Modal */}
      {showAdd && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6 space-y-4">
          <h3 className="font-semibold text-navy-950 dark:text-white">Add Document</h3>
          <div className="grid grid-cols-2 gap-3">
            <input value={addForm.filename} onChange={e => setAddForm({ ...addForm, filename: e.target.value })}
              placeholder="Document name" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
            <select value={addForm.doc_type} onChange={e => setAddForm({ ...addForm, doc_type: e.target.value })}
              className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm">
              {DOC_TYPES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </div>
          <input value={addForm.linked_tickers} onChange={e => setAddForm({ ...addForm, linked_tickers: e.target.value })}
            placeholder="Linked tickers (comma-separated)" className="w-full px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm" />
          <textarea value={addForm.content} onChange={e => setAddForm({ ...addForm, content: e.target.value })}
            placeholder="Paste document content here…" rows={10}
            className="w-full px-4 py-3 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm font-mono resize-y" />
          <div className="flex gap-3">
            <button onClick={addDoc} disabled={!addForm.filename || !addForm.content}
              className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold px-5 py-2 rounded-xl text-sm">Add</button>
            <button onClick={() => setShowAdd(false)} className="px-5 py-2 rounded-xl text-sm text-slate-400 hover:text-white">Cancel</button>
          </div>
        </div>
      )}

      {/* Search Results */}
      {results.length > 0 && (
        <div className="mb-6">
          <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Search Results ({results.length})</h3>
          <div className="space-y-2">
            {results.map((r, i) => (
              <div key={i} className="bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-navy-950 dark:text-white">{r.filename}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{r.doc_type}</span>
                  </div>
                  <span className="text-[10px] text-gold-500">Score: {r.score.toFixed(2)}</span>
                </div>
                <p className="text-xs text-slate-400 line-clamp-3">{r.chunk_text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Document Detail */}
      {selected && (
        <div className="mb-6 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-6">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="font-semibold text-navy-950 dark:text-white">{selected.filename}</h3>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs px-2 py-0.5 rounded bg-navy-700 text-slate-300">{selected.doc_type}</span>
                <span className="text-xs text-slate-500">{formatSize(selected.size_bytes)}</span>
                <span className="text-xs text-slate-500">{selected.chunks.length} chunks</span>
                <span className="text-xs text-slate-500">{new Date(selected.created_at).toLocaleDateString("en-IN")}</span>
              </div>
            </div>
            <button onClick={() => setSelected(null)} className="text-xs px-3 py-1 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600">Close</button>
          </div>
          {selected.linked_tickers.length > 0 && (
            <div className="flex gap-1 mb-3">
              {selected.linked_tickers.map(t => <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-gold-500/10 text-gold-500">{t}</span>)}
            </div>
          )}
          <pre className="whitespace-pre-wrap text-sm text-slate-300 font-sans leading-relaxed max-h-96 overflow-y-auto">{selected.content}</pre>
        </div>
      )}

      {/* Document List */}
      <div>
        <h3 className="font-semibold text-navy-950 dark:text-white mb-3">Documents ({docs.length})</h3>
        {loading && <div className="text-center py-8 text-slate-400">Loading…</div>}
        {!loading && docs.length === 0 && <div className="text-center py-8 text-slate-400">No documents yet. Add one to get started.</div>}
        <div className="space-y-2">
          {docs.map(doc => (
            <div key={doc.id} className="flex items-center justify-between bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 p-3">
              <button onClick={() => viewDoc(doc.id)} className="flex-1 text-left">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-navy-950 dark:text-white">{doc.filename}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{doc.doc_type}</span>
                  <span className="text-[10px] text-slate-500">{formatSize(doc.size_bytes)}</span>
                </div>
                {doc.linked_tickers.length > 0 && (
                  <div className="flex gap-1 mt-1">
                    {doc.linked_tickers.slice(0, 5).map(t => (
                      <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-gold-500/10 text-gold-500">{t}</span>
                    ))}
                  </div>
                )}
              </button>
              <button onClick={() => removeDoc(doc.id)} className="text-xs px-3 py-1 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 shrink-0 ml-2">
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
