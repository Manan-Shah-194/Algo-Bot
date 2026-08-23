import { NextResponse } from "next/server";
import { createEntry, updateEntry, deleteEntry, getEntry, searchEntries, generateSummary, generateMonthlyReview } from "../../../lib/investment-journal";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const action = searchParams.get("action");

  if (id) {
    const entry = await getEntry(Number(id));
    if (!entry) return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    return NextResponse.json(entry);
  }

  if (action === "summary") {
    const summary = await generateSummary();
    return NextResponse.json(summary);
  }

  if (action === "monthly_review") {
    const year = Number(searchParams.get("year") ?? new Date().getFullYear());
    const month = Number(searchParams.get("month") ?? new Date().getMonth() + 1);
    const review = await generateMonthlyReview(year, month);
    return NextResponse.json(review);
  }

  const entries = await searchEntries({
    q: searchParams.get("q") ?? undefined,
    category: (searchParams.get("category") as any) ?? undefined,
    entry_type: (searchParams.get("entry_type") as any) ?? undefined,
    ticker: searchParams.get("ticker") ?? undefined,
    tag: searchParams.get("tag") ?? undefined,
    favorite: searchParams.get("favorite") === "true" ? true : undefined,
    archived: searchParams.get("archived") === "true" ? true : searchParams.get("archived") === "false" ? false : undefined,
    limit: Number(searchParams.get("limit")) || 50,
  });
  return NextResponse.json({ entries });
}

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    const entry = await createEntry(body);
    return NextResponse.json(entry, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const entry = await updateEntry(body.id, body);
    if (!entry) return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    return NextResponse.json(entry);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await deleteEntry(Number(id));
  return NextResponse.json({ ok: true });
}
