// Research Workspace — peer comparison. Compares the target stock against
// sector peers using existing scoring engines.

import { computeScoring, type ScoringResult } from "../scoring";
import { assessOpportunity } from "../opportunities";
import { getProvider } from "../data-providers";
import type { PeerComparison, PeerEntry } from "./types";

const SECTOR_PEERS: Record<string, string[]> = {
  "Technology": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTI", "MPHASIS", "COFORGE"],
  "Financial Services": ["HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "INDUSINDBK", "BAJFINANCE"],
  "Oil & Gas": ["RELIANCE", "ONGC", "IOC", "BPCL", "GAIL", "HINDPETRO"],
  "Automobile": ["TATAMOTORS", "M&M", "MARUTI", "BAJAJ-AUTO", "HEROMOTOCO", "EICHERMOT"],
  "Pharmaceuticals": ["SUNPHARMA", "DRREDDY", "CIPLA", "DIVISLAB", "LUPIN", "AUROPHARMA"],
  "Consumer Goods": ["HINDUNILVR", "ITC", "NESTLEIND", "BRITANNIA", "DABUR", "MARICO", "GODREJCP"],
  "Metals & Mining": ["TATASTEEL", "HINDALCO", "JSWSTEEL", "VEDL", "COALINDIA", "NMDC"],
  "Power": ["NTPC", "POWERGRID", "TATAPOWER", "ADANIGREEN", "NHPC", "SJVN"],
  "Infrastructure": ["LARSEN", "ADANIENT", "ADANIPORTS", "SIEMENS", "ABB", "BEL"],
  "Cement": ["ULTRACEMCO", "SHREECEM", "AMBUJACEM", "ACC", "DALMIACEM", "RAMCOCEM"],
  "Telecom": ["BHARTIARTL", "IDEA", "TATACOMM"],
  "Real Estate": ["DLF", "GODREJPROP", "OBEROIRLTY", "PRESTIGE", "BRIGADE"],
};

export async function buildPeerComparison(
  ticker: string,
  scoring: ScoringResult
): Promise<PeerComparison> {
  const provider = getProvider();

  let sector: string | null = null;
  try {
    const fund = await provider.getFundamentals(ticker);
    sector = fund.sector;
  } catch {}

  const peers = findPeers(ticker, sector);

  if (peers.length === 0) {
    return {
      peers: [{
        ticker,
        recommendation: scoring.horizons.medium.call,
        score: scoring.horizons.medium.combined_score,
        rs_score: scoring.relative_strength.score,
        rs_classification: scoring.relative_strength.classification,
        opportunity_score: assessOpportunity(scoring).opportunity_score,
      }],
      summary: "No sector peers available for comparison.",
    };
  }

  const entries: PeerEntry[] = [{
    ticker,
    recommendation: scoring.horizons.medium.call,
    score: scoring.horizons.medium.combined_score,
    rs_score: scoring.relative_strength.score,
    rs_classification: scoring.relative_strength.classification,
    opportunity_score: assessOpportunity(scoring).opportunity_score,
  }];

  // Score up to 4 peers
  const peerSlice = peers.slice(0, 4);
  for (const peer of peerSlice) {
    try {
      const peerScoring = await computeScoring(peer);
      const opp = assessOpportunity(peerScoring);
      entries.push({
        ticker: peer,
        recommendation: peerScoring.horizons.medium.call,
        score: peerScoring.horizons.medium.combined_score,
        rs_score: peerScoring.relative_strength.score,
        rs_classification: peerScoring.relative_strength.classification,
        opportunity_score: opp.opportunity_score,
      });
    } catch {
      // Skip peers that fail scoring
    }
  }

  entries.sort((a, b) => b.score - a.score);

  const best = entries[0]!;
  const targetEntry = entries.find(e => e.ticker === ticker);
  const rank = entries.findIndex(e => e.ticker === ticker) + 1;

  const summary = entries.length <= 1
    ? `${ticker} analyzed standalone — peer scoring unavailable.`
    : `${ticker} ranks #${rank} of ${entries.length} peers. ${best.ticker} leads with score ${best.score} (${best.recommendation}).`;

  return { peers: entries, summary };
}

function findPeers(ticker: string, sector: string | null): string[] {
  const upper = ticker.toUpperCase();

  // Try sector-based peers first
  if (sector) {
    for (const [, members] of Object.entries(SECTOR_PEERS)) {
      if (members.includes(upper)) {
        return members.filter(m => m !== upper);
      }
    }
    // Try matching sector name
    const sectorPeers = SECTOR_PEERS[sector];
    if (sectorPeers) {
      return sectorPeers.filter(m => m !== upper);
    }
  }

  // Fallback: search all peer lists
  for (const [, members] of Object.entries(SECTOR_PEERS)) {
    if (members.includes(upper)) {
      return members.filter(m => m !== upper);
    }
  }

  return [];
}
