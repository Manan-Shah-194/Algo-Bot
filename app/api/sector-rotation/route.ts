import { NextResponse } from "next/server";
import { generateSectorRotation } from "../../../lib/sector-rotation";
import { requireApproved } from "@/lib/api-auth";

export async function GET() {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const report = await generateSectorRotation();
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate sector rotation report" }, { status: 500 });
  }
}
