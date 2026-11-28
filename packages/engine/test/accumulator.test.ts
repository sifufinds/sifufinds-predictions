import { describe, expect, it } from 'vitest';
import { buildTargetAccumulators, CorrelatedSelectionError, dailyAccumulators, evaluateAccumulator, type AccaLeg } from '../src/accumulator.ts';

const leg = (id: string, p: number, odds: number | null, extra: Partial<AccaLeg> = {}): AccaLeg => ({
  id, fixtureId: `f${id}`, competitionId: `c${id}`, sport: 'football', market: '1X2', label: id, probability: p, odds, dataQuality: 0.8, kickoff: '2026-12-01T15:00:00Z', ...extra,
});

describe('accumulator evaluation', () => {
  it('multiplies odds and probabilities for independent legs', () => {
    const e = evaluateAccumulator([leg('a', 0.6, 1.8), leg('b', 0.5, 2.1)]);
    expect(e.combinedOdds).toBeCloseTo(3.78, 10);
    expect(e.probability).toBeCloseTo(0.3, 10);
    expect(e.expectedValue).toBeCloseTo(0.3 * 3.78 - 1, 10);
  });
  it('never invents odds: missing odds -> combinedOdds null', () => {
    const e = evaluateAccumulator([leg('a', 0.6, 1.8), leg('b', 0.5, null)]);
    expect(e.combinedOdds).toBeNull();
    expect(e.expectedValue).toBeNull();
    expect(e.missingOdds).toEqual(['b']);
  });
  it('rejects same-event legs unless a joint probability is supplied', () => {
    const legs = [leg('a', 0.6, 1.8), leg('b', 0.5, 2, { fixtureId: 'fa' })];
    expect(() => evaluateAccumulator(legs)).toThrow(CorrelatedSelectionError);
    const e = evaluateAccumulator(legs, { sameFixture: 'joint', sameCompetitionDayFactor: 1 }, () => 0.42);
    expect(e.probability).toBeCloseTo(0.42, 10);
    expect(e.independentProbability).toBeCloseTo(0.3, 10);
  });
  it('penalises same competition/day pairs', () => {
    const e = evaluateAccumulator([leg('a', 0.6, 1.8, { competitionId: 'x' }), leg('b', 0.5, 2.1, { competitionId: 'x' })]);
    expect(e.probability).toBeLessThan(e.independentProbability);
    expect(e.correlations).toHaveLength(1);
  });
});

describe('target odds generator', () => {
  const pool = [
    leg('1', 0.8, 1.25), leg('2', 0.75, 1.35), leg('3', 0.7, 1.45), leg('4', 0.65, 1.6), leg('5', 0.55, 1.9),
    leg('6', 0.5, 2.1), leg('7', 0.45, 2.4), leg('8', 0.35, 3.2), leg('9', 0.6, null), leg('10', 0.62, 1.7, { market: 'OU' }),
  ];
  it('lands within the band around the target and ranks by probability', () => {
    const res = buildTargetAccumulators(pool, { target: 5, tolerance: 0.1 });
    expect(res.length).toBeGreaterThan(0);
    for (const r of res) { expect(r.combinedOdds!).toBeGreaterThanOrEqual(4.5); expect(r.combinedOdds!).toBeLessThanOrEqual(5.5); }
    for (let i = 1; i < res.length; i++) expect(res[i - 1]!.probability).toBeGreaterThanOrEqual(res[i]!.probability);
  });
  it('excludes legs without odds and respects market filters', () => {
    const res = buildTargetAccumulators(pool, { target: 2, tolerance: 0.2, markets: ['OU', '1X2'] });
    expect(res.every((r) => r.legs.every((l) => l.id !== '9'))).toBe(true);
  });
  it('supports custom targets like 2.00 and 10.00', () => {
    expect(buildTargetAccumulators(pool, { target: 2, tolerance: 0.1 })[0]!.combinedOdds!).toBeCloseTo(2, 0);
    expect(buildTargetAccumulators(pool, { target: 10, tolerance: 0.15 }).length).toBeGreaterThan(0);
  });
  it('daily accumulators omit profiles that cannot be satisfied rather than padding', () => {
    const daily = dailyAccumulators(pool);
    expect(daily.mixed_sports).toBeUndefined();
    expect(daily.balanced).toBeDefined();
  });
});
