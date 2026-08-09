import { generateResponse, type LLMMessage } from "../chatbot/llm";
import { fetchIPODetail } from "./scraper";
import type { IPOEntry, IPODetailData, IPOAIAnalysis } from "./types";
import { cached } from "../cache";

const AI_CACHE_TTL = 30 * 60 * 1000; // 30 min

function buildDataSummary(entry: IPOEntry, detail: IPODetailData | null): string {
  const lines: string[] = [];

  lines.push(`Company: ${entry.company_name}`);
  lines.push(`Status: ${entry.status}`);
  if (entry.price_band_low && entry.price_band_high) {
    lines.push(`Price Band: ₹${entry.price_band_low} – ₹${entry.price_band_high}`);
  }
  if (entry.issue_size) lines.push(`Issue Size: ₹${entry.issue_size} Cr`);
  if (entry.gmp !== null) {
    const gmpPct = entry.price_band_high ? ((entry.gmp / entry.price_band_high) * 100).toFixed(1) : "?";
    lines.push(`GMP (Grey Market Premium): ₹${entry.gmp} (${gmpPct}%)`);
  }
  if (entry.open_date) lines.push(`Open Date: ${entry.open_date}`);
  if (entry.close_date) lines.push(`Close Date: ${entry.close_date}`);
  if (entry.subscription_retail) lines.push(`Retail Subscription: ${entry.subscription_retail}x`);
  if (entry.subscription_hni) lines.push(`HNI Subscription: ${entry.subscription_hni}x`);
  if (entry.subscription_qib) lines.push(`QIB Subscription: ${entry.subscription_qib}x`);
  if (entry.listing_price) lines.push(`Listing Price: ₹${entry.listing_price}`);

  if (detail) {
    if (detail.lot_size) lines.push(`Lot Size: ${detail.lot_size} shares`);
    if (detail.min_amount) lines.push(`Min Investment: ₹${detail.min_amount}`);
    if (detail.fresh_issue) lines.push(`Fresh Issue: ${detail.fresh_issue}`);
    if (detail.offer_for_sale) lines.push(`Offer for Sale: ${detail.offer_for_sale}`);
    if (detail.listing_at) lines.push(`Listing At: ${detail.listing_at}`);
    if (detail.registrar) lines.push(`Registrar: ${detail.registrar}`);
    if (detail.lead_managers) lines.push(`Lead Managers: ${detail.lead_managers}`);
    if (detail.promoter_holding_pre !== null) lines.push(`Promoter Holding Pre-IPO: ${detail.promoter_holding_pre}%`);
    if (detail.promoter_holding_post !== null) lines.push(`Promoter Holding Post-IPO: ${detail.promoter_holding_post}%`);
    if (detail.qib_allocation) lines.push(`QIB Allocation: ${detail.qib_allocation}%`);
    if (detail.nii_allocation) lines.push(`NII/HNI Allocation: ${detail.nii_allocation}%`);
    if (detail.retail_allocation) lines.push(`Retail Allocation: ${detail.retail_allocation}%`);
    if (detail.company_description) lines.push(`About: ${detail.company_description}`);

    if (detail.financials) {
      const f = detail.financials;
      if (f.revenue.length > 0) {
        lines.push(`Revenue (by FY): ${f.revenue.map(r => `${r.period}: ₹${r.value} Cr`).join(", ")}`);
      }
      if (f.profit.length > 0) {
        lines.push(`PAT (by FY): ${f.profit.map(r => `${r.period}: ₹${r.value} Cr`).join(", ")}`);
      }
      if (f.assets.length > 0) {
        lines.push(`Total Assets (by FY): ${f.assets.map(r => `${r.period}: ₹${r.value} Cr`).join(", ")}`);
      }
      if (f.eps !== null) lines.push(`EPS: ₹${f.eps}`);
      if (f.nav !== null) lines.push(`NAV (Book Value): ₹${f.nav}`);
      if (f.roe !== null) lines.push(`ROE: ${f.roe}%`);
      if (f.roce !== null) lines.push(`ROCE: ${f.roce}%`);
      if (f.pat_margin !== null) lines.push(`PAT Margin: ${f.pat_margin}%`);
      if (f.ebitda_margin !== null) lines.push(`EBITDA Margin: ${f.ebitda_margin}%`);
      if (f.debt_to_equity !== null) lines.push(`Debt/Equity: ${f.debt_to_equity}`);

      if (f.eps && entry.price_band_high) {
        const pe = (entry.price_band_high / f.eps).toFixed(1);
        lines.push(`P/E at upper band: ${pe}x`);
      }
      if (f.nav && entry.price_band_high) {
        const pb = (entry.price_band_high / f.nav).toFixed(1);
        lines.push(`P/B at upper band: ${pb}x`);
      }
    }

    if (detail.peers.length > 0) {
      lines.push(`\nPeer Comparison:`);
      for (const p of detail.peers) {
        const parts = [p.name];
        if (p.eps !== null) parts.push(`EPS: ₹${p.eps}`);
        if (p.pe !== null) parts.push(`P/E: ${p.pe}`);
        if (p.ronw !== null) parts.push(`RoNW: ${p.ronw}%`);
        if (p.nav !== null) parts.push(`NAV: ₹${p.nav}`);
        lines.push(`  - ${parts.join(", ")}`);
      }
    }
  }

  return lines.join("\n");
}

const SYSTEM_PROMPT = `You are an expert Indian IPO analyst. Analyze the given IPO data and provide a thorough investment recommendation.

You MUST respond in valid JSON with this exact structure (no markdown, no code fences):
{
  "verdict": "strong_subscribe" | "subscribe" | "neutral" | "avoid" | "strong_avoid",
  "confidence": <0-100>,
  "score": <0-100 overall attractiveness>,
  "listing_gain_estimate": {"low": <number>, "mid": <number>, "high": <number>} or null,
  "scores": {
    "financials": <0-100>,
    "valuation": <0-100>,
    "gmp_sentiment": <0-100>,
    "promoter_quality": <0-100>,
    "business_quality": <0-100>,
    "risk": <0-100, higher=safer>
  },
  "strengths": ["strength1", "strength2", ...],
  "risks": ["risk1", "risk2", ...],
  "detailed_reasoning": "<2-4 paragraph analysis covering financials, valuation vs peers, GMP sentiment, promoter quality, and overall recommendation>",
  "should_apply": true/false,
  "category_size": "retail" | "hni" | "both" | "avoid",
  "allotment_probability_estimate": "<low/medium/high with explanation>"
}

Analysis factors to consider:
1. FINANCIALS: Revenue growth trend, profit consistency, margins, ROE/ROCE, debt levels
2. VALUATION: P/E vs peers, P/B vs NAV, is the IPO priced at premium/discount to peers?
3. GMP & SENTIMENT: GMP as % of issue price, market sentiment indicator (GMP > 50% of price = very bullish, negative GMP = bearish)
4. PROMOTER QUALITY: Holding %, dilution extent, reputed lead managers/registrar
5. BUSINESS QUALITY: Industry, moat, company description, use of fresh issue vs OFS
6. RISK: Issue size vs demand, oversubscription, high OFS = promoter exit risk, SME vs Mainboard, debt/equity

For listing gain estimates: use GMP as a baseline, adjust based on historical patterns (GMP can overshoot/undershoot by 30-50% either way).

Be honest and direct. If data is insufficient, say so. Indian retail investors want to know: "Should I apply or not?" — answer clearly.`;

export async function analyzeIPOWithAI(
  entry: IPOEntry & { detail_url?: string | null; ipo_type?: string | null },
): Promise<IPOAIAnalysis> {
  const cacheKey = `ipo_ai_analysis:${entry.company_name}`;

  return cached<IPOAIAnalysis>(cacheKey, AI_CACHE_TTL, async () => {
    let detail: IPODetailData | null = null;
    const detailUrl = (entry as any).detail_url;
    if (detailUrl) {
      detail = await fetchIPODetail(detailUrl);
    }

    const dataSummary = buildDataSummary(entry, detail);
    const ipoType = (entry as any).ipo_type || (entry.notes?.includes("SME") ? "SME" : "Mainboard");

    const messages: LLMMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Analyze this ${ipoType} IPO and tell me whether I should apply:\n\n${dataSummary}`,
      },
    ];

    const response = await generateResponse(messages, { temperature: 0.2, max_tokens: 2048 });

    try {
      const cleaned = response.content
        .replace(/```json\s*/gi, "")
        .replace(/```\s*/g, "")
        .trim();
      const parsed = JSON.parse(cleaned);

      return {
        company_name: entry.company_name,
        verdict: parsed.verdict || "neutral",
        confidence: Math.min(100, Math.max(0, parsed.confidence || 50)),
        score: Math.min(100, Math.max(0, parsed.score || 50)),
        listing_gain_estimate: parsed.listing_gain_estimate || null,
        scores: {
          financials: parsed.scores?.financials ?? 50,
          valuation: parsed.scores?.valuation ?? 50,
          gmp_sentiment: parsed.scores?.gmp_sentiment ?? 50,
          promoter_quality: parsed.scores?.promoter_quality ?? 50,
          business_quality: parsed.scores?.business_quality ?? 50,
          risk: parsed.scores?.risk ?? 50,
        },
        strengths: parsed.strengths || [],
        risks: parsed.risks || [],
        detailed_reasoning: parsed.detailed_reasoning || "Analysis not available.",
        should_apply: parsed.should_apply ?? false,
        category_size: parsed.category_size || "avoid",
        allotment_probability_estimate: parsed.allotment_probability_estimate || "Unknown",
      };
    } catch {
      // Fallback if JSON parsing fails
      return buildFallbackAnalysis(entry, detail);
    }
  });
}

function buildFallbackAnalysis(entry: IPOEntry, detail: IPODetailData | null): IPOAIAnalysis {
  const strengths: string[] = [];
  const risks: string[] = [];
  let score = 50;

  if (entry.gmp !== null && entry.gmp > 0) {
    strengths.push(`Positive GMP: ₹${entry.gmp}`);
    score += Math.min(20, entry.gmp);
  }
  if (entry.gmp !== null && entry.gmp < 0) {
    risks.push(`Negative GMP: ₹${entry.gmp}`);
    score -= 15;
  }

  if (detail?.financials) {
    const f = detail.financials;
    if (f.roe && f.roe > 15) { strengths.push(`Strong ROE: ${f.roe}%`); score += 8; }
    if (f.roe && f.roe < 8) { risks.push(`Low ROE: ${f.roe}%`); score -= 8; }
    if (f.debt_to_equity !== null && f.debt_to_equity < 0.5) { strengths.push("Low debt"); score += 5; }
    if (f.debt_to_equity !== null && f.debt_to_equity > 1) { risks.push(`High debt/equity: ${f.debt_to_equity}`); score -= 8; }
    if (f.profit.length >= 2) {
      const latest = f.profit[f.profit.length - 1].value;
      const prev = f.profit[f.profit.length - 2].value;
      if (latest > prev) { strengths.push("Profit growth trend"); score += 5; }
      else { risks.push("Declining profits"); score -= 10; }
    }
    if (f.pat_margin && f.pat_margin > 10) { strengths.push(`Healthy PAT margin: ${f.pat_margin}%`); score += 5; }
  }

  if (detail?.promoter_holding_post && detail.promoter_holding_post > 60) {
    strengths.push(`High promoter holding post-IPO: ${detail.promoter_holding_post}%`);
    score += 5;
  }

  if (entry.issue_size && entry.issue_size < 500) {
    strengths.push("Small issue — high demand potential");
    score += 3;
  }

  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 75 ? "strong_subscribe" : score >= 60 ? "subscribe" : score >= 40 ? "neutral" : score >= 25 ? "avoid" : "strong_avoid";

  return {
    company_name: entry.company_name,
    verdict,
    confidence: 40,
    score,
    listing_gain_estimate: entry.gmp && entry.price_band_high ? {
      low: Math.round(entry.gmp * 0.5),
      mid: entry.gmp,
      high: Math.round(entry.gmp * 1.5),
    } : null,
    scores: { financials: 50, valuation: 50, gmp_sentiment: entry.gmp && entry.gmp > 0 ? 70 : 30, promoter_quality: 50, business_quality: 50, risk: 50 },
    strengths,
    risks,
    detailed_reasoning: `Fallback analysis (AI unavailable). ${strengths.length} positive factors, ${risks.length} risk factors identified. ${strengths[0] || ""} ${risks[0] || ""}`,
    should_apply: score >= 55,
    category_size: score >= 55 ? "retail" : "avoid",
    allotment_probability_estimate: "Unknown — insufficient data for estimate",
  };
}
