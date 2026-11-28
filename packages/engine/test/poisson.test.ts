import { describe, expect, it } from 'vitest';
import { expectedGoals, fitGoalModel, poissonPmf, scoreMatrix } from '../src/poisson.ts';
import { syntheticLeague } from './helpers.ts';

describe('goal model', () => {
  it('poisson pmf sums to 1', () => {
    let s = 0; for (let k = 0; k < 30; k++) s += poissonPmf(k, 2.7);
    expect(s).toBeCloseTo(1, 10);
  });
  it('score matrix is a probability distribution', () => {
    const m = scoreMatrix(1.6, 1.1, -0.1);
    expect(m.flat().reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(m.flat().every((p) => p >= 0)).toBe(true);
  });
  it('negative rho inflates draws at 0-0/1-1', () => {
    const indep = scoreMatrix(1.3, 1.1, 0), dc = scoreMatrix(1.3, 1.1, -0.1);
    expect(dc[1]![1]!).toBeGreaterThan(indep[1]![1]!);
    expect(dc[0]![0]!).toBeGreaterThan(indep[0]![0]!);
  });
  it('recovers known team strengths from synthetic data', () => {
    const { teams, matches, H } = syntheticLeague(4);
    const model = fitGoalModel(matches, { halfLifeDays: 10_000, priorWeight: 0.5 });
    expect(model.homeAdvantage).toBeGreaterThan(H - 0.15);
    expect(model.homeAdvantage).toBeLessThan(H + 0.15);
    const attackOrder = teams.map((t) => model.teams[t.name]!.attack);
    expect(attackOrder[11]!).toBeGreaterThan(attackOrder[0]! * 1.4);
    const xg = expectedGoals(model, 'T11', 'T0');
    expect(xg.home).toBeGreaterThan(xg.away);
  });
  it('throws for unrated teams instead of guessing', () => {
    const { matches } = syntheticLeague(1);
    const model = fitGoalModel(matches);
    expect(() => expectedGoals(model, 'T1', 'Nobody FC')).toThrow(/unrated/);
  });
});
