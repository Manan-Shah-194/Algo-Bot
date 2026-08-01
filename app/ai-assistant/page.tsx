"use client";

import { useState, useEffect, useRef, useCallback } from "react";

interface AIMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  intent?: string;
  agents_used?: string[];
  confidence?: number;
  sources?: string[];
  multi_agent_analysis?: Record<string, any>;
  conversation_id?: string;
}

interface AIConversation {
  id: string;
  title: string;
  messages: AIMessage[];
  created_at: string;
  updated_at: string;
}

const AGENT_LABELS: Record<string, string> = {
  technical: "Technical Analyst",
  fundamental: "Fundamental Analyst",
  valuation: "Valuation Analyst",
  risk: "Risk Analyst",
  macro: "Macro/Sentiment Analyst",
  portfolio: "Portfolio Health",
  dividend: "Dividend Analyst",
  research: "Research Analyst",
  news: "News/Sentiment",
  sentiment: "Sentiment Analyst",
};

const SIGNAL_COLORS: Record<string, string> = {
  bullish: "text-emerald-600 dark:text-emerald-400",
  bearish: "text-red-600 dark:text-red-400",
  neutral: "text-amber-600 dark:text-amber-400",
  mixed: "text-purple-600 dark:text-purple-400",
};

const SUGGESTED_PROMPTS = [
  "How is my portfolio doing?",
  "Full analysis of RELIANCE",
  "Which holdings are risky?",
  "Compare TCS and INFY",
  "Sector rotation analysis",
  "Today's opportunities",
];

export default function AIAssistantPage() {
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedAgents, setExpandedAgents] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load conversations
  useEffect(() => {
    fetchConversations();
  }, []);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function fetchConversations() {
    try {
      const res = await fetch("/api/ai-assistant?action=conversations&limit=50");
      const data = await res.json();
      setConversations(data.conversations ?? []);
    } catch { /* ignore */ }
  }

  async function loadConversation(id: string) {
    try {
      const res = await fetch(`/api/ai-assistant?action=conversation&id=${id}`);
      if (!res.ok) return;
      const conv: AIConversation = await res.json();
      setActiveConvId(conv.id);
      setMessages(conv.messages);
    } catch { /* ignore */ }
  }

  function startNewChat() {
    setActiveConvId(null);
    setMessages([]);
    setInput("");
    inputRef.current?.focus();
  }

  async function deleteConv(id: string) {
    await fetch(`/api/ai-assistant?id=${id}`, { method: "DELETE" });
    if (activeConvId === id) startNewChat();
    setConversations(prev => prev.filter(c => c.id !== id));
  }

  const sendMessage = useCallback(async (query: string) => {
    if (!query.trim() || loading) return;
    const trimmed = query.trim();
    setInput("");
    setLoading(true);

    const userMsg: AIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      const res = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          conversation_id: activeConvId,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error);
      }

      const assistantMsg: AIMessage = await res.json();

      // Track conversation ID
      if (!activeConvId && assistantMsg.conversation_id) {
        setActiveConvId(assistantMsg.conversation_id);
      }

      setMessages(prev => [...prev, assistantMsg]);
      fetchConversations();
    } catch (e: any) {
      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: e.message || "Something went wrong.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, [activeConvId, loading]);

  function toggleAgent(msgId: string, agent: string) {
    const key = `${msgId}-${agent}`;
    setExpandedAgents(prev => ({ ...prev, [key]: !prev[key] }));
  }

  const filtered = conversations.filter(c =>
    c.title.toLowerCase().includes(search.toLowerCase()),
  );

  const isEmpty = messages.length === 0;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] bg-white dark:bg-navy-900">
      {/* Sidebar */}
      <div
        className={`${
          sidebarOpen ? "w-72" : "w-0"
        } transition-all duration-200 overflow-hidden border-r border-slate-200 dark:border-navy-700 flex flex-col bg-slate-50 dark:bg-navy-950`}
      >
        <div className="p-3 border-b border-slate-200 dark:border-navy-700">
          <button
            onClick={startNewChat}
            className="w-full px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            + New Chat
          </button>
          <input
            type="text"
            placeholder="Search conversations..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full mt-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 text-slate-700 dark:text-slate-200 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.map(conv => (
            <div
              key={conv.id}
              onClick={() => loadConversation(conv.id)}
              className={`group flex items-center gap-2 px-3 py-2.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-navy-800 border-b border-slate-100 dark:border-navy-800 ${
                activeConvId === conv.id
                  ? "bg-blue-50 dark:bg-navy-800 border-l-2 border-l-blue-500"
                  : ""
              }`}
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-700 dark:text-slate-200 truncate">
                  {conv.title}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {new Date(conv.updated_at).toLocaleDateString()}
                </p>
              </div>
              <button
                onClick={e => {
                  e.stopPropagation();
                  deleteConv(conv.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 text-xs px-1"
                title="Delete"
              >
                x
              </button>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-6">
              No conversations
            </p>
          )}
        </div>
      </div>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-2 border-b border-slate-200 dark:border-navy-700">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            title="Toggle sidebar"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
          <h1 className="text-base font-semibold text-navy-950 dark:text-white">
            AI Research Assistant
          </h1>
          {messages.length > 0 && (
            <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto">
              {messages.length} messages
            </span>
          )}
        </div>

        {/* Messages */}
        {isEmpty ? (
          <div className="flex-1 flex flex-col items-center justify-center px-4">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">
                AI Research Assistant
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-sm max-w-md">
                Unified stock research, portfolio analysis, and multi-agent deep
                analysis. Ask anything about your investments.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg w-full">
              {SUGGESTED_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt)}
                  className="text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-sm text-slate-700 dark:text-slate-300 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-navy-700 transition-colors shadow-sm"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {messages.map(msg => (
              <MessageBubble
                key={msg.id}
                msg={msg}
                expandedAgents={expandedAgents}
                onToggleAgent={(agent) => toggleAgent(msg.id, agent)}
              />
            ))}
            {loading && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 text-xs font-bold shrink-0">
                  AI
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-navy-800 px-4 py-3">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Input */}
        <div className="border-t border-slate-200 dark:border-navy-700 p-4">
          <form
            onSubmit={e => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-2 max-w-3xl mx-auto"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask about stocks, portfolio, or run a deep analysis..."
              disabled={loading}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-navy-700 text-white text-sm font-medium transition-colors disabled:cursor-not-allowed"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ── Message Bubble Component ─────────────────────────────────────── */

function MessageBubble({
  msg,
  expandedAgents,
  onToggleAgent,
}: {
  msg: AIMessage;
  expandedAgents: Record<string, boolean>;
  onToggleAgent: (agent: string) => void;
}) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] rounded-xl bg-navy-800 dark:bg-navy-700 text-white px-4 py-3 text-sm">
          {msg.content}
        </div>
      </div>
    );
  }

  const hasMultiAgent = msg.multi_agent_analysis && msg.agents_used && msg.agents_used.length > 0;

  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 text-xs font-bold shrink-0">
        AI
      </div>
      <div className="max-w-[85%] space-y-2">
        {/* Intent & confidence badges */}
        <div className="flex items-center gap-2 flex-wrap">
          {msg.intent && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium uppercase tracking-wide">
              {msg.intent.replace(/_/g, " ")}
            </span>
          )}
          {msg.confidence != null && msg.confidence > 0 && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400">
              {msg.confidence}% confidence
            </span>
          )}
        </div>

        {/* Main content */}
        <div className="rounded-xl bg-slate-100 dark:bg-navy-800 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          <FormattedContent content={msg.content} />
        </div>

        {/* Multi-agent collapsible sections */}
        {hasMultiAgent && (
          <div className="rounded-xl border border-slate-200 dark:border-navy-700 overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-navy-850 border-b border-slate-200 dark:border-navy-700">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Agent Analysis ({msg.agents_used!.length} agents)
              </span>
            </div>
            {msg.agents_used!.map(agent => {
              const key = `${msg.id}-${agent}`;
              const expanded = expandedAgents[key];
              const agentData = msg.multi_agent_analysis?.agents?.[agent];

              return (
                <div
                  key={agent}
                  className="border-b border-slate-100 dark:border-navy-700 last:border-b-0"
                >
                  <button
                    onClick={() => onToggleAgent(agent)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-navy-800 transition-colors"
                  >
                    <svg
                      className={`w-3 h-3 text-slate-400 transition-transform ${
                        expanded ? "rotate-90" : ""
                      }`}
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path d="M6 4l8 6-8 6V4z" />
                    </svg>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {AGENT_LABELS[agent] ?? agent}
                    </span>
                    {agentData && (
                      <>
                        <span
                          className={`text-[10px] font-medium ml-auto ${
                            SIGNAL_COLORS[agentData.signal] ?? "text-slate-500"
                          }`}
                        >
                          {agentData.signal?.toUpperCase()}
                        </span>
                        <span className="text-[10px] text-slate-400 ml-1">
                          {agentData.score}/100
                        </span>
                      </>
                    )}
                  </button>
                  {expanded && agentData && (
                    <div className="px-3 pb-2 pl-8 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                      <p>
                        Confidence: {agentData.confidence}%
                      </p>
                      {agentData.findings?.length > 0 && (
                        <div>
                          <span className="font-medium">Findings:</span>{" "}
                          {agentData.findings.join("; ")}
                        </div>
                      )}
                      {agentData.risks?.length > 0 && (
                        <div>
                          <span className="font-medium text-red-500">Risks:</span>{" "}
                          {agentData.risks.join("; ")}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Simple markdown-ish content renderer ─────────────────────────── */

function FormattedContent({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-2" />;

        // Bold headers
        if (line.startsWith("**") && line.endsWith("**")) {
          return (
            <p key={i} className="font-semibold text-slate-900 dark:text-white">
              {line.replace(/\*\*/g, "")}
            </p>
          );
        }

        // Table rows
        if (line.startsWith("|")) {
          if (line.includes("---")) return null;
          const cells = line
            .split("|")
            .filter(Boolean)
            .map(c => c.trim());
          return (
            <div key={i} className="flex gap-4 text-xs font-mono">
              {cells.map((cell, j) => (
                <span key={j} className="min-w-[60px]">
                  {cell.replace(/\*\*/g, "")}
                </span>
              ))}
            </div>
          );
        }

        // Bullet points
        if (line.startsWith("- ") || line.startsWith("  - ")) {
          const indent = line.startsWith("  ") ? "ml-4" : "";
          return (
            <p key={i} className={indent}>
              <InlineBold text={line.replace(/^[\s-]+/, "")} />
            </p>
          );
        }

        return (
          <p key={i}>
            <InlineBold text={line} />
          </p>
        );
      })}
    </div>
  );
}

function InlineBold({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <span key={i} className="font-semibold text-slate-900 dark:text-white">
              {part.slice(2, -2)}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
