import { describe, expect, it } from 'vitest';
import { eloExpected, fitElo, fitPointsModel, matchFromSet, normalCdf, pointsProbabilities, predictPoints, setFromMatch, setScoreDistribution } from '../src/ratings.ts';
import { rng } from './helpers.ts';

describe('elo', () => {
  it('expected score is symmetric', () => {
    expect(eloExpected(1600, 1600)).toBeCloseTo(0.5);
    expect(eloExpected(1700, 1500) + eloExpected(1500, 1700)).toBeCloseTo(1);
  });
  it('the stronger team ends with the higher rating', () => {
    const res = Array.from({ length: 40 }, (_, i) => ({ home: i % 2 ? 'A' : 'B', away: i % 2 ? 'B' : 'A', homeScore: i % 2 ? 3 : 1, awayScore: i % 2 ? 1 : 2, date: 1_700_000_000_000 + i * 86_400_000 }));
    const { ratings } = fitElo(res, { marginOfVictory: true });
    expect(ratings.A!).toBeGreaterThan(ratings.B!);
  });
});

describe('points model', () => {
  it('learns offence differences and margins', () => {
    const r = rng(3);
    const strength: Record<string, number> = { A: 8, B: 0, C: -8, D: 2 };
    const games = [];
    for (let i = 0; i < 400; i++) {
      const names = Object.keys(strength); const h = names[i % 4]!, a = names[(i + 1 + (i % 3)) % 4]!;
      if (h === a) continue;
      const noise = () => (r() - 0.5) * 20;
      games.push({ home: h, away: a, homeScore: Math.round(100 + 2 + strength[h]! + noise()), awayScore: Math.round(100 - 2 + strength[a]! + noise()), date: i });
    }
    const m = fitPointsModel(games);
    const pr = predictPoints(m, 'A', 'C');
    expect(pr.margin).toBeGreaterThan(10);
    const probs = pointsProbabilities(pr.margin, m.marginSd, pr.total, m.totalSd);
    expect(probs.homeWin).toBeGreaterThan(0.8);
    expect(probs.homeWin + probs.awayWin + probs.draw).toBeCloseTo(1, 9);
  });
  it('normalCdf sanity', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
  });
});

describe('set sports', () => {
  it('setFromMatch inverts matchFromSet', () => {
    for (const bo of [3, 5] as const) expect(matchFromSet(setFromMatch(0.72, bo), bo)).toBeCloseTo(0.72, 6);
  });
  it('set score distribution sums to 1', () => {
    const d = setScoreDistribution(0.6, 5);
    expect(Object.values(d).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(Object.keys(d)).toContain('3-2');
  });
});
