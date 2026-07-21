import { NextResponse } from "next/server";
import { generateSmartAlerts } from "../../../lib/smart-alerts";

export async function GET() {
  try {
    const response = await generateSmartAlerts();
    return NextResponse.json(response);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate smart alerts" }, { status: 500 });
  }
}
