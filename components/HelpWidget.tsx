"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { getPageHelp } from "@/lib/help-content";

export default function HelpWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openSection, setOpenSection] = useState<number | null>(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const FALLBACK_HELP = {
    page: "This Page",
    icon: "M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    overview: "Use the sidebar menu to navigate between features. Click the Analyse button on any stock page for AI-powered recommendations.",
    sections: [
      { title: "Navigation", description: "Open the sidebar (hamburger menu, top-left) to access all features — portfolio, discovery, research, alerts, and more.", tips: ["Search for any stock using the search bar at the top", "Click any stock name to open its detailed analysis page"] },
      { title: "Getting Started", description: "Start by adding stocks to your watchlist or portfolio. Then use Analyse to get AI recommendations for each stock.", tips: ["Add holdings with your buy price to track P&L", "Set up alerts to get notified about price movements", "Use the AI Assistant for natural language queries about your portfolio"] },
    ],
  };

  const help = getPageHelp(pathname) || FALLBACK_HELP;

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    setTimeout(() => document.addEventListener("pointerdown", onPointer), 0);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  useEffect(() => {
    setOpen(false);
    setOpenSection(0);
  }, [pathname]);

  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="Page help"
        title="Help — what does this page do?"
        className={`fixed bottom-6 right-6 z-[80] w-11 h-11 rounded-full flex items-center justify-center font-bold text-base transition-all duration-200 select-none border ${
          open
            ? "bg-accent-500 text-white border-accent-400 shadow-lg"
            : "bg-navy-900 text-slate-400 border-navy-700 hover:text-slate-200 hover:border-navy-600 shadow-md"
        }`}
      >
        {open ? (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <span className="text-sm font-bold">?</span>
        )}
      </button>

      <div
        className={`fixed bottom-20 right-6 z-[80] w-80 max-h-[75vh] flex flex-col rounded-2xl border border-navy-700 bg-navy-950 shadow-xl transition-all duration-300 ${open ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none"}`}
        ref={panelRef}
      >
        <div className="flex items-start gap-3 p-4 border-b border-navy-700">
          <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center mt-0.5 bg-accent-500">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={help.icon} />
            </svg>
          </div>
          <div>
            <div className="font-semibold text-slate-100 text-sm">{help.page}</div>
            <div className="text-xs text-slate-400 leading-relaxed mt-0.5">{help.overview}</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain scrollbar-thin">
          {help.sections.map((section, i) => (
            <div key={i} className="border-b border-navy-800">
              <button
                className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors ${
                  openSection === i ? "text-accent-400" : "text-slate-300 hover:text-slate-200"
                }`}
                onClick={() => setOpenSection(openSection === i ? null : i)}
              >
                <span className="text-xs font-semibold">{section.title}</span>
                <svg
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${openSection === i ? "rotate-180" : ""}`}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {openSection === i && (
                <div className="px-4 pb-4">
                  <p className="text-xs text-slate-400 leading-relaxed mb-2">{section.description}</p>
                  {section.tips.length > 0 && (
                    <ul className="space-y-1.5">
                      {section.tips.map((tip, j) => (
                        <li key={j} className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
                          <span className="mt-1 w-1 h-1 rounded-full bg-accent-500 shrink-0" />
                          {tip}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-navy-700">
          <p className="text-[10px] text-slate-600 text-center">Press Esc or click outside to close</p>
        </div>
      </div>
    </>
  );
}
