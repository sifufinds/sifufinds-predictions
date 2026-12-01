// GENERATED from packages/engine/src/odds.ts by scripts/sync-engine.mjs. Do not edit.
/** Decimal-odds maths. All odds are decimal (European) format. */

export function impliedProbability(odds: number): number {
  assertOdds(odds);
  return 1 / odds;
}

export function fairOdds(probability: number): number {
  if (!(probability > 0 && probability <= 1)) throw new RangeError(`probability must be in (0,1], got ${probability}`);
  return 1 / probability;
}

/** Bookmaker margin: sum of implied probabilities minus 1 (e.g. 0.05 = 5%). */
export function overround(oddsSet: number[]): number {
  return oddsSet.reduce((s, o) => s + impliedProbability(o), 0) - 1;
}

/** Remove the margin from a complete market. Power method is default (handles favourite-longshot bias better than proportional). */
export function removeMargin(oddsSet: number[], method: 'proportional' | 'power' = 'power'): number[] {
  const implied = oddsSet.map(impliedProbability);
  const total = implied.reduce((a, b) => a + b, 0);
  if (method === 'proportional' || Math.abs(total - 1) < 1e-9) return implied.map((p) => p / total);
  let lo = 0.5, hi = 3;
  for (let i = 0; i < 100; i++) {
    const k = (lo + hi) / 2;
    const s = implied.reduce((acc, p) => acc + Math.pow(p, k), 0);
    if (s > 1) lo = k; else hi = k;
  }
  const k = (lo + hi) / 2;
  const probs = implied.map((p) => Math.pow(p, k));
  const s = probs.reduce((a, b) => a + b, 0);
  return probs.map((p) => p / s);
}

/** Expected value per 1 unit staked. Positive = value at these odds. */
export function expectedValue(probability: number, odds: number, pushProbability = 0): number {
  assertOdds(odds);
  const lose = 1 - probability - pushProbability;
  return probability * (odds - 1) - lose;
}

/** Edge of model probability over the bookmaker's implied probability. */
export function edge(probability: number, odds: number): number {
  return probability - impliedProbability(odds);
}

/** Fractional Kelly stake (fraction of bankroll); never negative. */
export function kellyStake(probability: number, odds: number, fraction = 0.25): number {
  assertOdds(odds);
  const b = odds - 1;
  const f = (b * probability - (1 - probability)) / b;
  return Math.max(0, f * fraction);
}

export function bestOdds<T extends { odds: number }>(quotes: T[]): T | null {
  let best: T | null = null;
  for (const q of quotes) if (Number.isFinite(q.odds) && q.odds > 1 && (!best || q.odds > best.odds)) best = q;
  return best;
}

export function assertOdds(odds: number): void {
  if (!Number.isFinite(odds) || odds <= 1) throw new RangeError(`decimal odds must be > 1, got ${odds}`);
}

export function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
