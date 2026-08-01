"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface ResearchItem {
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

const CATEGORIES = [
  { value: "general", label: "General" },
  { value: "trading_idea", label: "Trading Idea" },
  { value: "thesis", label: "Thesis" },
  { value: "analysis", label: "Analysis" },
  { value: "watchlist_note", label: "Watchlist Note" },
  { value: "earnings", label: "Earnings" },
];

export default function ResearchHubPage() {
  const [items, setItems] = useState<ResearchItem[]>([]);
  const [selected, setSelected] = useState<ResearchItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [mobileView, setMobileView] = useState<"list" | "editor">("list");

  // Editor state
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState("general");
  const [editFolder, setEditFolder] = useState("Uncategorized");
  const [editTags, setEditTags] = useState("");
  const [editTickers, setEditTickers] = useState("");

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isNewRef = useRef(false);

  const loadItems = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (typeFilter) params.set("type", typeFilter);
    if (catFilter) params.set("category", catFilter);
    const res = await fetch(`/api/research?${params}`);
    const data = await res.json();
    setItems(data.items ?? []);
    setLoading(false);
  }, [search, typeFilter, catFilter]);

  useEffect(() => { loadItems(); }, [loadItems]);

  function populateEditor(item: ResearchItem) {
    setEditTitle(item.title);
    setEditContent(item.content);
    setEditCategory(item.category);
    setEditFolder(item.folder);
    setEditTags(item.tags.join(", "));
    setEditTickers(item.ticker_associations.join(", "));
  }

  function selectItem(item: ResearchItem) {
    flushSave();
    setSelected(item);
    populateEditor(item);
    isNewRef.current = false;
    setMobileView("editor");
  }

  async function createNew() {
    flushSave();
    const res = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "note", title: "Untitled Note" }),
    });
    if (res.ok) {
      const { id } = await res.json();
      const newItem: ResearchItem = {
        id,
        type: "note",
        title: "Untitled Note",
        content: "",
        category: "general",
        tags: [],
        ticker_associations: [],
        folder: "Uncategorized",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setSelected(newItem);
      populateEditor(newItem);
      isNewRef.current = true;
      setMobileView("editor");
      loadItems();
    }
  }

  // Auto-save with debounce
  function scheduleSave() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSave(), 2000);
  }

  function flushSave() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
      doSave();
    }
  }

  async function doSave() {
    if (!selected) return;
    await fetch("/api/research", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selected.id,
        title: editTitle,
        content: editContent,
        category: editCategory,
        folder: editFolder,
        tags: editTags.split(",").map((t) => t.trim()).filter(Boolean),
        ticker_associations: editTickers.split(",").map((t) => t.trim().toUpperCase()).filter(Boolean),
      }),
    });
    loadItems();
  }

  function handleFieldChange(setter: (v: string) => void) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setter(e.target.value);
      scheduleSave();
    };
  }

  async function handleDelete() {
    if (!selected) return;
    if (!confirm("Delete this item permanently?")) return;
    await fetch(`/api/research?id=${selected.id}`, { method: "DELETE" });
    setSelected(null);
    setMobileView("list");
    loadItems();
  }

  function goBack() {
    flushSave();
    setMobileView("list");
  }

  const inputClass =
    "w-full px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-gold-500";

  return (
    <main className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-navy-700 flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-bold text-navy-950 dark:text-white">Research Hub</h1>
          <p className="text-xs text-slate-400">Notes and documents in one place.</p>
        </div>
        <button
          onClick={createNew}
          className="bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold px-4 py-2 rounded-xl text-sm transition-colors"
        >
          + New Note
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Left pane — sidebar */}
        <div
          className={`w-full md:w-[30%] md:max-w-xs border-r border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 flex flex-col ${
            mobileView === "editor" ? "hidden md:flex" : "flex"
          }`}
        >
          {/* Search & filters */}
          <div className="p-3 space-y-2 border-b border-slate-200 dark:border-navy-700">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className={inputClass}
            />
            <div className="flex gap-2">
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={inputClass}>
                <option value="">All Types</option>
                <option value="note">Notes</option>
                <option value="document">Documents</option>
              </select>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={inputClass}>
                <option value="">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Item list */}
          <div className="flex-1 overflow-y-auto">
            {loading && <div className="text-center py-8 text-slate-400 text-sm">Loading...</div>}
            {!loading && items.length === 0 && (
              <div className="text-center py-8 text-slate-400 text-sm">No items yet.</div>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => selectItem(item)}
                className={`w-full text-left px-3 py-2.5 border-b border-slate-100 dark:border-navy-800 transition-colors ${
                  selected?.id === item.id
                    ? "bg-gold-500/10 border-l-2 border-l-gold-500"
                    : "hover:bg-slate-50 dark:hover:bg-navy-800"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs">{item.type === "document" ? "📄" : "📝"}</span>
                  <span className="font-medium text-sm text-navy-950 dark:text-white truncate">{item.title}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy-700 text-slate-300">{item.category}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(item.updated_at).toLocaleDateString("en-IN")}
                  </span>
                </div>
                {item.content && (
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{item.content.slice(0, 80)}</p>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Right pane — editor */}
        <div
          className={`flex-1 bg-white dark:bg-navy-950 flex flex-col ${
            mobileView === "list" ? "hidden md:flex" : "flex"
          }`}
        >
          {selected ? (
            <div className="flex-1 flex flex-col overflow-y-auto">
              {/* Mobile back button */}
              <div className="md:hidden px-3 py-2 border-b border-slate-200 dark:border-navy-700">
                <button onClick={goBack} className="text-sm text-gold-500 font-medium">
                  &larr; Back to list
                </button>
              </div>

              <div className="p-4 md:p-6 space-y-4 flex-1 flex flex-col">
                {/* Title */}
                <input
                  value={editTitle}
                  onChange={handleFieldChange(setEditTitle)}
                  onBlur={flushSave}
                  placeholder="Title"
                  className="w-full text-xl font-bold text-navy-950 dark:text-white bg-transparent border-none outline-none placeholder-slate-400"
                />

                {/* Metadata row */}
                <div className="flex flex-wrap gap-2">
                  <select
                    value={editCategory}
                    onChange={handleFieldChange(setEditCategory)}
                    className={`${inputClass} w-auto`}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                  <input
                    value={editFolder}
                    onChange={handleFieldChange(setEditFolder)}
                    onBlur={flushSave}
                    placeholder="Folder"
                    className={`${inputClass} w-40`}
                  />
                  <input
                    value={editTags}
                    onChange={handleFieldChange(setEditTags)}
                    onBlur={flushSave}
                    placeholder="Tags (comma-separated)"
                    className={`${inputClass} flex-1 min-w-[150px]`}
                  />
                </div>

                {/* Tickers */}
                <input
                  value={editTickers}
                  onChange={handleFieldChange(setEditTickers)}
                  onBlur={flushSave}
                  placeholder="Ticker associations (comma-separated, e.g. TCS, INFY)"
                  className={inputClass}
                />

                {/* Content */}
                <textarea
                  value={editContent}
                  onChange={handleFieldChange(setEditContent)}
                  onBlur={flushSave}
                  placeholder="Write your research here... (Markdown supported)"
                  className="flex-1 w-full px-4 py-3 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-900 dark:text-slate-100 rounded-xl text-sm font-mono resize-none focus:outline-none focus:ring-1 focus:ring-gold-500 min-h-[300px]"
                />

                {/* Delete */}
                <div className="flex justify-end">
                  <button
                    onClick={handleDelete}
                    className="text-xs px-4 py-2 rounded-xl bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400">
              <div className="text-center">
                <p className="text-lg mb-1">Select a note or create a new one</p>
                <p className="text-sm">Your research is auto-saved as you type.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
