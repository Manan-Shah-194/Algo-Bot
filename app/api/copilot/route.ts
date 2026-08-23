import { NextResponse } from "next/server";
import { processQuery, getConversations, getConversation, deleteConversation } from "../../../lib/copilot";
import { requireApproved } from "@/lib/api-auth";

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.query) return NextResponse.json({ error: "query is required" }, { status: 400 });

    const result = await processQuery(body.query, body.conversationId);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Copilot error" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (id) {
    const conv = await getConversation(Number(id));
    if (!conv) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    return NextResponse.json(conv);
  }

  const conversations = await getConversations();
  return NextResponse.json({ conversations });
}

export async function DELETE(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  await deleteConversation(Number(id));
  return NextResponse.json({ ok: true });
}
