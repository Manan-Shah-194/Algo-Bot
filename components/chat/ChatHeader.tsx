"use client";

interface ChatHeaderProps {
  messageCount: number;
  onClear: () => void;
}

export default function ChatHeader({ messageCount, onClear }: ChatHeaderProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-navy-700">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
          AI Assistant
        </span>
      </div>
      {messageCount > 0 && (
        <button
          onClick={onClear}
          className="text-xs text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-navy-800"
        >
          Clear chat
        </button>
      )}
    </div>
  );
}
