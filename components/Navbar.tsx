"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { useSession, signOut } from "next-auth/react";
import SearchBox from "./SearchBox";
import AlertsBell from "./AlertsBell";

const PRIMARY_NAV = [
  { href: "/portfolio-tracking", label: "Portfolio" },
  { href: "/screener", label: "Screener" },
  { href: "/next-day-picks", label: "Signals" },
  { href: "/ai-assistant", label: "AI" },
  { href: "/news", label: "News" },
];

const SIDEBAR_SECTIONS = [
  {
    title: "Daily Desk",
    items: [
      { href: "/", label: "Daily Action Center", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
      { href: "/screener?tab=ongoing-momentum", label: "Ongoing Momentum (Live)", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
      { href: "/next-day-picks", label: "Tomorrow's Picks", icon: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" },
      { href: "/swing-analysis", label: "Swing Analysis", icon: "M3 17l6-6 4 4 8-9M17 6h4v4" },
      { href: "/screener?tab=long-term", label: "Long-Term (Multibagger)", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
      { href: "/short-selling", label: "Short Selling (F&O)", icon: "M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" },
    ],
  },
  {
    title: "Research & Screener",
    items: [
      { href: "/screener", label: "Unified Screener", icon: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" },
      { href: "/ai-assistant", label: "AI Copilot", icon: "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" },
      { href: "/news", label: "Market News", icon: "M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" },
      { href: "/sector-rotation", label: "Sector Rotation", icon: "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" },
      { href: "/index-weight", label: "Index Weight Tracker", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
    ],
  },
  {
    title: "Portfolio & Risk",
    items: [
      { href: "/portfolio-tracking", label: "Portfolio Hub", icon: "M3 10h18M3 14h18M3 18h18M3 6h18" },
      { href: "/exit-planning", label: "Exit & Risk Review", icon: "M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" },
      { href: "/risk-management", label: "Risk & Position Sizing", icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" },
      { href: "/watchlist-manager", label: "Watchlist Manager", icon: "M5 5a2 2 0 012-2h6a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V5z" },
      { href: "/alerts", label: "Alerts & Triggers", icon: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" },
      { href: "/rebalance", label: "Rebalancing", icon: "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" },
    ],
  },
  {
    title: "Tools & Market Intel",
    collapsible: true,
    items: [
      { href: "/backtesting", label: "Strategy Backtesting", icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
      { href: "/ipo", label: "IPO Intelligence", icon: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" },
      { href: "/insider", label: "Institutional & Insider", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" },
      { href: "/earnings", label: "Earnings Intelligence", icon: "M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" },
      { href: "/compliance", label: "Tax Compliance", icon: "M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" },
      { href: "/journal", label: "Trade Journal", icon: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" },
    ],
  },
];

export default function Navbar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [dark, setDark] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(true);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("theme");
    // Default to dark for the premium look
    const prefersDark = saved ? saved === "dark" : true;
    setDark(prefersDark);
    document.documentElement.classList.toggle("dark", prefersDark);
  }, []);

  useEffect(() => { setSidebarOpen(false); }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSidebarOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    function handleClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [profileOpen]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }

  const isAdmin = (session?.user as any)?.admin;
  const user = session?.user;

  return (
    <>
      <nav className="border-b border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
              aria-label="Open menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <Link href="/" className="font-bold text-navy-950 dark:text-accent-400 text-xl shrink-0">
              Stock Advisor
            </Link>
          </div>

          {/* Center: search (desktop) */}
          <div className="hidden md:block flex-1 max-w-xs mx-4">
            <SearchBox />
          </div>

          {/* Right: nav links + profile */}
          <div className="flex items-center gap-1">
            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-1">
              {PRIMARY_NAV.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-navy-800 text-white"
                        : "text-slate-600 dark:text-slate-300 hover:text-navy-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-navy-800"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>

            <div className="w-px h-5 bg-slate-200 dark:bg-navy-700 mx-1" />
            <AlertsBell />

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 transition-colors"
              aria-label="Toggle theme"
            >
              {dark ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>

            {user && (
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setProfileOpen(o => !o)}
                  className="p-1 rounded-lg transition-colors hover:bg-slate-100 dark:hover:bg-navy-800"
                >
                  {user.image ? (
                    <img src={user.image} alt={user.name ?? ""} className="w-7 h-7 rounded-full" />
                  ) : (
                    <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-accent-500 text-white">
                      {user.name?.[0] ?? user.email?.[0]?.toUpperCase() ?? "U"}
                    </div>
                  )}
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-11 w-52 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700 shadow-cardhover py-1 z-[100]">
                    <div className="px-4 py-2 border-b border-slate-100 dark:border-navy-700">
                      <div className="text-sm font-medium text-navy-950 dark:text-slate-200 truncate">{user.name}</div>
                      <div className="text-xs text-slate-400 truncate">{user.email}</div>
                    </div>

                    {isAdmin && (
                      <Link href="/admin/approvals"
                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-accent-500 dark:text-accent-400 hover:bg-slate-50 dark:hover:bg-navy-700 transition-colors"
                        onClick={() => setProfileOpen(false)}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        Manage Approvals
                      </Link>
                    )}

                    <button
                      onClick={() => { setProfileOpen(false); signOut({ callbackUrl: "/login" }); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-500 hover:text-red-500 hover:bg-slate-50 dark:hover:bg-navy-700 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Backdrop — frosted glass */}
      <div
        className={`fixed inset-0 bg-black/30 backdrop-blur-md z-[60] transition-all duration-300 ${
          sidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Left sidebar */}
      <aside
        ref={sidebarRef}
        className={`fixed top-0 left-0 h-full w-72 bg-white dark:bg-navy-900 border-r border-slate-200 dark:border-navy-700 z-[70] transform transition-transform duration-300 ease-out ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } flex flex-col`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-navy-700 shrink-0">
          <span className="font-semibold text-navy-950 dark:text-white text-base">Navigation</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 transition-colors"
            aria-label="Close menu"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Mobile search */}
        <div className="md:hidden px-4 py-3 border-b border-slate-100 dark:border-navy-800 shrink-0">
          <SearchBox />
        </div>

        {/* Scrollable nav */}
        <div className="flex-1 overflow-y-auto overscroll-contain py-3 px-3 space-y-5">
          {SIDEBAR_SECTIONS.map((section) => {
            const isCollapsible = "collapsible" in section && section.collapsible;
            const isOpen = !isCollapsible || toolsOpen;
            return (
              <div key={section.title}>
                {isCollapsible ? (
                  <button
                    type="button"
                    onClick={() => setToolsOpen((o) => !o)}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2 mb-2 hover:text-slate-200 transition-colors"
                  >
                    <span>{section.title}</span>
                    <span>{toolsOpen ? "▾" : "▸"}</span>
                  </button>
                ) : (
                  <div className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2 mb-2">
                    {section.title}
                  </div>
                )}
                {isOpen && (
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const active = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                            active
                              ? "bg-accent-500/10 text-accent-600 dark:text-accent-400 border border-accent-500/20"
                              : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-navy-800 border border-transparent"
                          }`}
                        >
                          <svg
                            className={`w-4 h-4 shrink-0 ${active ? "text-accent-500" : "text-slate-400 dark:text-slate-500"}`}
                            fill="none" stroke="currentColor" viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
                          </svg>
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sidebar footer */}
        <div className="px-3 py-4 shrink-0 space-y-1 border-t border-slate-200 dark:border-navy-700">
          {isAdmin && (
            <Link href="/admin/approvals"
              className="flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-all text-accent-500 dark:text-accent-400 hover:bg-accent-500/10"
              onClick={() => setSidebarOpen(false)}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Manage Approvals
            </Link>
          )}

          <button
            onClick={toggleTheme}
            className="flex items-center gap-3 px-3 py-2.5 text-sm text-slate-400 hover:text-slate-200 rounded-xl w-full transition-colors"
          >
            {dark ? (
              <>
                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                Light mode
              </>
            ) : (
              <>
                <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
                Dark mode
              </>
            )}
          </button>

          {user && (
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex items-center gap-3 px-3 py-2.5 text-sm text-slate-500 hover:text-rose-400 rounded-xl w-full transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              Sign out
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
