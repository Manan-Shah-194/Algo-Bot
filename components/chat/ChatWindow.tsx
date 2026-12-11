"use client";

import { useEffect, useRef } from "react";
import type { ChatMessage } from "@/components/hubs/ai/QuickChatView";
import ChatMessageBubble from "./ChatMessage";
import TypingIndicator from "./TypingIndicator";

interface ChatWindowProps {
  messages: ChatMessage[];
  loading: boolean;
  onRegenerate: () => void;
}

export default function ChatWindow({ messages, loading, onRegenerate }: ChatWindowProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto px-4 py-6 space-y-6"
    >
      {messages.map((msg, i) => (
        <ChatMessageBubble
          key={msg.id}
          message={msg}
          isLast={i === messages.length - 1 && msg.role === "assistant"}
          onRegenerate={onRegenerate}
        />
      ))}
      {loading && <TypingIndicator />}
      <div ref={bottomRef} />
    </div>
  );
}
