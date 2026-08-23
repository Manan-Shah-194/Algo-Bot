import { NextRequest, NextResponse } from "next/server";
import {
  getBehaviorAnalysis,
  generateCoachingInsights,
  generateMonthlyBehaviorReport,
  coachOnTrade,
  getTradeHistory,
  getScoreHistory,
} from "@/lib/behavioral";
import {
  analyzeDiaryEntry,
  generateMonthlyLessonReport,
  recallRelevantLessons,
} from "@/lib/behavioral/diary-analysis";
import {
  checkBeforeTrade,
  suggestRiskGuards,
  getTradeRules,
  setTradeRule,
  toggleTradeRule,
  deleteTradeRule,
} from "@/lib/behavioral/behavior-guards";
import { requireApproved } from "@/lib/api-auth";
import {
  getUserPeerStats,
  generateLeaderboard,
  peerBenchmarking,
  optInLeaderboard,
} from "@/lib/social/peer-comparison";

export async function GET(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const tab = req.nextUrl.searchParams.get("tab") || "overview";
  const ticker = req.nextUrl.searchParams.get("ticker") || "";

  try {
    switch (tab) {
      case "overview": {
        const [analysis, coaching, monthly] = await Promise.all([
          getBehaviorAnalysis(),
          generateCoachingInsights(),
          generateMonthlyBehaviorReport(),
        ]);
        return NextResponse.json({ analysis, coaching, monthly });
      }

      case "coaching":
        return NextResponse.json(await generateCoachingInsights());

      case "monthly":
        return NextResponse.json(await generateMonthlyBehaviorReport());

      case "peer-stats":
        return NextResponse.json(await getUserPeerStats());

      case "leaderboard": {
        const timeframe = (req.nextUrl.searchParams.get("timeframe") || "this_month") as any;
        return NextResponse.json(await generateLeaderboard(timeframe));
      }

      case "benchmark":
        return NextResponse.json(await peerBenchmarking());

      case "pre-trade": {
        if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
        const action = (req.nextUrl.searchParams.get("action") || "buy") as "buy" | "sell";
        const qty = parseInt(req.nextUrl.searchParams.get("qty") || "1");
        return NextResponse.json(await checkBeforeTrade(ticker, action, qty));
      }

      case "risk-guards": {
        if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
        const price = parseFloat(req.nextUrl.searchParams.get("price") || "0");
        return NextResponse.json(await suggestRiskGuards(ticker, price));
      }

      case "trade-rules":
        return NextResponse.json(await getTradeRules());

      case "lessons":
        return NextResponse.json(await generateMonthlyLessonReport());

      case "recall-lessons": {
        if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });
        const action = (req.nextUrl.searchParams.get("action") || "buy") as "buy" | "sell";
        return NextResponse.json(await recallRelevantLessons(ticker, action));
      }

      case "score-history":
        return NextResponse.json(await getScoreHistory(30));

      case "trade-history": {
        const limit = parseInt(req.nextUrl.searchParams.get("limit") || "50");
        return NextResponse.json(await getTradeHistory(ticker || undefined, limit));
      }

      default:
        return NextResponse.json({ error: "unknown tab" }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireApproved(); if (authError) return authError;
  const tab = req.nextUrl.searchParams.get("tab") || "";

  try {
    switch (tab) {
      case "set-rule": {
        const { ruleType, ruleText, ruleValue } = await req.json();
        return NextResponse.json(await setTradeRule(ruleType, ruleText, ruleValue));
      }

      case "toggle-rule": {
        const { id, enabled } = await req.json();
        await toggleTradeRule(id, enabled);
        return NextResponse.json({ ok: true });
      }

      case "delete-rule": {
        const { id } = await req.json();
        await deleteTradeRule(id);
        return NextResponse.json({ ok: true });
      }

      case "opt-in-leaderboard": {
        const { optIn } = await req.json();
        await optInLeaderboard(optIn);
        return NextResponse.json({ ok: true });
      }

      case "analyze-diary": {
        const { entryId, text } = await req.json();
        return NextResponse.json(await analyzeDiaryEntry(entryId, text));
      }

      case "coach-trade": {
        const { ticker, action } = await req.json();
        return NextResponse.json(await coachOnTrade(ticker, action));
      }

      default:
        return NextResponse.json({ error: "unknown tab" }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
