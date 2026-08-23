import { NextResponse } from "next/server";
import { analyzeDividend, analyzePortfolioDividends, getDividendCalendar, screenDividendStocks } from "../../../lib/dividend-intelligence";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker");
  const action = searchParams.get("action");

  try {
    if (action === "portfolio") {
      const result = await analyzePortfolioDividends();
      return NextResponse.json(result);
    }

    if (action === "calendar") {
      const result = await getDividendCalendar();
      return NextResponse.json(result);
    }

    if (action === "screener") {
      const result = await screenDividendStocks();
      return NextResponse.json({ stocks: result });
    }

    if (ticker) {
      const result = await analyzeDividend(ticker);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Provide ticker or action (portfolio, calendar, screener)" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
