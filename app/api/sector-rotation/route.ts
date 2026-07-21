import { NextResponse } from "next/server";
import { generateSectorRotation } from "../../../lib/sector-rotation";

export async function GET() {
  try {
    const report = await generateSectorRotation();
    return NextResponse.json(report);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to generate sector rotation report" }, { status: 500 });
  }
}
