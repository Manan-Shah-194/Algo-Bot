import { NextResponse } from "next/server";
import { getWatchlistAnalysis, getFolders, createFolder, deleteFolder, getMetadata, updateMetadata } from "../../../lib/watchlist-manager";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");

  if (action === "folders") {
    const folders = await getFolders();
    return NextResponse.json({ folders });
  }

  if (action === "metadata") {
    const symbol = searchParams.get("symbol");
    if (!symbol) return NextResponse.json({ error: "symbol required" }, { status: 400 });
    const meta = await getMetadata(symbol);
    return NextResponse.json(meta ?? {});
  }

  try {
    const result = await getWatchlistAnalysis(auth.userId);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  try {
    const body = await req.json();

    if (body.action === "create_folder") {
      const folder = await createFolder(body.name, body.description, body.color);
      return NextResponse.json(folder, { status: 201 });
    }

    if (body.action === "update_metadata") {
      await updateMetadata(body.symbol, body);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireApproved(); if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const folderId = searchParams.get("folder_id");
  if (!folderId) return NextResponse.json({ error: "folder_id required" }, { status: 400 });
  await deleteFolder(Number(folderId));
  return NextResponse.json({ ok: true });
}
