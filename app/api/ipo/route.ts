import { NextResponse } from "next/server";
import { addIPO, updateIPO, deleteIPO, getIPO, listIPOs, getIPODashboard, analyzeIPO, fetchLiveIPOs } from "../../../lib/ipo-intelligence";
import { fetchIPODetail, fetchLiveIPOData } from "../../../lib/ipo-intelligence/scraper";
import { analyzeIPOWithAI } from "../../../lib/ipo-intelligence/ai-analyzer";
import { clearCache } from "../../../lib/cache";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const action = searchParams.get("action");
  const status = searchParams.get("status");
  const live = searchParams.get("live");
  const refresh = searchParams.get("refresh");

  if (action === "refresh") {
    // Clear all IPO-related caches
    const cleared = clearCache("ipo_");
    console.log(`Cleared ${cleared} IPO cache entries`);
    // Re-fetch live data
    const liveIPOs = await fetchLiveIPOs();
    return NextResponse.json({ ok: true, refreshed: liveIPOs.length, cleared });
  }

  if (action === "dashboard") {
    const includeLive = live !== "false";
    const dashboard = await getIPODashboard(includeLive);
    return NextResponse.json(dashboard);
  }

  if (action === "live") {
    const liveIPOs = await fetchLiveIPOs();
    return NextResponse.json({ ipos: liveIPOs, count: liveIPOs.length });
  }

  if (action === "detail") {
    const url = searchParams.get("url");
    if (!url) return NextResponse.json({ error: "url parameter required" }, { status: 400 });
    const detail = await fetchIPODetail(url);
    if (!detail) return NextResponse.json({ error: "Could not fetch IPO detail" }, { status: 404 });
    return NextResponse.json(detail);
  }

  if (action === "analyze" && id) {
    const analysis = await analyzeIPO(Number(id));
    if (!analysis) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
    return NextResponse.json(analysis);
  }

  if (id) {
    const ipo = await getIPO(Number(id));
    if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
    return NextResponse.json(ipo);
  }

  const ipos = await listIPOs(status as any ?? undefined);
  return NextResponse.json({ ipos });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (body.action === "ai-analyze") {
      const analysis = await analyzeIPOWithAI(body.entry);
      return NextResponse.json(analysis);
    }

    if (!body.company_name) return NextResponse.json({ error: "company_name required" }, { status: 400 });
    const ipo = await addIPO(body);
    return NextResponse.json(ipo, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const ipo = await updateIPO(body.id, body);
    if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
    return NextResponse.json(ipo);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await deleteIPO(Number(id));
  return NextResponse.json({ ok: true });
}
