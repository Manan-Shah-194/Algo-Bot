"use client";

export default function TypingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%]">
        <div className="flex items-center gap-1.5 mb-1.5">
          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-navy-600 to-navy-800 flex items-center justify-center">
            <svg className="w-3 h-3 text-gold-400" fill="currentColor" viewBox="0 0 20 20">
              <path d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.547a1 1 0 01.64 1.894l-1.04.354L18 10.41v.18l-1.847 2.804 1.04.354a1 1 0 01-.64 1.894l-1.599-.547L11 16.677V18a1 1 0 11-2 0v-1.323l-3.954-1.582-1.599.547a1 1 0 01-.64-1.894l1.04-.354L2 10.59v-.18l1.847-2.804-1.04-.354a1 1 0 01.64-1.894l1.599.547L9 4.323V3a1 1 0 011-1z" />
            </svg>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">AI</span>
        </div>
        <div className="bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-2xl rounded-bl-md px-4 py-3 shadow-card">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:0ms]" />
            <div className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:150ms]" />
            <div className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:300ms]" />
          </div>
        </div>
      </div>
    </div>
  );
}
