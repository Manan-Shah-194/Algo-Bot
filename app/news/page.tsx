"use client";

import { useEffect, useState, useCallback } from "react";
import ErrorBanner from "@/components/ErrorBanner";
import TickerAutocomplete from "@/components/TickerAutocomplete";

interface NewsItem {
  title: string;
  link: string;
  source: string;
  pubDate: string | null;
}

interface HeadlineSentiment {
  title: string;
  sentiment: "positive" | "negative" | "neutral";
  score: number;
}

interface TickerSentiment {
  headlines: HeadlineSentiment[];
  aggregate: {
    label: string;
    avgScore: number;
    positive: number;
    negative: number;
    neutral: number;
  };
}

const SENTIMENT_COLORS: Record<string, string> = {
  positive: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800",
  negative: "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800",
  neutral: "text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-navy-800 border-slate-200 dark:border-navy-600",
};

type NewsSortKey = "date" | "sentiment";

export default function NewsPage() {
  const [general, setGeneral] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ticker, setTicker] = useState("");
  const [tickerNews, setTickerNews] = useState<NewsItem[]>([]);
  const [sentiment, setSentiment] = useState<TickerSentiment | null>(null);
  const [tickerLoading, setTickerLoading] = useState(false);
  const [tickerError, setTickerError] = useState<string | null>(null);
  const [searchedTicker, setSearchedTicker] = useState<string | null>(null);
  const [newsSort, setNewsSort] = useState<NewsSortKey>("date");
  const [sourceFilter, setSourceFilter] = useState<string>("All");

  const fetchGeneral = useCallback(async () => {
    try {
      const res = await fetch("/api/news");
      if (!res.ok) throw new Error(`Failed to load news (${res.status})`);
      const data = await res.json();
      setGeneral(data);
      setError(null);
    } catch (e: any) {
      setError(e.message || "Failed to load news");
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchGeneral(); }, [fetchGeneral]);

  useEffect(() => {
    const id = setInterval(fetchGeneral, 300_000);
    return () => clearInterval(id);
  }, [fetchGeneral]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const t = ticker.toUpperCase().trim();
    if (!t) return;
    setTickerLoading(true);
    setTickerError(null);
    setSearchedTicker(t);
    try {
      const res = await fetch(`/api/news?ticker=${encodeURIComponent(t)}`);
      if (!res.ok) throw new Error(`Failed to fetch news for ${t}`);
      const data = await res.json();
      setTickerNews(data.tickerNews || []);
      setSentiment(data.sentiment?.error ? null : data.sentiment);
    } catch (e: any) {
      setTickerError(e.message || "Failed to fetch ticker news");
      setTickerNews([]);
      setSentiment(null);
    }
    setTickerLoading(false);
  }

  function timeAgo(dateStr: string | null): string {
    if (!dateStr) return "";
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  const sources = ["All", ...Array.from(new Set(general.map((n) => n.source)))];
  const filteredGeneral = sourceFilter === "All" ? general : general.filter((n) => n.source === sourceFilter);

  const sortedTickerNews = [...tickerNews].slice(0, 20);
  if (newsSort === "sentiment" && sentiment?.headlines) {
    sortedTickerNews.sort((a, b) => {
      const sA = sentiment.headlines.find((h) => h.title === a.title);
      const sB = sentiment.headlines.find((h) => h.title === b.title);
      return (sB?.score ?? 50) - (sA?.score ?? 50);
    });
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 font-sans">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-slate-100 mb-8">Market News</h1>

      <form onSubmit={handleSearch} className="flex items-end gap-3 mb-8 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card">
        <div className="flex flex-col gap-1 flex-1">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Search ticker sentiment</label>
          <TickerAutocomplete value={ticker} onChange={setTicker} placeholder="e.g. TCS, RELIANCE, INFY" multiple
            className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500 w-full" />
        </div>
        <button
          type="submit"
          disabled={tickerLoading}
          className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50"
        >
          {tickerLoading ? "Analysing…" : "Analyse"}
        </button>
      </form>

      {tickerError && <div className="mb-6"><ErrorBanner message={tickerError} /></div>}

      {searchedTicker && !tickerLoading && tickerNews.length === 0 && (
        <div className="mb-6 bg-slate-50 dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 p-6 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">No news found for <span className="font-semibold">{searchedTicker}</span>. Try a different symbol.</p>
        </div>
      )}

      {searchedTicker && !tickerLoading && tickerNews.length > 0 && (
        <div className="mb-10">
          <div className="flex items-center gap-4 mb-4 flex-wrap">
            <h2 className="text-lg font-bold text-navy-950 dark:text-slate-100">{searchedTicker} Sentiment</h2>
            {sentiment && (
              <div className="flex items-center gap-3 text-sm">
                <span className={`px-3 py-1 rounded-full border font-semibold capitalize ${SENTIMENT_COLORS[sentiment.aggregate.label]}`}>
                  {sentiment.aggregate.label}
                </span>
                <span className="text-slate-400">
                  Score: {sentiment.aggregate.avgScore}/100
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">{sentiment.aggregate.positive} pos</span>
                <span className="text-red-500 dark:text-red-400">{sentiment.aggregate.negative} neg</span>
                <span className="text-slate-400">{sentiment.aggregate.neutral} neu</span>
              </div>
            )}
          </div>

          {sentiment && (
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide">Sort:</span>
              {(["date", "sentiment"] as const).map((key) => (
                <button
                  key={key}
                  onClick={() => setNewsSort(key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors capitalize ${
                    newsSort === key
                      ? "bg-navy-800 text-white"
                      : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-2">
            {sortedTickerNews.map((item, i) => {
              const s = sentiment?.headlines.find((h) => h.title === item.title) || sentiment?.headlines[i];
              return (
                <div key={i} className="flex items-start gap-3 bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-700 p-3">
                  {s && (
                    <span className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium border capitalize ${SENTIMENT_COLORS[s.sentiment]}`}>
                      {s.sentiment} {s.score}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-navy-950 dark:text-slate-200 hover:text-navy-600 dark:hover:text-gold-400 font-medium leading-snug"
                    >
                      {item.title}
                    </a>
                    <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                      {item.source} {item.pubDate && `· ${timeAgo(item.pubDate)}`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tickerLoading && (
        <div className="mb-10 text-center py-8 text-slate-400">
          <div className="animate-pulse">Analysing {searchedTicker} headlines...</div>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
        <h2 className="text-sm font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide">General Market News</h2>
        {sources.length > 2 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {sources.map((s) => (
              <button
                key={s}
                onClick={() => setSourceFilter(s)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  sourceFilter === s
                    ? "bg-navy-800 text-white"
                    : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <div className="mb-4"><ErrorBanner message={error} onRetry={fetchGeneral} /></div>}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="bg-white dark:bg-navy-900 rounded-lg p-4 border border-slate-200 dark:border-navy-700 animate-pulse">
              <div className="h-4 w-3/4 bg-slate-200 dark:bg-navy-700 rounded mb-2" />
              <div className="h-3 w-32 bg-slate-100 dark:bg-navy-800 rounded" />
            </div>
          ))}
        </div>
      ) : filteredGeneral.length === 0 && !error ? (
        <div className="text-center py-12 text-slate-400">No news available right now.</div>
      ) : (
        <div className="space-y-2">
          {filteredGeneral.map((item, i) => (
            <div key={i} className="bg-white dark:bg-navy-900 rounded-lg border border-slate-200 dark:border-navy-700 p-3">
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-navy-950 dark:text-slate-200 hover:text-navy-600 dark:hover:text-gold-400 font-medium leading-snug"
              >
                {item.title}
              </a>
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                {item.source} {item.pubDate && `· ${timeAgo(item.pubDate)}`}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
