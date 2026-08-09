"use client";

import { useEffect, useRef, useState } from "react";

interface SearchResult {
  symbol: string;
  yahoo: string;
  name: string;
  exchange: string;
  type: string;
}

interface TickerAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (result: SearchResult) => void;
  placeholder?: string;
  className?: string;
  multiple?: boolean;
}

export default function TickerAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder = "Enter ticker (e.g. RELIANCE)",
  className = "",
  multiple = false,
}: TickerAutocompleteProps) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    const raw = multiple ? value.split(",").pop()?.trim() || "" : value.trim();
    if (raw.length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(raw)}`);
        if (res.ok) {
          const data = await res.json();
          setResults(Array.isArray(data) ? data.slice(0, 6) : []);
          setOpen(true);
          setHighlighted(0);
        }
      } catch {
        setResults([]);
      }
      setLoading(false);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [value, multiple]);

  function selectResult(r: SearchResult) {
    if (multiple) {
      const parts = value.split(",").map(s => s.trim()).filter(Boolean);
      parts.pop();
      parts.push(r.symbol);
      onChange(parts.join(", ") + ", ");
    } else {
      onChange(r.symbol);
    }
    onSelect?.(r);
    setOpen(false);
    setResults([]);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted(h => Math.min(h + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted(h => Math.max(h - 1, 0));
    } else if (e.key === "Enter" && results[highlighted]) {
      e.preventDefault();
      selectResult(results[highlighted]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={boxRef} className="relative">
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => results.length > 0 && setOpen(true)}
        placeholder={placeholder}
        className={className || "bg-white dark:bg-navy-800 border border-slate-300 dark:border-navy-600 rounded-lg px-3 py-2 text-sm w-full dark:text-slate-100"}
      />
      {open && (
        <div className="absolute top-full mt-1 left-0 right-0 z-50 bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-600 shadow-lg overflow-hidden max-h-60 overflow-y-auto">
          {loading && results.length === 0 ? (
            <div className="px-3 py-2.5 text-sm text-slate-400 animate-pulse">Searching...</div>
          ) : results.length === 0 ? (
            <div className="px-3 py-2.5 text-sm text-slate-400">No matches</div>
          ) : (
            results.map((r, i) => (
              <button
                key={r.yahoo}
                onClick={() => selectResult(r)}
                onMouseEnter={() => setHighlighted(i)}
                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                  i === highlighted ? "bg-slate-100 dark:bg-navy-800" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-navy-950 dark:text-slate-100 truncate">{r.name}</div>
                  <div className="text-xs text-slate-400">{r.symbol}</div>
                </div>
                <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400">
                  {r.exchange}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
