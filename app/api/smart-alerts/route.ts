import { NextResponse } from "next/server";
import { generateSmartAlerts } from "../../../lib/smart-alerts";
import { requireApproved } from "@/lib/api-auth";

export async function GET() {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const response = await generateSmartAlerts();
    return NextResponse.json(response);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate smart alerts" }, { status: 500 });
  }
}
