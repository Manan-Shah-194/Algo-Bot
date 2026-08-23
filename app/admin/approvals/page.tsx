"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface DbUser {
  id: string;
  email: string;
  name: string;
  image: string;
  approved: number;
  admin: number;
  requested_at: string;
  approved_at: string | null;
}

export default function ApprovalsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [users, setUsers] = useState<DbUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionPending, setActionPending] = useState<string | null>(null);

  const isAdmin = (session?.user as any)?.admin;

  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/login"); return; }
    if (status === "authenticated" && !isAdmin) { router.replace("/"); return; }
    if (status === "authenticated" && isAdmin) loadUsers();
  }, [status, isAdmin]);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users");
      if (res.ok) setUsers(await res.json());
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(email: string, action: "approve" | "revoke") {
    setActionPending(email);
    try {
      await fetch("/api/admin/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, action }),
      });
      await loadUsers();
    } finally {
      setActionPending(null);
    }
  }

  if (status === "loading" || (loading && users.length === 0)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const pending = users.filter(u => !u.approved && !u.admin);
  const approved = users.filter(u => u.approved || u.admin);

  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-accent-500">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-slate-100">Access Approvals</h1>
        </div>
        <p className="text-sm text-slate-400">Manage who can access Stock Advisor.</p>
      </div>

      <section className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Pending</h2>
          {pending.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/20">
              {pending.length}
            </span>
          )}
        </div>

        {pending.length === 0 ? (
          <div className="rounded-2xl p-6 text-center text-slate-500 text-sm bg-navy-900 border border-navy-700">
            No pending requests
          </div>
        ) : (
          <div className="space-y-3">
            {pending.map(u => (
              <UserRow key={u.email} user={u} actionPending={actionPending}
                onApprove={() => handleAction(u.email, "approve")}
                onRevoke={() => handleAction(u.email, "revoke")} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Approved</h2>
        <div className="space-y-3">
          {approved.map(u => (
            <UserRow key={u.email} user={u} actionPending={actionPending}
              onApprove={() => handleAction(u.email, "approve")}
              onRevoke={() => handleAction(u.email, "revoke")} />
          ))}
        </div>
      </section>
    </main>
  );
}

function UserRow({ user, actionPending, onApprove, onRevoke }: {
  user: DbUser;
  actionPending: string | null;
  onApprove: () => void;
  onRevoke: () => void;
}) {
  const busy = actionPending === user.email;

  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl bg-navy-900 border border-navy-700">
      {user.image ? (
        <img src={user.image} alt={user.name} className="w-10 h-10 rounded-full shrink-0" />
      ) : (
        <div className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-sm font-bold text-slate-300 bg-accent-500/20">
          {user.name?.[0] ?? user.email[0].toUpperCase()}
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="font-medium text-slate-200 text-sm truncate">{user.name || "—"}</div>
        <div className="text-xs text-slate-500 truncate">{user.email}</div>
        {user.requested_at && (
          <div className="text-xs text-slate-600 mt-0.5">
            Requested {new Date(user.requested_at).toLocaleDateString()}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {user.admin ? (
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-accent-500/15 border border-accent-500/25 text-accent-400">
            Admin
          </span>
        ) : user.approved ? (
          <>
            <span className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
              Approved
            </span>
            <button onClick={onRevoke} disabled={busy}
              className="px-3 py-1 rounded-lg text-xs font-medium text-rose-400 transition-all disabled:opacity-40 bg-rose-500/10 border border-rose-500/15 hover:bg-rose-500/20">
              {busy ? "…" : "Revoke"}
            </button>
          </>
        ) : (
          <button onClick={onApprove} disabled={busy}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-all disabled:opacity-40 bg-accent-500 hover:bg-accent-600">
            {busy ? "Approving…" : "Approve"}
          </button>
        )}
      </div>
    </div>
  );
}
