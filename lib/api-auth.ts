import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";

export type AuthResult =
  | { error: NextResponse; userId: null }
  | { error: null; userId: string };

export async function requireApproved(): Promise<AuthResult> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }), userId: null };
  }
  if (!(session.user as any).approved) {
    return { error: NextResponse.json({ error: "Account not approved" }, { status: 403 }), userId: null };
  }
  return { error: null, userId: session.user.email };
}

export async function requireAdmin(): Promise<NextResponse | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(session.user as any).admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
