import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { all } from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await all(
    "SELECT id, email, name, image, approved, admin, requested_at, approved_at FROM auth_users ORDER BY requested_at DESC"
  );

  return NextResponse.json(users);
}
