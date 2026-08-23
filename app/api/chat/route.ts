import { NextRequest, NextResponse } from "next/server";
import { orchestrate } from "@/lib/chatbot";
import { requireApproved } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  try {
    const body = await req.json();
    const query = body.query as string;
    const history = body.history as { role: string; content: string }[] | undefined;

    if (!query || typeof query !== "string" || query.trim().length === 0) {
      return NextResponse.json({ error: "Query is required" }, { status: 400 });
    }

    const contextualQuery = buildContextualQuery(query, history);
    const result = await orchestrate(contextualQuery);

    return NextResponse.json({
      response: result.response,
      intents: result.intents,
      has_data: result.has_data,
      guard_passed: result.guard_passed,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: String(e?.message || "Internal server error") },
      { status: 500 }
    );
  }
}

function buildContextualQuery(query: string, history?: { role: string; content: string }[]): string {
  if (!history || history.length === 0) return query;

  const recent = history.slice(-4);
  const context = recent
    .map(m => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 200)}`)
    .join("\n");

  return `Previous conversation:\n${context}\n\nCurrent question: ${query}`;
}
