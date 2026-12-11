"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import ExitIntelligenceView from "@/components/hubs/exit/ExitIntelligenceView";
import PortfolioReviewView from "@/components/hubs/exit/PortfolioReviewView";

type ExitTab = "exit" | "review";

const TABS: { id: ExitTab; label: string }[] = [
  { id: "exit", label: "Exit Intelligence" },
  { id: "review", label: "Holdings Health Review" },
];

function ExitHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as ExitTab | null;
  const activeTab: ExitTab = rawTab === "review" ? "review" : "exit";

  function switchTab(tab: ExitTab) {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "exit") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const qs = params.toString();
    router.replace(qs ? `/exit-planning?${qs}` : "/exit-planning", { scroll: false });
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-sans">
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
          href="/portfolio-tracking"
          className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-navy-700 text-slate-500 dark:text-slate-300 hover:border-gold-500/40 hover:text-gold-400 transition-colors"
        >
          ← Back to Portfolio Hub
        </Link>
      </div>

      {activeTab === "exit" && <ExitIntelligenceView />}
      {activeTab === "review" && <PortfolioReviewView />}
    </main>
  );
}

export default function ExitPlanningPage() {
  return (
    <Suspense fallback={<div className="max-w-6xl mx-auto px-4 py-8 text-sm text-slate-400">Loading Exit &amp; Risk Review…</div>}>
      <ExitHubInner />
    </Suspense>
  );
}
