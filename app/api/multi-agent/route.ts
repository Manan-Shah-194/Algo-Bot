import { NextResponse } from "next/server";
import { orchestrate, ALL_AGENTS } from "../../../lib/multi-agent";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker");

  if (!ticker) return NextResponse.json({ error: "ticker is required" }, { status: 400 });

  const agentsParam = searchParams.get("agents");
  const agents = agentsParam ? agentsParam.split(",") as any[] : undefined;

  try {
    const result = await orchestrate({ ticker, agents });
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.ticker) return NextResponse.json({ error: "ticker is required" }, { status: 400 });

    const result = await orchestrate({
      ticker: body.ticker,
      agents: body.agents,
      include_portfolio_context: body.include_portfolio_context,
    });
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
