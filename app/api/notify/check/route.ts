import { NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import { evaluateUserNotifications, type AppNotification } from "@/lib/notify-evaluator";

export type { AppNotification };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApproved();
  if (auth.error) return auth.error;

  try {
    const result = await evaluateUserNotifications(auth.userId);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Check failed" }, { status: 500 });
  }
}
