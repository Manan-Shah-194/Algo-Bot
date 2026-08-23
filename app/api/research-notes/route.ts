import { NextResponse } from "next/server";
import { createNote, searchNotes, updateNote, deleteNote, getNoteById, summarizeNote } from "../../../lib/research-notebook";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (id) {
    const note = await getNoteById(Number(id));
    if (!note) return NextResponse.json({ error: "Note not found" }, { status: 404 });
    return NextResponse.json(note);
  }

  const notes = await searchNotes({
    query: searchParams.get("q") ?? undefined,
    category: (searchParams.get("category") as any) ?? undefined,
    ticker: searchParams.get("ticker") ?? undefined,
    favorite: searchParams.get("favorite") === "true" ? true : undefined,
    archived: searchParams.get("archived") === "true" ? true : undefined,
    limit: Number(searchParams.get("limit")) || 50,
  });
  return NextResponse.json({ notes });
}

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.title) return NextResponse.json({ error: "title is required" }, { status: 400 });

    if (body.action === "summarize" && body.content) {
      const summary = summarizeNote(body.content);
      return NextResponse.json({ summary });
    }

    const note = await createNote(body);
    return NextResponse.json(note, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const note = await updateNote(body.id, body);
    if (!note) return NextResponse.json({ error: "Note not found" }, { status: 404 });
    return NextResponse.json(note);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  await deleteNote(Number(id));
  return NextResponse.json({ ok: true });
}
