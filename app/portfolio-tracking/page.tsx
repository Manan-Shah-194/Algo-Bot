"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import HoldingsDashboardView from "@/components/hubs/portfolio/HoldingsDashboardView";
import PortfolioAnalyticsView from "@/components/hubs/portfolio/PortfolioAnalyticsView";

type PortfolioTab = "holdings" | "analytics";

const TABS: { id: PortfolioTab; label: string }[] = [
  { id: "holdings", label: "Holdings & Ledger" },
  { id: "analytics", label: "Performance & Analytics" },
];

function PortfolioHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as PortfolioTab | null;
  const activeTab: PortfolioTab = rawTab === "analytics" ? "analytics" : "holdings";

  function switchTab(tab: PortfolioTab) {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "holdings") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const qs = params.toString();
    router.replace(qs ? `/portfolio-tracking?${qs}` : "/portfolio-tracking", { scroll: false });
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex gap-1.5 bg-slate-100 dark:bg-navy-900 p-1 rounded-xl border border-slate-200 dark:border-navy-700">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => switchTab(t.id)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? "bg-navy-800 dark:bg-gold-500 text-white dark:text-navy-950 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-navy-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Link
          href="/exit-planning"
          className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-navy-700 text-slate-500 dark:text-slate-300 hover:border-gold-500/40 hover:text-gold-400 transition-colors"
        >
          Exit &amp; Risk Review →
        </Link>
      </div>

      {activeTab === "holdings" && <HoldingsDashboardView />}
      {activeTab === "analytics" && (
        <PortfolioAnalyticsView onGoToHoldings={() => switchTab("holdings")} />
      )}
    </main>
  );
}

export default function PortfolioTrackingPage() {
  return (
    <Suspense fallback={<div className="max-w-5xl mx-auto px-4 py-8 text-sm text-slate-400">Loading Portfolio Hub…</div>}>
      <PortfolioHubInner />
    </Suspense>
  );
}
