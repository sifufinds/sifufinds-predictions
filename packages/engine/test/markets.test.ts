import { describe, expect, it } from 'vitest';
import { anytimeScorerProbability, countTotalProbability, footballMarkets, gradeScore, probabilityFromMatrix, sameGameJointProbability, settleSelection } from '../src/markets.ts';
import { scoreMatrix } from '../src/poisson.ts';

const m = scoreMatrix(1.5, 1.0, -0.05);
const p = (s: Parameters<typeof probabilityFromMatrix>[1]) => probabilityFromMatrix(m, s);

describe('markets from score matrix', () => {
  it('1X2 sums to one; DC equals sums of 1X2', () => {
    const h = p({ market: '1X2', pick: 'home' }).win, d = p({ market: '1X2', pick: 'draw' }).win, a = p({ market: '1X2', pick: 'away' }).win;
    expect(h + d + a).toBeCloseTo(1, 10);
    expect(p({ market: 'DC', pick: '1X' }).win).toBeCloseTo(h + d, 10);
    expect(p({ market: 'DC', pick: 'X2' }).win).toBeCloseTo(a + d, 10);
  });
  it('over/under complement at half lines; push at whole lines', () => {
    expect(p({ market: 'OU', pick: 'over', line: 2.5 }).win + p({ market: 'OU', pick: 'under', line: 2.5 }).win).toBeCloseTo(1, 10);
    const ah0 = p({ market: 'AH', pick: 'home', line: 0 });
    expect(ah0.push).toBeCloseTo(p({ market: '1X2', pick: 'draw' }).win, 10);
  });
  it('DNB win equals home win and push equals draw', () => {
    const dnb = p({ market: 'DNB', pick: 'home' });
    expect(dnb.win).toBeCloseTo(p({ market: '1X2', pick: 'home' }).win, 10);
    expect(dnb.push).toBeCloseTo(p({ market: '1X2', pick: 'draw' }).win, 10);
  });
  it('produces a full market set', () => {
    const all = footballMarkets(1.5, 1.0, -0.05);
    expect(all.some((x) => x.selection.market === 'HT_1X2')).toBe(true);
    expect(all.some((x) => x.selection.market === 'CS')).toBe(true);
    expect(all.every((x) => x.probability.win >= 0 && x.probability.win <= 1)).toBe(true);
  });
  it('same-game joint probability is not the product of marginals', () => {
    const home = { market: '1X2' as const, pick: 'home' }, over = { market: 'OU' as const, pick: 'over', line: 2.5 };
    const joint = sameGameJointProbability(m, [home, over]);
    expect(joint).not.toBeCloseTo(p(home).win * p(over).win, 3);
    expect(joint).toBeLessThan(Math.min(p(home).win, p(over).win));
  });
});

describe('settlement', () => {
  const r = { status: 'finished' as const, homeScore: 2, awayScore: 1, htHome: 0, htAway: 1, corners: 10, cards: 4, scorers: ['p9'] };
  it('grades core markets', () => {
    expect(settleSelection({ market: '1X2', pick: 'home' }, r)).toBe('won');
    expect(settleSelection({ market: 'BTTS', pick: 'yes' }, r)).toBe('won');
    expect(settleSelection({ market: 'OU', pick: 'over', line: 3 }, r)).toBe('void');
    expect(settleSelection({ market: 'AH', pick: 'away', line: -1.5 }, r)).toBe('won');
    expect(settleSelection({ market: 'HT_1X2', pick: 'away' }, r)).toBe('won');
    expect(settleSelection({ market: 'CORNERS_OU', pick: 'over', line: 9.5 }, r)).toBe('won');
    expect(settleSelection({ market: 'PLAYER_ANYTIME', pick: 'Striker', playerId: 'p9' }, r)).toBe('won');
    expect(settleSelection({ market: 'CS', pick: '2-1' }, r)).toBe('won');
  });
  it('voids non-finished events and leaves missing stats unresolved', () => {
    expect(settleSelection({ market: '1X2', pick: 'home' }, { ...r, status: 'postponed' })).toBe('void');
    expect(settleSelection({ market: 'CORNERS_OU', pick: 'over', line: 9.5 }, { ...r, corners: null })).toBe('unresolved');
  });
  it('gradeScore returns null for non-score markets', () => {
    expect(gradeScore({ market: 'CORNERS_OU', pick: 'over', line: 9.5 }, 1, 1)).toBeNull();
  });
});

describe('count and player markets', () => {
  it('poisson totals sum to 1 including pushes', () => {
    const o = countTotalProbability(10.2, 10, 'over');
    expect(o.win + o.push + o.lose).toBeCloseTo(1, 9);
    expect(countTotalProbability(10.2, 9.5, 'over').push).toBe(0);
  });
  it('anytime scorer increases with share and minutes', () => {
    expect(anytimeScorerProbability(1.8, 0.3, 1)).toBeGreaterThan(anytimeScorerProbability(1.8, 0.3, 0.5));
    expect(anytimeScorerProbability(1.8, 0, 1)).toBe(0);
  });
});
