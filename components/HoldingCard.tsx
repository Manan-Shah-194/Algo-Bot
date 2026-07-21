"use client";

import { useState } from "react";
import { week52Proximity, type Holding, type Quote, type Recommendation } from "@/lib/types";
import { formatINR, signPrefix, CALL_COLORS } from "@/lib/format";
import ScoreBar from "./ScoreBar";
import Sparkline from "./Sparkline";

interface HoldingCardProps {
  holding: Holding;
  quote: Quote | undefined;
  recommendation: Recommendation | undefined;
  recsLoading: boolean;
  isExpanded: boolean;
  sparkData?: number[];
  onToggle: () => void;
  onDelete: (id: number) => void;
  onEdit: (id: number, data: { quantity?: number; avg_buy_price?: number }) => Promise<void>;
}

export default function HoldingCard({
  holding, quote, recommendation, recsLoading, isExpanded, sparkData, onToggle, onDelete, onEdit,
}: HoldingCardProps) {
  const [editing, setEditing] = useState(false);
  const [editQty, setEditQty] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [saving, setSaving] = useState(false);

  const pnl = quote ? { value: (quote.ltp - holding.avg_buy_price) * holding.quantity, pct: ((quote.ltp - holding.avg_buy_price) / holding.avg_buy_price) * 100 } : null;
  const callStyle = recommendation ? CALL_COLORS[recommendation.call] : null;

  function startEditing() { setEditQty(String(holding.quantity)); setEditPrice(String(holding.avg_buy_price)); setEditing(true); }
  async function handleSave() { setSaving(true); await onEdit(holding.id, { quantity: Number(editQty), avg_buy_price: Number(editPrice) }); setEditing(false); setSaving(false); }

  return (
    <div className="bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card hover:shadow-cardhover transition-shadow">
      <div className="flex items-center gap-4 p-4 cursor-pointer" onClick={onToggle}>
        <div className="min-w-[120px]">
          <a href={`/stock/${encodeURIComponent(holding.ticker)}`} onClick={(e) => e.stopPropagation()} className="font-bold text-navy-950 dark:text-slate-100 hover:text-navy-600 dark:hover:text-gold-400">{holding.ticker}</a>
          <div className="text-xs text-slate-400 dark:text-slate-500">{holding.exchange}</div>
        </div>
        <div className="hidden sm:block min-w-[100px]">
          <div className="text-sm text-slate-500 dark:text-slate-400">{holding.quantity} shares</div>
          <div className="text-xs text-slate-400 dark:text-slate-500">avg {formatINR(holding.avg_buy_price, 2)}</div>
        </div>
        {sparkData && sparkData.length >= 2 && <div className="hidden md:block"><Sparkline data={sparkData} width={80} height={28} /></div>}
        <div className="min-w-[90px] text-right">
          <div className="font-semibold text-navy-950 dark:text-slate-100">{quote ? formatINR(quote.ltp, 2) : <span className="text-slate-300 dark:text-slate-600">—</span>}</div>
          {quote && <div className={`text-xs ${quote.change_pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>{signPrefix(quote.change_pct)}{quote.change_pct.toFixed(2)}% today</div>}
          {week52Proximity(quote) === "high" && <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400">▲ near 52W high</span>}
          {week52Proximity(quote) === "low" && <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400">▼ near 52W low</span>}
        </div>
        <div className="min-w-[120px] text-right">
          {pnl ? (
            <>
              <div className={`font-semibold ${pnl.value >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>{signPrefix(pnl.value)}{formatINR(Math.abs(pnl.value))}</div>
              <div className={`text-xs ${pnl.pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>{signPrefix(pnl.pct)}{pnl.pct.toFixed(2)}%</div>
            </>
          ) : <span className="text-slate-300 dark:text-slate-600">—</span>}
        </div>
        <div className="ml-auto flex items-center gap-3">
          {recommendation ? (
            <div className={`px-3 py-1 rounded-full text-sm font-bold border ${callStyle?.bg} ${callStyle?.text} ${callStyle?.border}`}>
              {recommendation.call}
              <span className="font-normal ml-1 opacity-75">{recommendation.confidence}%</span>
            </div>
          ) : recsLoading ? (
            <div className="px-3 py-1 rounded-full text-sm text-slate-400 bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-600 animate-pulse">Analysing…</div>
          ) : null}
          <svg className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-slate-100 dark:border-navy-700 px-4 pb-4 pt-3">
          <div className="sm:hidden mb-3 text-sm text-slate-500 dark:text-slate-400">{holding.quantity} shares @ avg {formatINR(holding.avg_buy_price, 2)}</div>

          {recommendation ? (
            <RecommendationDetails recommendation={recommendation} />
          ) : recsLoading ? (
            <p className="text-sm text-slate-400 animate-pulse">Fetching recommendation…</p>
          ) : (
            <p className="text-sm text-slate-400">No recommendation data available.</p>
          )}

          {editing ? (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-navy-700">
              <div className="flex items-end gap-3 flex-wrap">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Quantity</label>
                  <input type="number" value={editQty} onChange={(e) => setEditQty(e.target.value)} min="0.01" step="any" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-28 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Buy Price</label>
                  <input type="number" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} min="0.01" step="any" className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-32 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
                </div>
                <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 text-sm font-medium disabled:opacity-50 transition-colors">{saving ? "Saving…" : "Save"}</button>
                <button onClick={() => setEditing(false)} className="px-3 py-2 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm">Cancel</button>
              </div>
            </div>
          ) : (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-navy-700 flex justify-end gap-4">
              <button onClick={startEditing} className="text-xs text-navy-600 dark:text-gold-400 hover:text-navy-800 dark:hover:text-gold-300 transition-colors">Edit holding</button>
              <button onClick={() => onDelete(holding.id)} className="text-xs text-red-400 hover:text-red-600 transition-colors">Remove holding</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RecommendationDetails({ recommendation }: { recommendation: Recommendation }) {
  const factors = recommendation.factors;

  return (
    <div className="space-y-4">
      {factors ? (
        <>
          <div className="grid grid-cols-5 gap-2">
            {(["technical", "fundamental", "valuation", "sentiment", "risk"] as const).map(key => {
              const f = factors[key];
              return (
                <div key={key} className="bg-slate-50 dark:bg-navy-800 rounded-lg p-2 text-center">
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 capitalize mb-0.5">{key}</div>
                  <div className={`text-sm font-bold ${!f.available ? "text-slate-300 dark:text-slate-600" : f.score >= 65 ? "text-emerald-600 dark:text-emerald-400" : f.score <= 35 ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {f.score}
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-navy-700 rounded-full h-1 mt-1">
                    <div className={`h-1 rounded-full ${f.score >= 65 ? "bg-emerald-500" : f.score <= 35 ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${f.score}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-500 dark:text-slate-400">Combined: {recommendation.combined_score}/100</span>
            {recommendation.data_quality != null && recommendation.data_quality < 80 && (
              <span className="text-xs text-amber-600 dark:text-amber-400">(data quality {recommendation.data_quality}%)</span>
            )}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          <ScoreBar label="Technical" value={recommendation.technical_score} />
          <ScoreBar label="Sentiment" value={recommendation.sentiment_score} />
          <ScoreBar label="Combined" value={recommendation.combined_score} highlight />
        </div>
      )}

      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{recommendation.reasoning}</p>
    </div>
  );
}
