import { NextResponse } from "next/server";
import { requireApproved } from "@/lib/api-auth";
import {
  processQuery,
  listConversations,
  getConversation,
  deleteConversation,
} from "../../../lib/ai-assistant";

export async function POST(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    if (!body.query) {
      return NextResponse.json({ error: "query is required" }, { status: 400 });
    }

    const result = await processQuery(body.query, body.conversation_id);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message ?? "AI Assistant error" },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");
    const id = searchParams.get("id");

    if (action === "conversation" && id) {
      const conv = await getConversation(id);
      if (!conv) {
        return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
      }
      return NextResponse.json(conv);
    }

    // Default: list conversations
    const limit = Number(searchParams.get("limit")) || 20;
    const conversations = await listConversations(limit);
    return NextResponse.json({ conversations });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message ?? "AI Assistant error" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }
    await deleteConversation(id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message ?? "AI Assistant error" },
      { status: 500 },
    );
  }
}
