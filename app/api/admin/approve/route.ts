import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { run } from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { email, action } = await req.json();
  if (!email || !["approve", "revoke"].includes(action)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const approved = action === "approve" ? 1 : 0;
  const approvedAt = action === "approve" ? new Date().toISOString() : null;

  await run(
    "UPDATE auth_users SET approved = ?, approved_at = ? WHERE email = ?",
    [approved, approvedAt, email]
  );

  return NextResponse.json({ ok: true });
}
