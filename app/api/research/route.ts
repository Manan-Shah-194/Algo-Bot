import { NextRequest, NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import {
  createResearchItem,
  listResearchItems,
  updateResearchItem,
  deleteResearchItem,
} from "@/lib/research/hub";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const p = req.nextUrl.searchParams;
    const items = await listResearchItems({
      type: p.get("type") || undefined,
      category: p.get("category") || undefined,
      tag: p.get("tag") || undefined,
      ticker: p.get("ticker") || undefined,
      folder: p.get("folder") || undefined,
      search: p.get("search") || undefined,
    });
    return NextResponse.json({ items });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    const id = await createResearchItem({
      type: body.type || "note",
      title: body.title || "Untitled",
      content: body.content || "",
      category: body.category || "general",
      tags: body.tags || [],
      ticker_associations: body.ticker_associations || [],
      folder: body.folder || "Uncategorized",
    });
    return NextResponse.json({ id });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const updates: any = {};
    for (const k of ["title", "content", "category", "tags", "ticker_associations", "folder", "type"]) {
      if (body[k] !== undefined) updates[k] = body[k];
    }
    await updateResearchItem(body.id, updates);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await deleteResearchItem(id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
