import { describe, expect, it } from 'vitest';
import { groupSummaries, oddsRange, summarise } from '../src/performance.ts';
import { categorise, rankScore } from '../src/ranking.ts';
import { assessDataQuality } from '../src/dataQuality.ts';

describe('performance', () => {
  it('flat-stake ROI with voids and missing odds', () => {
    const s = summarise([
      { settlement: 'won', oddsAtPublish: 2.0, probability: 0.55 },
      { settlement: 'lost', oddsAtPublish: 1.8, probability: 0.6 },
      { settlement: 'void', oddsAtPublish: 1.9, probability: 0.5 },
      { settlement: 'won', oddsAtPublish: null, probability: 0.7 },
      { settlement: 'unresolved', oddsAtPublish: 2.5, probability: 0.4 },
    ]);
    expect(s).toMatchObject({ total: 5, wins: 2, losses: 1, voids: 1, pending: 1, staked: 3, returned: 3, profit: 0 });
    expect(s.winRate).toBeCloseTo(2 / 3);
    expect(s.roi).toBe(0);
  });
  it('accuracy and profitability differ', () => {
    const highHitLowOdds = summarise(Array.from({ length: 10 }, (_, i) => ({ settlement: i < 8 ? 'won' as const : 'lost' as const, oddsAtPublish: 1.2, probability: 0.8 })));
    expect(highHitLowOdds.winRate).toBe(0.8);
    expect(highHitLowOdds.roi!).toBeLessThan(0);
  });
  it('groups and odds ranges', () => {
    expect(oddsRange(1.45)).toBe('1.01–1.50');
    expect(oddsRange(null)).toBe('No odds');
    const g = groupSummaries([{ settlement: 'won', oddsAtPublish: 2, probability: 0.5, sport: 'football' }, { settlement: 'lost', oddsAtPublish: 2, probability: 0.5, sport: 'tennis' }], (r) => r.sport!);
    expect(Object.keys(g)).toEqual(['football', 'tennis']);
  });
});

describe('ranking', () => {
  it('a high-probability short-priced pick does not automatically outrank a value pick', () => {
    const shortPrice = { id: 's', market: '1X2', probability: 0.85, odds: 1.1, dataQuality: 0.8, calibrationReliability: 0.8 };
    const value = { id: 'v', market: '1X2', probability: 0.55, odds: 2.3, dataQuality: 0.8, calibrationReliability: 0.8 };
    const cats = categorise([shortPrice, value]);
    expect(cats.highest_probability[0]!.id).toBe('s');
    expect(cats.best_value.map((p) => p.id)).toEqual(['v']);
    expect(rankScore(value)).toBeGreaterThan(rankScore(shortPrice));
  });
});

describe('data quality gate', () => {
  it('blocks predictions with too little history', () => {
    const d = assessDataQuality({ homeMatches: 3, awayMatches: 20, hasOdds: true, hasXg: true, hasLineups: true, hasInjuries: true, hasH2H: true, dataAgeDays: 5 });
    expect(d.sufficient).toBe(false);
    const ok = assessDataQuality({ homeMatches: 20, awayMatches: 20, hasOdds: false, hasXg: false, hasLineups: false, hasInjuries: false, hasH2H: false, dataAgeDays: 5 });
    expect(ok.sufficient).toBe(true);
    expect(ok.missing).toContain('bookmaker odds');
  });
});
