"use client";

import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function PendingApprovalPage() {
  const { data: session, status, update } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
    if (status === "authenticated" && (session?.user as any)?.approved) {
      router.replace("/");
    }
  }, [status, session, router]);

  async function checkApproval() {
    await update();
    if ((session?.user as any)?.approved) {
      router.replace("/");
    }
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-navy-950">
        <div className="w-6 h-6 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const user = session?.user;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 bg-navy-950">
      <div className="w-full max-w-md text-center">
        <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-full mb-8 bg-accent-500/10 border border-accent-500/20">
          <svg className="w-9 h-9 text-accent-400 animate-spin" style={{ animationDuration: "8s" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>

        {user?.image && (
          <div className="flex justify-center mb-4">
            <img src={user.image} alt={user.name || ""} className="w-12 h-12 rounded-full ring-2 ring-accent-500/30" />
          </div>
        )}

        <h1 className="text-2xl font-bold text-slate-100 mb-2">Awaiting Approval</h1>
        <p className="text-slate-400 mb-1">
          Hi {user?.name?.split(" ")[0] ?? "there"} — your request is pending review.
        </p>
        <p className="text-slate-500 text-sm mb-8">
          You'll get full access once your account is approved. This typically takes a short while.
        </p>

        <div className="rounded-2xl p-6 mb-6 text-left bg-navy-900 border border-navy-700">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-accent-500/10 border border-accent-500/20">
              <svg className="w-4 h-4 text-accent-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
              </svg>
            </div>
            <div>
              <div className="text-sm font-medium text-slate-200">{user?.email}</div>
              <div className="text-xs text-slate-500">Signed in with Google</div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-400">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
            Access request submitted — pending approval
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={checkApproval}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all bg-accent-500 hover:bg-accent-600"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Check approval status
          </button>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="px-5 py-2.5 rounded-xl text-sm font-medium text-slate-400 transition-all bg-navy-800 border border-navy-700 hover:text-slate-300"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
