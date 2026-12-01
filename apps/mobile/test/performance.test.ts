import { describe, expect, it } from 'vitest';
import { calibration, groupBy, summarise, type PerfRow } from '../src/lib/performance';

const row = (settlement: string, probability: number, odds: number | null, market = 'h2h'): PerfRow =>
  ({ id: Math.random().toString(), published_at: '', market, confidence: 'high', probability, odds_at_publish: odds, sport: 'football', settlement, kickoff_at: '' });

describe('summarise', () => {
  it('computes level-stake profit, ROI, hit rate and Brier score', () => {
    const s = summarise([row('won', 0.6, 2), row('lost', 0.6, 2), row('void', 0.5, 2), row('unresolved', 0.5, 2)]);
    expect(s).toMatchObject({ settled: 3, won: 1, lost: 1, void: 1, staked: 2, profit: 0, roi: 0, hitRate: 0.5 });
    expect(s.brier).toBeCloseTo((0.16 + 0.36) / 2);
  });
  it('handles half results and missing odds', () => {
    const s = summarise([row('half_won', 0.5, 3), row('half_lost', 0.5, 2), row('won', 0.5, null)]);
    expect(s.staked).toBe(2);
    expect(s.profit).toBeCloseTo(0.5);
    expect(s.hitRate).toBeCloseTo(2 / 3);
  });
  it('returns nulls with nothing settled', () => {
    expect(summarise([])).toMatchObject({ hitRate: null, roi: null, brier: null });
  });
});

describe('calibration and grouping', () => {
  it('buckets by predicted probability', () => {
    const c = calibration([row('won', 0.72, 1.5), row('lost', 0.75, 1.5), row('void', 0.7, 1.5)]);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ n: 2, wins: 1, observed: 0.5 });
  });
  it('groups by market', () => {
    const g = groupBy([row('won', 0.5, 2, 'totals'), row('lost', 0.5, 2, 'h2h'), row('won', 0.5, 2, 'h2h')], 'market');
    expect(g[0]).toMatchObject({ key: 'h2h', settled: 2 });
  });
});
