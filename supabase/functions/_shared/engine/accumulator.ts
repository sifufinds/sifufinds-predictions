// GENERATED from packages/engine/src/accumulator.ts by scripts/sync-engine.mjs. Do not edit.
/** Accumulator maths and generation with explicit correlation handling. */

export interface AccaLeg {
  id: string;
  fixtureId: string;
  competitionId: string;
  sport: string;
  market: string;
  label: string;
  /** Model win probability (calibrated). */
  probability: number;
  /** Best currently available decimal odds; legs without real odds are never used. */
  odds: number | null;
  bookmaker?: string | null;
  dataQuality: number;
  kickoff: string;
}

export interface CorrelationFlag { legs: [string, string]; reason: string; factor: number }

export interface AccaEvaluation {
  legs: AccaLeg[];
  combinedOdds: number | null;
  /** Product of leg probabilities assuming independence. */
  independentProbability: number;
  /** Probability after correlation adjustment (what we report). */
  probability: number;
  expectedValue: number | null;
  correlations: CorrelationFlag[];
  missingOdds: string[];
  dataQuality: number;
}

export interface CorrelationRules {
  /** Same fixture legs cannot be combined unless a joint probability is supplied. */
  sameFixture: 'reject' | 'joint';
  /** Multiplier applied per pair of legs from the same competition on the same day (shared conditions/scheduling). */
  sameCompetitionDayFactor: number;
}

export const DEFAULT_CORRELATION: CorrelationRules = { sameFixture: 'reject', sameCompetitionDayFactor: 0.98 };

export class CorrelatedSelectionError extends Error {}

export function combinedOdds(odds: number[]): number {
  return odds.reduce((a, b) => a * b, 1);
}

export function detectCorrelations(legs: AccaLeg[], rules: CorrelationRules = DEFAULT_CORRELATION): CorrelationFlag[] {
  const flags: CorrelationFlag[] = [];
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
    const a = legs[i]!, b = legs[j]!;
    if (a.fixtureId === b.fixtureId) flags.push({ legs: [a.id, b.id], reason: 'Same event: outcomes are directly dependent', factor: 1 });
    else if (a.competitionId === b.competitionId && a.kickoff.slice(0, 10) === b.kickoff.slice(0, 10))
      flags.push({ legs: [a.id, b.id], reason: 'Same competition and day', factor: rules.sameCompetitionDayFactor });
  }
  return flags;
}

/**
 * Evaluate an accumulator. `jointProbability(legs)` can supply an exact joint
 * probability for same-fixture legs (e.g. from the score matrix).
 */
export function evaluateAccumulator(
  legs: AccaLeg[],
  rules: CorrelationRules = DEFAULT_CORRELATION,
  jointProbability?: (sameFixtureLegs: AccaLeg[]) => number,
): AccaEvaluation {
  const correlations = detectCorrelations(legs, rules);
  const byFixture = new Map<string, AccaLeg[]>();
  for (const l of legs) byFixture.set(l.fixtureId, [...(byFixture.get(l.fixtureId) ?? []), l]);
  let probability = 1;
  for (const group of byFixture.values()) {
    if (group.length === 1) probability *= group[0]!.probability;
    else if (rules.sameFixture === 'joint' && jointProbability) probability *= jointProbability(group);
    else throw new CorrelatedSelectionError(`Selections from the same event cannot be combined: ${group.map((g) => g.label).join(', ')}`);
  }
  for (const c of correlations) if (c.factor !== 1) probability *= c.factor;
  const independentProbability = legs.reduce((p, l) => p * l.probability, 1);
  const missingOdds = legs.filter((l) => !l.odds || l.odds <= 1).map((l) => l.id);
  const co = missingOdds.length ? null : combinedOdds(legs.map((l) => l.odds!));
  return {
    legs, combinedOdds: co, independentProbability, probability,
    expectedValue: co === null ? null : probability * co - 1,
    correlations, missingOdds,
    dataQuality: legs.length ? Math.min(...legs.map((l) => l.dataQuality)) : 0,
  };
}

export interface TargetOptions {
  target: number;
  /** Accepted band around the target as a fraction (0.15 = ±15%). */
  tolerance?: number;
  minLegs?: number;
  maxLegs?: number;
  minLegProbability?: number;
  minDataQuality?: number;
  requirePositiveEv?: boolean;
  /** Restrict to markets (e.g. goals). */
  markets?: string[];
  /** Require at least this many different sports. */
  minSports?: number;
  results?: number;
  beamWidth?: number;
}

/**
 * Beam search over legs (one per fixture) for combinations whose combined odds
 * land near the target, ranked by correlation-adjusted probability, then EV.
 */
export function buildTargetAccumulators(candidates: AccaLeg[], o: TargetOptions): AccaEvaluation[] {
  const tol = o.tolerance ?? 0.15, minLegs = o.minLegs ?? 2, maxLegs = o.maxLegs ?? 6;
  const lo = o.target * (1 - tol), hi = o.target * (1 + tol);
  const pool = candidates
    .filter((c) => c.odds && c.odds > 1.05)
    .filter((c) => c.probability >= (o.minLegProbability ?? 0))
    .filter((c) => c.dataQuality >= (o.minDataQuality ?? 0))
    .filter((c) => !o.markets || o.markets.includes(c.market))
    .filter((c) => !o.requirePositiveEv || c.probability * c.odds! > 1)
    .sort((a, b) => b.probability - a.probability);
  const beam = o.beamWidth ?? 400;
  let frontier: AccaLeg[][] = [[]];
  const found: AccaEvaluation[] = [];
  const seen = new Set<string>();
  for (let depth = 0; depth < maxLegs; depth++) {
    const next: Array<{ legs: AccaLeg[]; score: number }> = [];
    for (const combo of frontier) {
      const odds = combinedOdds(combo.map((l) => l.odds!));
      const lastIdx = combo.length ? pool.indexOf(combo[combo.length - 1]!) : -1;
      for (let i = lastIdx + 1; i < pool.length; i++) {
        const leg = pool[i]!;
        if (combo.some((l) => l.fixtureId === leg.fixtureId)) continue;
        if (odds * leg.odds! > hi) continue;
        const legs = [...combo, leg];
        next.push({ legs, score: legs.reduce((s, l) => s + Math.log(l.probability), 0) });
      }
    }
    next.sort((a, b) => b.score - a.score);
    frontier = next.slice(0, beam).map((n) => n.legs);
    for (const legs of frontier) {
      if (legs.length < minLegs) continue;
      const co = combinedOdds(legs.map((l) => l.odds!));
      if (co < lo || co > hi) continue;
      if (o.minSports && new Set(legs.map((l) => l.sport)).size < o.minSports) continue;
      const key = legs.map((l) => l.id).sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(evaluateAccumulator(legs));
    }
    if (!frontier.length) break;
  }
  return found
    .sort((a, b) => b.probability - a.probability || (b.expectedValue ?? -1) - (a.expectedValue ?? -1) || b.dataQuality - a.dataQuality)
    .slice(0, o.results ?? 5);
}

export type AccaProfile = 'conservative' | 'balanced' | 'goals' | 'mixed_sports' | 'higher_odds';

export const PROFILE_OPTIONS: Record<AccaProfile, Omit<TargetOptions, 'results'>> = {
  conservative: { target: 2.5, tolerance: 0.2, minLegProbability: 0.7, minDataQuality: 0.6, maxLegs: 4 },
  balanced: { target: 5, tolerance: 0.15, minLegProbability: 0.5, minDataQuality: 0.5, maxLegs: 5 },
  goals: { target: 4, tolerance: 0.2, minLegProbability: 0.5, minDataQuality: 0.5, markets: ['OU', 'BTTS', 'TEAM_OU', 'HT_OU', 'TOTAL_POINTS'], maxLegs: 5 },
  mixed_sports: { target: 5, tolerance: 0.2, minLegProbability: 0.5, minDataQuality: 0.5, minSports: 2, maxLegs: 5 },
  higher_odds: { target: 12, tolerance: 0.3, minLegProbability: 0.35, minDataQuality: 0.5, requirePositiveEv: true, maxLegs: 6 },
};

/** Five daily accumulators; a profile with no valid combination is omitted rather than padded. */
export function dailyAccumulators(candidates: AccaLeg[]): Partial<Record<AccaProfile, AccaEvaluation>> {
  const out: Partial<Record<AccaProfile, AccaEvaluation>> = {};
  const used = new Set<string>();
  for (const profile of Object.keys(PROFILE_OPTIONS) as AccaProfile[]) {
    const options = buildTargetAccumulators(candidates, { ...PROFILE_OPTIONS[profile], results: 20 });
    const pick = options.find((a) => a.legs.filter((l) => used.has(l.id)).length <= 1) ?? options[0];
    if (pick) { out[profile] = pick; pick.legs.forEach((l) => used.add(l.id)); }
  }
  return out;
}
