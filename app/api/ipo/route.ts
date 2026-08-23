import { NextResponse } from "next/server";
import { addIPO, updateIPO, deleteIPO, getIPO, listIPOs, getIPODashboard, analyzeIPO, fetchLiveIPOs } from "../../../lib/ipo-intelligence";
import { fetchIPODetail, fetchLiveIPOData } from "../../../lib/ipo-intelligence/scraper";
import { analyzeIPOWithAI } from "../../../lib/ipo-intelligence/ai-analyzer";
import { clearCache } from "../../../lib/cache";
import { requireApproved } from "@/lib/api-auth";

export async function GET(req: Request) {
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const action = searchParams.get("action");
  const status = searchParams.get("status");
  const live = searchParams.get("live");
  const refresh = searchParams.get("refresh");

  if (action === "refresh") {
    clearCache("ipo_");
    clearCache("live_ipo");
    const liveIPOs = await fetchLiveIPOs();
    return NextResponse.json({ ok: true, refreshed: liveIPOs.length });
  }

  if (action === "test-scrape") {
    const results: any = {};
    const hdrs = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36", Accept: "text/html" };
    // Check an ipocentral detail page for GMP and other data
    try {
      const res = await fetch("https://ipocentral.in/gaja-alternative-ipo-gmp-price-date-allotment/", { headers: hdrs });
      const html = await res.text();
      const tables = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi) || [];
      results.detailTableCount = tables.length;
      results.detailTables = tables.map((t, i) => ({ index: i, preview: t.substring(0, 600) }));
      // Search for GMP mention
      const gmpMatch = html.match(/GMP[^<]{0,100}/gi);
      results.gmpMentions = gmpMatch?.slice(0, 5);
      // Search for lot size, subscription etc.
      const lotMatch = html.match(/lot\s*size[^<]{0,100}/gi);
      results.lotMentions = lotMatch?.slice(0, 3);
    } catch (e: any) { results.error = e.message; }
    return NextResponse.json(results);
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
  const authError = await requireApproved(); if (authError) return authError;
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
  const authError = await requireApproved(); if (authError) return authError;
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
  const authError = await requireApproved(); if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await deleteIPO(Number(id));
  return NextResponse.json({ ok: true });
}
