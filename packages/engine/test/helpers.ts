import type { MatchRecord } from '../src/poisson.ts';

/** Deterministic PRNG so tests are reproducible. */
export function rng(seed = 42) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function poissonSample(lambda: number, r: () => number): number {
  const L = Math.exp(-lambda); let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}

/** Synthetic test league with known true strengths (test-only data). */
export function syntheticLeague(seasons = 2, seed = 7) {
  const r = rng(seed);
  const teams = Array.from({ length: 12 }, (_, i) => ({ name: `T${i}`, attack: 0.7 + (i / 11) * 0.7, defence: 1.3 - (i / 11) * 0.6 }));
  const mu = 1.35, H = 1.25;
  const matches: MatchRecord[] = [];
  let day = Date.parse('2024-08-01');
  for (let s = 0; s < seasons; s++) for (let round = 0; round < 2; round++) for (const h of teams) for (const a of teams) {
    if (h === a) continue;
    day += 86_400_000 / 3;
    matches.push({ home: h.name, away: a.name, homeGoals: poissonSample(mu * H * h.attack * a.defence, r), awayGoals: poissonSample(mu * a.attack * h.defence, r), date: day });
  }
  return { teams, mu, H, matches };
}
