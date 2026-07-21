"use client";

import { useState, useEffect, useRef } from "react";

interface Message { role: "user" | "assistant"; content: string; timestamp: string; }
interface Conversation { id: number; title: string; messages: Message[]; created_at: string; updated_at: string; }

const SUGGESTIONS = [
  "How is my portfolio doing?",
  "Analyze RELIANCE",
  "Compare TCS vs INFY",
  "What are the top opportunities?",
  "Show me risk analysis",
  "Any smart alerts?",
  "Explain my recommendation for HDFCBANK",
  "Sector rotation update",
];

export default function CopilotPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { loadConversations(); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function loadConversations() {
    const res = await fetch("/api/copilot");
    const data = await res.json();
    setConversations(data.conversations ?? []);
  }

  async function loadConversation(id: number) {
    const res = await fetch(`/api/copilot?id=${id}`);
    const conv = await res.json();
    setMessages(conv.messages ?? []);
    setActiveConv(id);
    setSideOpen(false);
  }

  async function send(query?: string) {
    const q = query || input.trim();
    if (!q || sending) return;
    setInput("");
    setSending(true);

    const userMsg: Message = { role: "user", content: q, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);

    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, conversationId: activeConv }),
      });
      const data = await res.json();
      const assistantMsg: Message = { role: "assistant", content: data.response ?? data.error ?? "No response", timestamp: new Date().toISOString() };
      setMessages(prev => [...prev, assistantMsg]);
      if (data.conversationId && !activeConv) {
        setActiveConv(data.conversationId);
      }
      loadConversations();
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Something went wrong. Please try again.", timestamp: new Date().toISOString() }]);
    }
    setSending(false);
  }

  function newChat() {
    setMessages([]);
    setActiveConv(null);
    setSideOpen(false);
  }

  async function deleteConv(id: number) {
    await fetch(`/api/copilot?id=${id}`, { method: "DELETE" });
    if (activeConv === id) newChat();
    loadConversations();
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 flex flex-col h-[calc(100vh-4rem)]">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-950 dark:text-white">AI Copilot</h1>
          <p className="text-sm text-slate-400">Ask anything about your portfolio, stocks, or market.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={newChat} className="text-sm px-3 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-600 text-navy-950 font-semibold transition-colors">
            New Chat
          </button>
          <button onClick={() => setSideOpen(!sideOpen)} className="text-sm px-3 py-1.5 rounded-lg bg-navy-700 text-slate-300 hover:bg-navy-600 transition-colors md:hidden">
            History
          </button>
        </div>
      </div>

      <div className="flex flex-1 gap-4 min-h-0">
        {/* Conversation History Sidebar */}
        <div className={`${sideOpen ? "block" : "hidden"} md:block w-full md:w-56 shrink-0 space-y-1 overflow-y-auto`}>
          <button onClick={newChat} className="w-full text-left text-xs px-3 py-2 rounded-lg bg-navy-800 text-slate-300 hover:bg-navy-700 mb-2">
            + New Conversation
          </button>
          {conversations.map(c => (
            <div key={c.id} className={`flex items-center gap-1 px-3 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
              activeConv === c.id ? "bg-gold-500/10 text-gold-500" : "text-slate-400 hover:bg-navy-800"
            }`}>
              <button onClick={() => loadConversation(c.id)} className="flex-1 text-left truncate">{c.title}</button>
              <button onClick={() => deleteConv(c.id)} className="text-slate-600 hover:text-red-400 shrink-0">x</button>
            </div>
          ))}
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-navy-800 rounded-xl border border-slate-200 dark:border-navy-700">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <p className="text-slate-400 text-sm mb-6">Start a conversation or try a suggestion:</p>
                <div className="grid grid-cols-2 gap-2 max-w-md">
                  {SUGGESTIONS.map(s => (
                    <button key={s} onClick={() => send(s)}
                      className="text-left text-xs px-3 py-2 rounded-lg border border-navy-700 text-slate-300 hover:border-gold-500/30 hover:bg-gold-500/5 transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] px-4 py-2.5 rounded-xl text-sm ${
                  msg.role === "user"
                    ? "bg-gold-500 text-navy-950"
                    : "bg-navy-900 text-slate-200"
                }`}>
                  <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="px-4 py-2.5 rounded-xl bg-navy-900 text-slate-400 text-sm animate-pulse">Thinking…</div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <div className="border-t border-slate-200 dark:border-navy-700 p-3">
            <div className="flex gap-2">
              <input value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
                placeholder="Ask about your portfolio, stocks, sectors…"
                disabled={sending}
                className="flex-1 px-4 py-2.5 bg-navy-900 border border-navy-700 text-slate-100 rounded-xl text-sm placeholder:text-slate-500 disabled:opacity-50" />
              <button onClick={() => send()} disabled={sending || !input.trim()}
                className="px-4 py-2.5 bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-950 font-semibold rounded-xl text-sm transition-colors">
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
