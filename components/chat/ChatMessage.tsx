"use client";

import { useState } from "react";
import type { ChatMessage } from "@/components/hubs/ai/QuickChatView";
import MessageActions from "./MessageActions";
import StockCard from "./StockCard";
import ComparisonCard from "./ComparisonCard";
import RecommendationCard from "./RecommendationCard";
import OpportunityCard from "./OpportunityCard";
import TradePlanCard from "./TradePlanCard";
import PortfolioCard from "./PortfolioCard";

interface ChatMessageProps {
  message: ChatMessage;
  isLast: boolean;
  onRegenerate: () => void;
}

export default function ChatMessageBubble({ message, isLast, onRegenerate }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] ${isUser ? "order-2" : "order-1"}`}>
        {!isUser && (
          <div className="flex items-center gap-1.5 mb-1.5">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-navy-600 to-navy-800 flex items-center justify-center">
              <svg className="w-3 h-3 text-gold-400" fill="currentColor" viewBox="0 0 20 20">
                <path d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.547a1 1 0 01.64 1.894l-1.04.354L18 10.41v.18l-1.847 2.804 1.04.354a1 1 0 01-.64 1.894l-1.599-.547L11 16.677V18a1 1 0 11-2 0v-1.323l-3.954-1.582-1.599.547a1 1 0 01-.64-1.894l1.04-.354L2 10.59v-.18l1.847-2.804-1.04-.354a1 1 0 01.64-1.894l1.599.547L9 4.323V3a1 1 0 011-1z" />
              </svg>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">AI</span>
          </div>
        )}

        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser
              ? "bg-navy-800 text-white rounded-br-md"
              : message.error
              ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-bl-md"
              : "bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 text-slate-800 dark:text-slate-200 rounded-bl-md shadow-card"
          }`}
        >
          {isUser ? (
            <p className="text-sm whitespace-pre-wrap">{message.content}</p>
          ) : (
            <div className="space-y-3">
              <RichContent content={message.content} intents={message.intents} />
            </div>
          )}
        </div>

        {!isUser && isLast && !message.error && (
          <MessageActions content={message.content} onRegenerate={onRegenerate} />
        )}
      </div>
    </div>
  );
}

function RichContent({ content, intents }: { content: string; intents?: string[] }) {
  const cards = extractCards(content, intents);
  const textParts = content.split(/```[\s\S]*?```/g);
  const codeBlocks = content.match(/```[\s\S]*?```/g) ?? [];

  return (
    <div className="text-sm leading-relaxed">
      {cards.length > 0 && (
        <div className="space-y-3 mb-3">
          {cards.map((card, i) => (
            <div key={i}>{card}</div>
          ))}
        </div>
      )}
      <FormattedText content={content} />
    </div>
  );
}

function FormattedText({ content }: { content: string }) {
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2">
      {parts.map((part, i) => {
        if (part.startsWith("```")) {
          const lines = part.slice(3, -3).split("\n");
          const lang = lines[0]?.trim() || "";
          const code = (lang ? lines.slice(1) : lines).join("\n");
          return (
            <pre key={i} className="bg-slate-100 dark:bg-navy-900 rounded-lg p-3 overflow-x-auto text-xs font-mono">
              <code>{code}</code>
            </pre>
          );
        }

        return (
          <div key={i} className="space-y-1.5">
            {part.split("\n").map((line, j) => {
              if (!line.trim()) return <div key={j} className="h-2" />;

              if (line.startsWith("## ")) {
                return <h3 key={j} className="font-semibold text-sm mt-3 mb-1 text-navy-900 dark:text-white">{line.slice(3)}</h3>;
              }
              if (line.startsWith("# ")) {
                return <h2 key={j} className="font-bold text-base mt-3 mb-1 text-navy-900 dark:text-white">{line.slice(2)}</h2>;
              }
              if (line.startsWith("### ")) {
                return <h4 key={j} className="font-semibold text-sm mt-2 text-navy-900 dark:text-white">{line.slice(4)}</h4>;
              }
              if (line.match(/^[-•]\s/)) {
                return (
                  <div key={j} className="flex gap-2 pl-1">
                    <span className="text-gold-500 mt-0.5 shrink-0">•</span>
                    <span><InlineFormat text={line.replace(/^[-•]\s/, "")} /></span>
                  </div>
                );
              }
              if (line.match(/^\d+\.\s/)) {
                const num = line.match(/^(\d+)\.\s/)![1];
                return (
                  <div key={j} className="flex gap-2 pl-1">
                    <span className="text-navy-600 dark:text-gold-400 font-medium shrink-0">{num}.</span>
                    <span><InlineFormat text={line.replace(/^\d+\.\s/, "")} /></span>
                  </div>
                );
              }

              return <p key={j}><InlineFormat text={line} /></p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function InlineFormat({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i} className="font-semibold text-navy-900 dark:text-white">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("*") && part.endsWith("*")) {
          return <em key={i}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return <code key={i} className="bg-slate-100 dark:bg-navy-900 px-1 py-0.5 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function extractCards(content: string, intents?: string[]): React.ReactNode[] {
  // Cards are rendered based on intent types detected by the orchestration layer
  // This is a hook for future rich card rendering when structured data is passed
  return [];
}
