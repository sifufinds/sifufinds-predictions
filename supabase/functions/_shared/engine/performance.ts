// GENERATED from packages/engine/src/performance.ts by scripts/sync-engine.mjs. Do not edit.
/** Historical performance with a fixed, stated staking method: 1 unit flat stake at the odds recorded at publication. */
import type { Settlement } from './markets.ts';

export const STAKING_METHOD = 'Flat 1-unit stake per prediction at the best odds recorded when the prediction was published. Voids return the stake. Predictions published without odds count toward accuracy but not ROI.';

export interface SettledPrediction {
  settlement: Settlement;
  oddsAtPublish: number | null;
  probability: number;
  sport?: string; market?: string; confidence?: string; publishedAt?: string;
}

export interface PerformanceSummary {
  total: number; wins: number; losses: number; voids: number; pending: number;
  winRate: number | null;
  staked: number; returned: number; profit: number; roi: number | null;
  brier: number | null;
  averageOdds: number | null;
}

export function summarise(rows: SettledPrediction[]): PerformanceSummary {
  let wins = 0, losses = 0, voids = 0, pending = 0, staked = 0, returned = 0, oddsSum = 0, oddsN = 0, brier = 0, brierN = 0;
  for (const r of rows) {
    if (r.settlement === 'unresolved') { pending++; continue; }
    if (r.settlement === 'won') wins++; else if (r.settlement === 'lost') losses++; else voids++;
    if (r.settlement !== 'void') { brier += (r.probability - (r.settlement === 'won' ? 1 : 0)) ** 2; brierN++; }
    if (r.oddsAtPublish && r.oddsAtPublish > 1) {
      staked += 1; oddsSum += r.oddsAtPublish; oddsN++;
      if (r.settlement === 'won') returned += r.oddsAtPublish; else if (r.settlement === 'void') returned += 1;
    }
  }
  const decided = wins + losses;
  return {
    total: rows.length, wins, losses, voids, pending,
    winRate: decided ? wins / decided : null,
    staked, returned, profit: returned - staked, roi: staked ? (returned - staked) / staked : null,
    brier: brierN ? brier / brierN : null,
    averageOdds: oddsN ? oddsSum / oddsN : null,
  };
}

export const ODDS_RANGES: Array<[string, number, number]> = [
  ['1.01–1.50', 1, 1.5], ['1.51–2.00', 1.5, 2], ['2.01–3.00', 2, 3], ['3.01–5.00', 3, 5], ['5.01+', 5, Infinity],
];

export function oddsRange(odds: number | null): string {
  if (!odds) return 'No odds';
  return ODDS_RANGES.find(([, lo, hi]) => odds > lo && odds <= hi)?.[0] ?? 'No odds';
}

export function groupSummaries(rows: SettledPrediction[], key: (r: SettledPrediction) => string): Record<string, PerformanceSummary> {
  const groups: Record<string, SettledPrediction[]> = {};
  for (const r of rows) (groups[key(r)] ??= []).push(r);
  return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, summarise(v)]));
}
