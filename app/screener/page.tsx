"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import NLScreenerView from "@/components/hubs/screener/NLScreenerView";
import DiscoveryView from "@/components/hubs/screener/DiscoveryView";
import OpportunitiesView from "@/components/hubs/screener/OpportunitiesView";
import MAScannerView from "@/components/hubs/screener/MAScannerView";
import StrategyBuilderView from "@/components/hubs/screener/StrategyBuilderView";
import LongTermRadarView from "@/components/hubs/screener/LongTermRadarView";
import OngoingMomentumView from "@/components/hubs/screener/OngoingMomentumView";

type ScreenerTab =
  | "ai-screener"
  | "ongoing-momentum"
  | "discovery"
  | "opportunities"
  | "long-term"
  | "ma-scanner"
  | "strategies";

const TABS: { id: ScreenerTab; label: string }[] = [
  { id: "ai-screener", label: "AI Query Screener" },
  { id: "ongoing-momentum", label: "Ongoing Momentum (Live)" },
  { id: "discovery", label: "Discovery Engine" },
  { id: "opportunities", label: "Opportunities" },
  { id: "long-term", label: "Long-Term (Multibagger)" },
  { id: "ma-scanner", label: "Moving Averages" },
  { id: "strategies", label: "Strategy Builder" },
];

function ScreenerHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as ScreenerTab | null;
  const activeTab: ScreenerTab =
    rawTab && TABS.some((t) => t.id === rawTab) ? rawTab : "ai-screener";

  function switchTab(tab: ScreenerTab) {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "ai-screener") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const qs = params.toString();
    router.replace(qs ? `/screener?${qs}` : "/screener", { scroll: false });
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-navy-900 p-1 rounded-xl border border-slate-200 dark:border-navy-700">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => switchTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? "bg-navy-800 dark:bg-gold-500 text-white dark:text-navy-950 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-navy-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link href="/next-day-picks" className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-navy-700 text-slate-400 hover:text-gold-400 transition-colors">
            Tomorrow&apos;s Picks
          </Link>
          <Link href="/swing-analysis" className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-navy-700 text-slate-400 hover:text-gold-400 transition-colors">
            Swing
          </Link>
          <Link href="/short-selling" className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-navy-700 text-slate-400 hover:text-gold-400 transition-colors">
            Short Selling
          </Link>
        </div>
      </div>

      {activeTab === "ai-screener" && <NLScreenerView />}
      {activeTab === "ongoing-momentum" && <OngoingMomentumView />}
      {activeTab === "discovery" && <DiscoveryView />}
      {activeTab === "opportunities" && <OpportunitiesView />}
      {activeTab === "long-term" && <LongTermRadarView />}
      {activeTab === "ma-scanner" && <MAScannerView />}
      {activeTab === "strategies" && <StrategyBuilderView />}
    </main>
  );
}

export default function ScreenerPage() {
  return (
    <Suspense fallback={<div className="max-w-6xl mx-auto px-4 py-8 text-sm text-slate-400">Loading Unified Screener…</div>}>
      <ScreenerHubInner />
    </Suspense>
  );
}
