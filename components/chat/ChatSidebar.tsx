"use client";

interface ChatSidebarProps {
  visible: boolean;
  onClose: () => void;
}

export default function ChatSidebar({ visible, onClose }: ChatSidebarProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-72 bg-white dark:bg-navy-900 border-r border-slate-200 dark:border-navy-700 h-full p-4 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-sm text-navy-900 dark:text-white">Conversations</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Session-based conversations. History is preserved during the current browser session.
        </p>
      </div>
    </div>
  );
}
