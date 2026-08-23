import { NextResponse } from "next/server";
import { saveStrategy, updateStrategy, deleteStrategy, listStrategies, runStrategy } from "../../../lib/strategy-builder";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const runId = searchParams.get("run");

  if (runId) {
    try {
      const result = await runStrategy(Number(runId));
      return NextResponse.json(result);
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
  }

  const strategies = await listStrategies();
  return NextResponse.json({ strategies });
}

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.name || !body.rules) {
      return NextResponse.json({ error: "name and rules are required" }, { status: 400 });
    }
    const strategy = await saveStrategy(body);
    return NextResponse.json(strategy, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const strategy = await updateStrategy(body.id, body);
    if (!strategy) return NextResponse.json({ error: "Strategy not found" }, { status: 404 });
    return NextResponse.json(strategy);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  await deleteStrategy(Number(id));
  return NextResponse.json({ ok: true });
}
