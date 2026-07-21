"use client";

import { useState } from "react";

interface AddHoldingFormProps {
  onAdd: (holding: { ticker: string; exchange: string; quantity: number; avg_buy_price: number }) => Promise<void>;
  onCancel: () => void;
}

export default function AddHoldingForm({ onAdd, onCancel }: AddHoldingFormProps) {
  const [ticker, setTicker] = useState("");
  const [exchange, setExchange] = useState("NSE");
  const [quantity, setQuantity] = useState("");
  const [avgPrice, setAvgPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    await onAdd({
      ticker: ticker.toUpperCase().trim(),
      exchange,
      quantity: Number(quantity),
      avg_buy_price: Number(avgPrice),
    });
    setTicker("");
    setQuantity("");
    setAvgPrice("");
    setSubmitting(false);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-3 flex-wrap mb-8 p-4 bg-white dark:bg-navy-900 rounded-xl border border-slate-200 dark:border-navy-700 shadow-card"
    >
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Ticker</label>
        <input
          placeholder="e.g. RELIANCE"
          value={ticker}
          onChange={(e) => setTicker(e.target.value)}
          required
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-40 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Exchange</label>
        <select
          value={exchange}
          onChange={(e) => setExchange(e.target.value)}
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
        >
          <option value="NSE">NSE</option>
          <option value="BSE">BSE</option>
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Quantity</label>
        <input
          type="number"
          placeholder="Qty"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          required
          min="0.01"
          step="any"
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-24 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Buy Price</label>
        <input
          type="number"
          placeholder="₹ Price"
          value={avgPrice}
          onChange={(e) => setAvgPrice(e.target.value)}
          required
          min="0.01"
          step="any"
          className="px-3 py-2 border border-slate-300 dark:border-navy-600 bg-white dark:bg-navy-800 dark:text-slate-100 rounded-lg w-32 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700 transition-colors text-sm font-medium disabled:opacity-50"
        >
          {submitting ? "Adding…" : "Add"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
