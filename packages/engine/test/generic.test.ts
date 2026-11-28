import { describe, it, expect } from 'vitest';
import { analysePointsFixture, analyseEloFixture } from '../src/generic.ts';
import type { H2HResult } from '../src/ratings.ts';

function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296); }

function league(strength: Record<string, number>, rounds = 4): H2HResult[] {
  const r = rng(7), teams = Object.keys(strength), out: H2HResult[] = [];
  let day = Date.parse('2026-01-01');
  for (let k = 0; k < rounds; k++) for (const h of teams) for (const a of teams) if (h !== a) {
    const noise = () => (r() - 0.5) * 20;
    out.push({ home: h, away: a, homeScore: Math.round(100 + strength[h]! - strength[a]! / 2 + 3 + noise()), awayScore: Math.round(100 + strength[a]! - strength[h]! / 2 + noise()), date: (day += 86_400_000) });
  }
  return out;
}

const fixture = (home: string, away: string, kickoff = '2026-03-01T18:00:00Z') => ({ fixtureId: 'f', home, away, kickoff, injuries: null });

describe('points fixture analysis', () => {
  const hist = league({ A: 12, B: 4, C: 0, D: -8 });
  it('favours the stronger side and only prices quoted lines', () => {
    const quotes = [
      { bookmaker: 'x', market: 'SPREAD', pick: 'home', line: -10.5, odds: 1.9, updatedAt: '' },
      { bookmaker: 'x', market: 'TOTAL_POINTS', pick: 'over', line: 200.5, odds: 1.9, updatedAt: '' },
    ];
    const a = analysePointsFixture(fixture('A', 'D'), hist, quotes, { minProbability: 0 });
    expect(a.status).toBe('ok');
    const home = a.predictions.find((p) => p.selection.market === 'MATCH_WINNER' && p.selection.pick === 'home')!;
    expect(home.probability).toBeGreaterThan(0.75);
    expect(a.predictions.filter((p) => p.selection.market === 'SPREAD').every((p) => p.selection.line === -10.5)).toBe(true);
    expect(a.predictions.some((p) => p.selection.market === 'TOTAL_POINTS' && p.bestOdds?.odds === 1.9)).toBe(true);
    const mw = a.predictions.filter((p) => p.selection.market === 'MATCH_WINNER');
    expect(mw.reduce((s, p) => s + p.rawProbability, 0)).toBeCloseTo(1, 6);
  });
  it('refuses to predict with too little history', () => {
    expect(analysePointsFixture(fixture('A', 'D'), hist.slice(0, 6), []).status).toBe('insufficient_data');
  });
  it('null EV without odds', () => {
    const a = analysePointsFixture(fixture('A', 'D'), hist, []);
    expect(a.predictions.every((p) => p.expectedValue === null && p.bestOdds === null)).toBe(true);
  });
});

describe('elo fixture analysis', () => {
  it('rates the dominant competitor higher', () => {
    const hist: H2HResult[] = [];
    let d = Date.parse('2026-01-01');
    for (let i = 0; i < 12; i++) { hist.push({ home: 'X', away: 'Y', homeScore: 1, awayScore: 0, date: (d += 86_400_000) }); hist.push({ home: 'Y', away: 'X', homeScore: 0, awayScore: 1, date: (d += 86_400_000) }); }
    const a = analyseEloFixture(fixture('X', 'Y', '2026-02-01T18:00:00Z'), hist, []);
    expect(a.status).toBe('ok');
    expect(a.predictions.find((p) => p.selection.pick === 'home')!.probability).toBeGreaterThan(0.7);
  });
});
