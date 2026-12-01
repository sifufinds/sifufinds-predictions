// GENERATED from packages/engine/src/ratings.ts by scripts/sync-engine.mjs. Do not edit.
/** Sport-agnostic models: Elo for head-to-head sports, Normal points model for high-scoring sports, set models for racket sports. */

export interface EloOptions { k?: number; homeAdvantage?: number; initial?: number; marginOfVictory?: boolean }
export interface H2HResult { home: string; away: string; homeScore: number; awayScore: number; date: string | number; neutral?: boolean }

export function eloExpected(ratingA: number, ratingB: number, advantageA = 0): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA - advantageA) / 400));
}

export function fitElo(results: H2HResult[], opts: EloOptions = {}) {
  const k = opts.k ?? 20, hfa = opts.homeAdvantage ?? 50, init = opts.initial ?? 1500;
  const ratings: Record<string, number> = {};
  const games: Record<string, number> = {};
  const sorted = [...results].sort((a, b) => +new Date(a.date) - +new Date(b.date));
  for (const r of sorted) {
    const ra = (ratings[r.home] ??= init), rb = (ratings[r.away] ??= init);
    const exp = eloExpected(ra, rb, r.neutral ? 0 : hfa);
    const actual = r.homeScore > r.awayScore ? 1 : r.homeScore < r.awayScore ? 0 : 0.5;
    let mult = 1;
    if (opts.marginOfVictory) {
      const diff = Math.abs(r.homeScore - r.awayScore);
      mult = Math.log(diff + 1) * (2.2 / ((actual === 1 ? ra - rb : rb - ra) * 0.001 + 2.2));
      if (!Number.isFinite(mult) || mult <= 0) mult = 1;
    }
    const delta = k * mult * (actual - exp);
    ratings[r.home] = ra + delta;
    ratings[r.away] = rb - delta;
    games[r.home] = (games[r.home] ?? 0) + 1;
    games[r.away] = (games[r.away] ?? 0) + 1;
  }
  return { ratings, games, homeAdvantage: hfa };
}

// ---------- Points model (basketball, American football, rugby, handball, ...) ----------

export interface PointsModel {
  base: number; homeAdvantage: number; marginSd: number; totalSd: number;
  teams: Record<string, { offence: number; defence: number; games: number }>;
}

/** Additive ratings: homePts = base + hfa/2 + off_h - def_a, awayPts = base - hfa/2 + off_a - def_h. */
export function fitPointsModel(results: H2HResult[], iterations = 50, shrink = 3): PointsModel {
  if (results.length === 0) throw new Error('no results to fit');
  const teams: PointsModel['teams'] = {};
  for (const r of results) for (const t of [r.home, r.away]) (teams[t] ??= { offence: 0, defence: 0, games: 0 }).games++;
  const base = results.reduce((s, r) => s + r.homeScore + r.awayScore, 0) / (2 * results.length);
  let hfa = results.reduce((s, r) => s + (r.neutral ? 0 : r.homeScore - r.awayScore), 0) / results.length;
  for (let it = 0; it < iterations; it++) {
    const off: Record<string, number> = {}, def: Record<string, number> = {};
    for (const t of Object.keys(teams)) { off[t] = 0; def[t] = 0; }
    for (const r of results) {
      const h = r.neutral ? 0 : hfa / 2;
      off[r.home]! += r.homeScore - (base + h - teams[r.away]!.defence);
      off[r.away]! += r.awayScore - (base - h - teams[r.home]!.defence);
      def[r.away]! += (base + h + teams[r.home]!.offence) - r.homeScore;
      def[r.home]! += (base - h + teams[r.away]!.offence) - r.awayScore;
    }
    for (const t of Object.keys(teams)) {
      teams[t]!.offence = off[t]! / (teams[t]!.games + shrink);
      teams[t]!.defence = def[t]! / (teams[t]!.games + shrink);
    }
    let resid = 0;
    for (const r of results) {
      if (r.neutral) continue;
      const pred = teams[r.home]!.offence - teams[r.away]!.defence - (teams[r.away]!.offence - teams[r.home]!.defence);
      resid += r.homeScore - r.awayScore - pred;
    }
    hfa = resid / results.length;
  }
  const model: PointsModel = { base, homeAdvantage: hfa, marginSd: 0, totalSd: 0, teams };
  let sm = 0, st = 0;
  for (const r of results) {
    const p = predictPoints(model, r.home, r.away, r.neutral);
    sm += (r.homeScore - r.awayScore - p.margin) ** 2;
    st += (r.homeScore + r.awayScore - p.total) ** 2;
  }
  model.marginSd = Math.max(1, Math.sqrt(sm / results.length));
  model.totalSd = Math.max(1, Math.sqrt(st / results.length));
  return model;
}

export function predictPoints(model: PointsModel, home: string, away: string, neutral = false) {
  const h = model.teams[home], a = model.teams[away];
  if (!h || !a) throw new Error(`unrated team: ${!h ? home : away}`);
  const adv = neutral ? 0 : model.homeAdvantage / 2;
  const hp = model.base + adv + h.offence - a.defence;
  const ap = model.base - adv + a.offence - h.defence;
  return { home: hp, away: ap, margin: hp - ap, total: hp + ap };
}

export function normalCdf(x: number, mean = 0, sd = 1): number {
  const z = (x - mean) / (sd * Math.SQRT2);
  return 0.5 * (1 + erf(z));
}

function erf(x: number): number {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}

/** Discrete-score probabilities from the Normal points model (continuity-corrected). */
export function pointsProbabilities(margin: number, marginSd: number, total: number, totalSd: number) {
  const homeWin = 1 - normalCdf(0.5, margin, marginSd);
  const awayWin = normalCdf(-0.5, margin, marginSd);
  return {
    homeWin, awayWin, draw: Math.max(0, 1 - homeWin - awayWin),
    /** P(home margin + line > 0); line is home handicap. */
    spread: (line: number) => 1 - normalCdf(-line, margin, marginSd),
    over: (line: number) => 1 - normalCdf(line, total, totalSd),
  };
}

// ---------- Set-based sports (tennis, volleyball, table tennis, badminton) ----------

export function matchFromSet(p: number, bestOf: 3 | 5): number {
  if (bestOf === 3) return p * p * (3 - 2 * p);
  return p ** 3 * (1 + 3 * (1 - p) + 6 * (1 - p) ** 2);
}

/** Inverts the set→match relation by bisection to get the per-set win probability. */
export function setFromMatch(matchP: number, bestOf: 3 | 5): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (matchFromSet(mid, bestOf) < matchP) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Distribution of final set scores, e.g. {"2-0": 0.4, "2-1": 0.2, ...}. */
export function setScoreDistribution(p: number, bestOf: 3 | 5): Record<string, number> {
  const need = (bestOf + 1) / 2;
  const out: Record<string, number> = {};
  const comb = (n: number, k: number) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return c; };
  for (let l = 0; l < need; l++) {
    out[`${need}-${l}`] = comb(need - 1 + l, l) * p ** need * (1 - p) ** l;
    out[`${l}-${need}`] = comb(need - 1 + l, l) * (1 - p) ** need * p ** l;
  }
  return out;
}
