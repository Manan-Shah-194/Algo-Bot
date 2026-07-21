"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import ChatHeader from "@/components/chat/ChatHeader";
import ChatWindow from "@/components/chat/ChatWindow";
import ChatInput from "@/components/chat/ChatInput";
import SuggestedPrompts from "@/components/chat/SuggestedPrompts";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  intents?: string[];
  has_data?: boolean;
  timestamp: number;
  error?: boolean;
}

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (query: string) => {
    if (!query.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: query.trim(),
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMsg]);
    setLoading(true);
    setError(null);

    const history = messages.slice(-6).map(m => ({
      role: m.role,
      content: m.content,
    }));

    abortRef.current = new AbortController();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), history }),
        signal: abortRef.current.signal,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(errBody.error || `Error ${res.status}`);
      }

      const data = await res.json();

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.response,
        intents: data.intents,
        has_data: data.has_data,
        timestamp: Date.now(),
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (e: any) {
      if (e.name === "AbortError") return;
      setError(e.message);
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: e.message || "Something went wrong. Please try again.",
        timestamp: Date.now(),
        error: true,
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }, [messages, loading]);

  const regenerate = useCallback(() => {
    const lastUserMsg = [...messages].reverse().find(m => m.role === "user");
    if (!lastUserMsg) return;
    setMessages(prev => {
      const lastUserIdx = prev.map(m => m.role).lastIndexOf("user");
      return prev.slice(0, lastUserIdx);
    });
    setTimeout(() => sendMessage(lastUserMsg.content), 50);
  }, [messages, sendMessage]);

  const clearConversation = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setLoading(false);
  }, []);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    setLoading(false);
  }, []);

  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] max-w-4xl mx-auto">
      <ChatHeader
        messageCount={messages.length}
        onClear={clearConversation}
      />

      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-navy-950 dark:text-white mb-2">
              Stock Advisor AI
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm max-w-md">
              Ask about stocks, portfolio, trade plans, or market conditions.
              All insights come from the platform&apos;s own analysis engines.
            </p>
          </div>
          <SuggestedPrompts onSelect={sendMessage} />
        </div>
      ) : (
        <ChatWindow
          messages={messages}
          loading={loading}
          onRegenerate={regenerate}
        />
      )}

      <ChatInput
        onSend={sendMessage}
        onStop={stopGeneration}
        loading={loading}
        disabled={false}
      />
    </div>
  );
}
