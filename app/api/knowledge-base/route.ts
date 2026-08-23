import { NextResponse } from "next/server";
import { addDocument, listDocuments, deleteDocument, getDocById, searchKnowledge } from "../../../lib/knowledge-base";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const query = searchParams.get("q");

  if (id) {
    const doc = await getDocById(Number(id));
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    return NextResponse.json(doc);
  }

  if (query) {
    const results = await searchKnowledge({
      query,
      doc_type: (searchParams.get("doc_type") as any) ?? undefined,
      ticker: searchParams.get("ticker") ?? undefined,
      limit: Number(searchParams.get("limit")) || 10,
    });
    return NextResponse.json({ results });
  }

  const docs = await listDocuments({
    doc_type: (searchParams.get("doc_type") as any) ?? undefined,
    ticker: searchParams.get("ticker") ?? undefined,
    limit: Number(searchParams.get("limit")) || 50,
  });
  return NextResponse.json({ documents: docs });
}

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.filename || !body.content) {
      return NextResponse.json({ error: "filename and content are required" }, { status: 400 });
    }
    const doc = await addDocument(body);
    return NextResponse.json(doc, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  await deleteDocument(Number(id));
  return NextResponse.json({ ok: true });
}
