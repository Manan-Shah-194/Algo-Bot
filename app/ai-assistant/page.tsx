"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ResearchAssistantView from "@/components/hubs/ai/ResearchAssistantView";
import QuickChatView from "@/components/hubs/ai/QuickChatView";
import CopilotHistoryView from "@/components/hubs/ai/CopilotHistoryView";
import MultiAgentView from "@/components/hubs/ai/MultiAgentView";

type AITab = "research" | "chat" | "copilot" | "multi-agent";

const TABS: { id: AITab; label: string; desc: string }[] = [
  { id: "research", label: "Research Assistant", desc: "Persistent research & intent routing" },
  { id: "chat", label: "Quick Chat", desc: "Fast stock & trade plan cards" },
  { id: "copilot", label: "Saved Copilot", desc: "Saved Q&A threads" },
  { id: "multi-agent", label: "10-Agent Deep Analysis", desc: "Specialist panel & conflict resolution" },
];

function AIAssistantHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as AITab | null;
  const activeTab: AITab =
    rawTab && TABS.some((t) => t.id === rawTab) ? rawTab : "research";
  const initialTicker = searchParams.get("ticker") || "";

  function switchTab(tab: AITab) {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "research") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const qs = params.toString();
    router.replace(qs ? `/ai-assistant?${qs}` : "/ai-assistant", { scroll: false });
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-navy-900 p-1 rounded-xl border border-slate-200 dark:border-navy-700">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => switchTab(t.id)}
              title={t.desc}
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
        <span className="text-xs text-slate-400 hidden sm:inline">
          {TABS.find((t) => t.id === activeTab)?.desc}
        </span>
      </div>

      {activeTab === "research" && <ResearchAssistantView />}
      {activeTab === "chat" && <QuickChatView />}
      {activeTab === "copilot" && <CopilotHistoryView />}
      {activeTab === "multi-agent" && <MultiAgentView initialTicker={initialTicker} />}
    </div>
  );
}

export default function AIAssistantPage() {
  return (
    <Suspense fallback={<div className="max-w-6xl mx-auto px-4 py-8 text-sm text-slate-400">Loading AI Copilot…</div>}>
      <AIAssistantHubInner />
    </Suspense>
  );
}
