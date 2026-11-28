import { describe, expect, it } from 'vitest';
import { bestOdds, edge, expectedValue, fairOdds, impliedProbability, kellyStake, overround, removeMargin } from '../src/odds.ts';

describe('odds maths', () => {
  it('implied probability and fair odds are inverses', () => {
    expect(impliedProbability(2)).toBe(0.5);
    expect(fairOdds(0.25)).toBe(4);
    expect(() => impliedProbability(1)).toThrow();
    expect(() => fairOdds(0)).toThrow();
  });
  it('overround of a 1X2 market', () => {
    expect(overround([2.1, 3.4, 3.6])).toBeCloseTo(1 / 2.1 + 1 / 3.4 + 1 / 3.6 - 1, 10);
  });
  it('removes margin so probabilities sum to 1', () => {
    for (const method of ['proportional', 'power'] as const) {
      const p = removeMargin([1.5, 4.2, 6.5], method);
      expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(p[0]!).toBeGreaterThan(p[1]!);
    }
  });
  it('power method shifts more margin onto longshots than proportional', () => {
    const prop = removeMargin([1.3, 4.5, 10], 'proportional');
    const pow = removeMargin([1.3, 4.5, 10], 'power');
    expect(pow[2]!).toBeLessThan(prop[2]!);
    expect(pow[0]!).toBeGreaterThan(prop[0]!);
  });
  it('expected value, including pushes', () => {
    expect(expectedValue(0.5, 2.2)).toBeCloseTo(0.1, 10);
    expect(expectedValue(0.5, 1.8)).toBeCloseTo(-0.1, 10);
    expect(expectedValue(0.4, 2.5, 0.2)).toBeCloseTo(0.4 * 1.5 - 0.4, 10);
  });
  it('edge and kelly', () => {
    expect(edge(0.55, 2)).toBeCloseTo(0.05, 10);
    expect(kellyStake(0.55, 2, 1)).toBeCloseTo(0.1, 10);
    expect(kellyStake(0.4, 2)).toBe(0);
  });
  it('bestOdds ignores invalid quotes', () => {
    expect(bestOdds([{ odds: 1.9 }, { odds: NaN }, { odds: 2.05 }, { odds: 0 }])?.odds).toBe(2.05);
    expect(bestOdds([])).toBeNull();
  });
});
