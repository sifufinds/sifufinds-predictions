// GENERATED from packages/engine/src/ranking.ts by scripts/sync-engine.mjs. Do not edit.
/** Ranks predictions so that value and probability are shown separately and never conflated. */
import { expectedValue } from './odds.ts';

export interface RankablePrediction {
  id: string;
  market: string;
  probability: number;
  odds: number | null;
  dataQuality: number;
  /** 0..1 reliability of the model's calibration in this probability region. */
  calibrationReliability: number;
  pushProbability?: number;
}

export interface RankWeights { probability: number; value: number; dataQuality: number; calibration: number; oddsAvailable: number }
export const DEFAULT_RANK_WEIGHTS: RankWeights = { probability: 0.35, value: 0.3, dataQuality: 0.15, calibration: 0.15, oddsAvailable: 0.05 };

export function evOf(p: RankablePrediction): number | null {
  return p.odds && p.odds > 1 ? expectedValue(p.probability, p.odds, p.pushProbability ?? 0) : null;
}

/** Composite strength score 0..1. EV is clipped to [-0.2, 0.3] and rescaled. */
export function rankScore(p: RankablePrediction, w: RankWeights = DEFAULT_RANK_WEIGHTS): number {
  const ev = evOf(p);
  const valueComponent = ev === null ? 0 : (Math.min(0.3, Math.max(-0.2, ev)) + 0.2) / 0.5;
  return w.probability * p.probability + w.value * valueComponent + w.dataQuality * p.dataQuality
    + w.calibration * p.calibrationReliability + w.oddsAvailable * (ev === null ? 0 : 1);
}

export type BestCategory = 'highest_probability' | 'best_value' | 'low_variance' | 'medium_risk' | 'higher_risk' | 'goals' | 'match_winner' | 'player';

const GOALS = new Set(['OU', 'BTTS', 'TEAM_OU', 'HT_OU', 'TOTAL_POINTS']);
const WINNER = new Set(['1X2', 'MATCH_WINNER', 'DNB', 'DC']);

export function categorise<T extends RankablePrediction>(preds: T[], limit = 20): Record<BestCategory, T[]> {
  const byScore = [...preds].sort((a, b) => rankScore(b) - rankScore(a));
  const withOdds = byScore.filter((p) => p.odds && p.odds > 1);
  return {
    highest_probability: [...preds].sort((a, b) => b.probability - a.probability).slice(0, limit),
    best_value: withOdds.filter((p) => (evOf(p) ?? 0) > 0).sort((a, b) => evOf(b)! - evOf(a)!).slice(0, limit),
    low_variance: withOdds.filter((p) => p.probability >= 0.65 && p.odds! <= 1.6).slice(0, limit),
    medium_risk: withOdds.filter((p) => p.odds! > 1.6 && p.odds! <= 2.5).slice(0, limit),
    higher_risk: withOdds.filter((p) => p.odds! > 2.5).slice(0, limit),
    goals: byScore.filter((p) => GOALS.has(p.market)).slice(0, limit),
    match_winner: byScore.filter((p) => WINNER.has(p.market)).slice(0, limit),
    player: byScore.filter((p) => p.market.startsWith('PLAYER')).slice(0, limit),
  };
}
