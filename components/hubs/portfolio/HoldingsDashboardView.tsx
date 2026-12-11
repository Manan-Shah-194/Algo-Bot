"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import type { Holding, Quote, Recommendation } from "@/lib/types";
import PortfolioSummary from "@/components/PortfolioSummary";
import HoldingCard from "@/components/HoldingCard";
import AddHoldingForm from "@/components/AddHoldingForm";
import AnalysisProgress from "@/components/AnalysisProgress";
import ErrorBanner from "@/components/ErrorBanner";
import AllocationChart from "@/components/AllocationChart";
import BuyIdeas from "@/components/BuyIdeas";
import PnlHistoryChart from "@/components/PnlHistoryChart";
import EventsCalendar from "@/components/EventsCalendar";
import TransactionSection from "@/components/TransactionSection";

type SortKey = "ticker" | "pnl" | "pnl_pct" | "value" | "recommendation";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "ticker", label: "Ticker" },
  { key: "value", label: "Value" },
  { key: "pnl", label: "P&L" },
  { key: "pnl_pct", label: "P&L %" },
  { key: "recommendation", label: "Signal" },
];

const REC_ORDER: Record<string, number> = { Buy: 0, Hold: 1, Sell: 2 };

export default function HoldingsDashboardView() {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [recs, setRecs] = useState<Record<string, Recommendation>>({});
  const [sparklines, setSparklines] = useState<Record<string, number[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quoteErrors, setQuoteErrors] = useState<Record<string, string>>({});
  const [recsLoading, setRecsLoading] = useState(false);
  const [recsProgress, setRecsProgress] = useState({ done: 0, total: 0 });
  const [expandedTicker, setExpandedTicker] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("pnl");
  const [sortAsc, setSortAsc] = useState(false);
  const refreshRef = useRef<ReturnType<typeof setInterval>>();

  const fetchHoldings = useCallback(async () => {
    try {
      const res = await fetch("/api/holdings");
      if (!res.ok) throw new Error(`Failed to load holdings (${res.status})`);
      const data = await res.json();
      setHoldings(data);
      setError(null);
      setLoading(false);
      return data as Holding[];
    } catch (e: any) {
      setError(e.message || "Failed to load holdings");
      setLoading(false);
      return [] as Holding[];
    }
  }, []);

  const fetchQuotes = useCallback(async (rows: Holding[]) => {
    const unique = [...new Set(rows.map((h) => h.ticker))];
    const results: Record<string, Quote> = {};
    const errors: Record<string, string> = {};
    await Promise.allSettled(
      unique.map(async (sym) => {
        try {
          const res = await fetch(`/api/markets/quote?sym=${encodeURIComponent(sym)}`);
          if (!res.ok) { errors[sym] = `Quote failed (${res.status})`; return; }
          results[sym] = await res.json();
        } catch { errors[sym] = "Network error"; }
      })
    );
    setQuotes(results);
    setQuoteErrors(errors);
  }, []);

  const fetchSparklines = useCallback(async (rows: Holding[]) => {
    const unique = [...new Set(rows.map((h) => h.ticker))];
    const results: Record<string, number[]> = {};
    await Promise.allSettled(
      unique.map(async (sym) => {
        try {
          const res = await fetch(`/api/markets/scenario?sym=${encodeURIComponent(sym)}`);
          if (!res.ok) return;
          const data = await res.json();
          if (data.history && Array.isArray(data.history)) {
            results[sym] = data.history.map((p: { close: number }) => p.close);
          }
        } catch {}
      })
    );
    setSparklines(results);
  }, []);

  const fetchRecommendations = useCallback(async (rows: Holding[]) => {
    const unique = [...new Set(rows.map((h) => h.ticker))];
    if (!unique.length) return;
    setRecsLoading(true);
    setRecsProgress({ done: 0, total: unique.length });

    const results: Record<string, Recommendation> = {};
    for (const sym of unique) {
      try {
        const res = await fetch(`/api/recommend?ticker=${encodeURIComponent(sym)}`);
        if (res.ok) results[sym] = await res.json();
      } catch {}
      setRecsProgress((prev) => ({ ...prev, done: prev.done + 1 }));
      setRecs({ ...results });
    }
    setRecsLoading(false);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const rows = await fetchHoldings();
    if (rows.length) {
      await fetchQuotes(rows);
      fetchSparklines(rows);
      fetchRecommendations(rows);
    }
  }, [fetchHoldings, fetchQuotes, fetchSparklines, fetchRecommendations]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    refreshRef.current = setInterval(async () => {
      if (!holdings.length) return;
      await fetchQuotes(holdings);
    }, 120_000);
    return () => clearInterval(refreshRef.current);
  }, [holdings, fetchQuotes]);

  async function handleAdd(data: { ticker: string; exchange: string; quantity: number; avg_buy_price: number }) {
    try {
      const res = await fetch("/api/holdings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(`Failed to add holding (${res.status})`);
      setShowForm(false);
      const rows = await fetchHoldings();
      await fetchQuotes(rows);
      fetchSparklines(rows);
      fetchRecommendations(rows);
    } catch (e: any) {
      setError(e.message || "Failed to add holding");
    }
  }

  async function handleEdit(id: number, data: { quantity?: number; avg_buy_price?: number }) {
    try {
      const res = await fetch("/api/holdings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...data }),
      });
      if (!res.ok) throw new Error(`Failed to update holding (${res.status})`);
      const rows = await fetchHoldings();
      await fetchQuotes(rows);
    } catch (e: any) {
      setError(e.message || "Failed to update holding");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Remove this holding? This cannot be undone.")) return;
    try {
      const res = await fetch("/api/holdings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error(`Failed to delete holding (${res.status})`);
      const rows = await fetchHoldings();
      await fetchQuotes(rows);
    } catch (e: any) {
      setError(e.message || "Failed to delete holding");
    }
  }

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(key === "ticker"); }
  }

  function exportCSV() {
    const header = "Ticker,Exchange,Quantity,Avg Buy Price,LTP,Current Value,P&L,P&L %";
    const rows = holdings.map((h) => {
      const q = quotes[h.ticker];
      const ltp = q?.ltp ?? "";
      const value = q ? q.ltp * h.quantity : "";
      const pnl = q ? (q.ltp - h.avg_buy_price) * h.quantity : "";
      const pnlPct = q ? (((q.ltp - h.avg_buy_price) / h.avg_buy_price) * 100).toFixed(2) : "";
      return [h.ticker, h.exchange, h.quantity, h.avg_buy_price, ltp, value, pnl, pnlPct].join(",");
    });
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalInvested = holdings.reduce((s, h) => s + h.avg_buy_price * h.quantity, 0);
  const totalCurrent = holdings.reduce((s, h) => {
    const q = quotes[h.ticker];
    return s + (q ? q.ltp * h.quantity : h.avg_buy_price * h.quantity);
  }, 0);
  const totalPnl = totalCurrent - totalInvested;
  const totalPnlPct = totalInvested ? (totalPnl / totalInvested) * 100 : 0;

  const recValues = Object.values(recs);
  const buyCount = recValues.filter((r) => r.call === "Buy").length;
  const holdCount = recValues.filter((r) => r.call === "Hold").length;
  const sellCount = recValues.filter((r) => r.call === "Sell").length;

  const failedQuotes = Object.keys(quoteErrors);

  const sortedHoldings = [...holdings].sort((a, b) => {
    const dir = sortAsc ? 1 : -1;
    const qA = quotes[a.ticker];
    const qB = quotes[b.ticker];

    switch (sortKey) {
      case "ticker":
        return dir * a.ticker.localeCompare(b.ticker);
      case "value": {
        const vA = qA ? qA.ltp * a.quantity : a.avg_buy_price * a.quantity;
        const vB = qB ? qB.ltp * b.quantity : b.avg_buy_price * b.quantity;
        return dir * (vA - vB);
      }
      case "pnl": {
        const pA = qA ? (qA.ltp - a.avg_buy_price) * a.quantity : 0;
        const pB = qB ? (qB.ltp - b.avg_buy_price) * b.quantity : 0;
        return dir * (pA - pB);
      }
      case "pnl_pct": {
        const ppA = qA ? ((qA.ltp - a.avg_buy_price) / a.avg_buy_price) * 100 : 0;
        const ppB = qB ? ((qB.ltp - b.avg_buy_price) / b.avg_buy_price) * 100 : 0;
        return dir * (ppA - ppB);
      }
      case "recommendation": {
        const rA = recs[a.ticker] ? REC_ORDER[recs[a.ticker].call] ?? 3 : 3;
        const rB = recs[b.ticker] ? REC_ORDER[recs[b.ticker].call] ?? 3 : 3;
        return dir * (rA - rB);
      }
      default:
        return 0;
    }
  });

  const allocationData = holdings
    .filter((h) => quotes[h.ticker])
    .map((h) => ({ ticker: h.ticker, value: quotes[h.ticker].ltp * h.quantity }));

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-navy-950 dark:text-slate-100">Holdings &amp; Ledger</h2>
          <p className="text-xs text-slate-400">Live valuations, recommendations, transactions, and upcoming events.</p>
        </div>
        <div className="flex items-center gap-2">
          {holdings.length > 0 && (
            <button
              onClick={exportCSV}
              className="px-4 py-2 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-600 text-navy-950 dark:text-slate-100 rounded-lg hover:bg-slate-50 dark:hover:bg-navy-800 transition-colors text-sm font-medium"
            >
              ⬇ CSV
            </button>
          )}
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium"
          >
            + Add Holding
          </button>
        </div>
      </div>

      {error && <div className="mb-6"><ErrorBanner message={error} onRetry={loadAll} /></div>}

      {failedQuotes.length > 0 && (
        <div className="mb-6">
          <ErrorBanner
            message={`Could not fetch quotes for: ${failedQuotes.join(", ")}`}
            onRetry={() => fetchQuotes(holdings)}
          />
        </div>
      )}

      {showForm && <AddHoldingForm onAdd={handleAdd} onCancel={() => setShowForm(false)} />}

      {holdings.length > 0 && Object.keys(quotes).length > 0 && (
        <>
          <PortfolioSummary
            invested={totalInvested}
            current={totalCurrent}
            pnl={totalPnl}
            pnlPct={totalPnlPct}
            recsLoading={recsLoading}
            recsProgress={recsProgress}
            buyCount={buyCount}
            holdCount={holdCount}
            sellCount={sellCount}
            hasRecs={recValues.length > 0}
          />
          <div className="grid md:grid-cols-[1fr_auto] gap-6 mb-8">
            <AllocationChart holdings={allocationData} />
          </div>
          <PnlHistoryChart />
        </>
      )}

      {holdings.length > 1 && (
        <div className="flex items-center gap-2 mb-4">
          <span className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide">Sort:</span>
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => handleSort(opt.key)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                sortKey === opt.key
                  ? "bg-navy-800 text-white"
                  : "bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-navy-700"
              }`}
            >
              {opt.label}
              {sortKey === opt.key && (sortAsc ? " ↑" : " ↓")}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white dark:bg-navy-900 rounded-xl p-5 border border-slate-200 dark:border-navy-700 shadow-card animate-pulse">
              <div className="h-5 w-32 bg-slate-200 dark:bg-navy-700 rounded mb-3" />
              <div className="h-4 w-64 bg-slate-100 dark:bg-navy-800 rounded" />
            </div>
          ))}
        </div>
      ) : holdings.length === 0 && !error ? (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg mb-2">No holdings yet</p>
          <button onClick={() => setShowForm(true)} className="text-navy-600 dark:text-gold-400 hover:text-navy-800 dark:hover:text-gold-300 font-medium">
            + Add your first holding
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedHoldings.map((h) => (
            <HoldingCard
              key={h.id}
              holding={h}
              quote={quotes[h.ticker]}
              recommendation={recs[h.ticker]}
              recsLoading={recsLoading}
              sparkData={sparklines[h.ticker]}
              isExpanded={expandedTicker === h.ticker}
              onToggle={() => setExpandedTicker(expandedTicker === h.ticker ? null : h.ticker)}
              onDelete={handleDelete}
              onEdit={handleEdit}
            />
          ))}
        </div>
      )}

      <TransactionSection />
      <EventsCalendar />
      <BuyIdeas />

      {recsLoading && (
        <div className="fixed bottom-4 right-4 z-50">
          <AnalysisProgress done={recsProgress.done} total={recsProgress.total} />
        </div>
      )}
    </div>
  );
}
