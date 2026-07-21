// Trade Plan — type definitions.

export type HoldingHorizon = "INTRADAY" | "SWING" | "POSITIONAL" | "LONG_TERM";

export interface EntryZone {
  low: number;
  high: number;
  reason: string;
}

export interface StopLoss {
  price: number;
  reason: string;
  distance_pct: number;
}

export interface Target {
  price: number;
  label: string;
  reward_pct: number;
}

export interface TradePlan {
  entry_zone: EntryZone;
  stop_loss: StopLoss;
  targets: Target[];

  risk_per_share: number;
  reward_per_share: number;
  risk_reward_ratio: number;

  holding_horizon: HoldingHorizon;
  confidence: number; // 0–100

  strengths: string[];
  concerns: string[];
  explanation: string;
}
