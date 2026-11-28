// GENERATED from packages/engine/src/poisson.ts by scripts/sync-engine.mjs. Do not edit.
/** Dixon-Coles style football goal model fitted by weighted iterative scaling. */

export interface MatchRecord {
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
  /** Optional expected goals; blended with actual goals when present. */
  homeXg?: number | null;
  awayXg?: number | null;
  /** ISO date or epoch ms. */
  date: string | number;
}

export interface FitOptions {
  /** Time-decay half-life in days (older matches weigh less). */
  halfLifeDays?: number;
  /** Weight of xG vs actual goals in the goal signal (0..1). */
  xgWeight?: number;
  /** Pseudo-match prior pulling ratings to league average (stabilises small samples). */
  priorWeight?: number;
  asOf?: string | number;
  iterations?: number;
}

export interface TeamRating { attack: number; defence: number; matches: number }

export interface GoalModel {
  baseRate: number;
  homeAdvantage: number;
  rho: number;
  teams: Record<string, TeamRating>;
  matchesUsed: number;
  asOf: number;
}

const DAY = 86_400_000;
export const toMs = (d: string | number): number => (typeof d === 'number' ? d : Date.parse(d));

export function fitGoalModel(matches: MatchRecord[], opts: FitOptions = {}): GoalModel {
  const halfLife = opts.halfLifeDays ?? 180;
  const xgW = opts.xgWeight ?? 0.5;
  const prior = opts.priorWeight ?? 2;
  const asOf = opts.asOf !== undefined ? toMs(opts.asOf) : Math.max(...matches.map((m) => toMs(m.date)));
  const iters = opts.iterations ?? 60;
  const rows = matches
    .filter((m) => toMs(m.date) <= asOf)
    .map((m) => {
      const w = Math.pow(0.5, (asOf - toMs(m.date)) / DAY / halfLife);
      const hs = m.homeXg != null ? xgW * m.homeXg + (1 - xgW) * m.homeGoals : m.homeGoals;
      const as = m.awayXg != null ? xgW * m.awayXg + (1 - xgW) * m.awayGoals : m.awayGoals;
      return { ...m, w, hs, as };
    });
  if (rows.length === 0) throw new Error('no matches to fit');

  const teams: Record<string, TeamRating> = {};
  for (const r of rows) {
    for (const t of [r.home, r.away]) teams[t] ??= { attack: 1, defence: 1, matches: 0 };
    teams[r.home]!.matches++;
    teams[r.away]!.matches++;
  }
  const W = rows.reduce((s, r) => s + r.w, 0);
  let mu = rows.reduce((s, r) => s + r.w * (r.hs + r.as), 0) / (2 * W);
  let H = 1.2;

  for (let it = 0; it < iters; it++) {
    const aNum: Record<string, number> = {}, aDen: Record<string, number> = {};
    const dNum: Record<string, number> = {}, dDen: Record<string, number> = {};
    for (const t of Object.keys(teams)) { aNum[t] = prior * mu; aDen[t] = prior * mu; dNum[t] = prior * mu; dDen[t] = prior * mu; }
    for (const r of rows) {
      const h = teams[r.home]!, a = teams[r.away]!;
      aNum[r.home]! += r.w * r.hs; aDen[r.home]! += r.w * mu * H * a.defence;
      aNum[r.away]! += r.w * r.as; aDen[r.away]! += r.w * mu * h.defence;
      dNum[r.away]! += r.w * r.hs; dDen[r.away]! += r.w * mu * H * h.attack;
      dNum[r.home]! += r.w * r.as; dDen[r.home]! += r.w * mu * a.attack;
    }
    for (const t of Object.keys(teams)) {
      teams[t]!.attack = aNum[t]! / aDen[t]!;
      teams[t]!.defence = dNum[t]! / dDen[t]!;
    }
    normalise(teams);
    let hNum = 0, hDen = 0, gNum = 0, gDen = 0;
    for (const r of rows) {
      const h = teams[r.home]!, a = teams[r.away]!;
      hNum += r.w * r.hs; hDen += r.w * mu * h.attack * a.defence;
      gNum += r.w * (r.hs + r.as); gDen += r.w * (H * h.attack * a.defence + a.attack * h.defence);
    }
    H = hNum / hDen;
    mu = gNum / gDen;
  }

  const model: GoalModel = { baseRate: mu, homeAdvantage: H, rho: 0, teams, matchesUsed: rows.length, asOf };
  model.rho = fitRho(model, rows);
  return model;
}

function normalise(teams: Record<string, TeamRating>) {
  const ts = Object.values(teams);
  const ma = ts.reduce((s, t) => s + t.attack, 0) / ts.length;
  const md = ts.reduce((s, t) => s + t.defence, 0) / ts.length;
  for (const t of ts) { t.attack /= ma; t.defence /= md; }
}

function fitRho(model: GoalModel, rows: Array<MatchRecord & { w: number }>): number {
  let best = 0, bestLL = -Infinity;
  for (let rho = -0.2; rho <= 0.1001; rho += 0.01) {
    let ll = 0;
    for (const r of rows) {
      const { home, away } = expectedGoals(model, r.home, r.away);
      const t = tau(r.homeGoals, r.awayGoals, home, away, rho);
      if (t <= 0) { ll = -Infinity; break; }
      ll += r.w * Math.log(t);
    }
    if (ll > bestLL) { bestLL = ll; best = rho; }
  }
  return Math.round(best * 100) / 100;
}

export interface Adjustments {
  /** Multiplicative attack factor e.g. 0.9 when a key striker is out. */
  homeAttack?: number; awayAttack?: number;
  homeDefence?: number; awayDefence?: number;
  neutralVenue?: boolean;
}

export function expectedGoals(model: GoalModel, home: string, away: string, adj: Adjustments = {}) {
  const h = model.teams[home], a = model.teams[away];
  if (!h || !a) throw new Error(`unrated team: ${!h ? home : away}`);
  const H = adj.neutralVenue ? 1 : model.homeAdvantage;
  return {
    home: model.baseRate * H * h.attack * (adj.homeAttack ?? 1) * a.defence * (adj.awayDefence ?? 1),
    away: model.baseRate * a.attack * (adj.awayAttack ?? 1) * h.defence * (adj.homeDefence ?? 1),
  };
}

export function poissonPmf(k: number, lambda: number): number {
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}

export function tau(x: number, y: number, lh: number, la: number, rho: number): number {
  if (x === 0 && y === 0) return 1 - lh * la * rho;
  if (x === 0 && y === 1) return 1 + lh * rho;
  if (x === 1 && y === 0) return 1 + la * rho;
  if (x === 1 && y === 1) return 1 - rho;
  return 1;
}

/** Joint score probability matrix [homeGoals][awayGoals], normalised to sum 1. */
export function scoreMatrix(lh: number, la: number, rho = 0, maxGoals = 10): number[][] {
  const m: number[][] = [];
  let total = 0;
  for (let i = 0; i <= maxGoals; i++) {
    const row: number[] = [];
    for (let j = 0; j <= maxGoals; j++) {
      const p = poissonPmf(i, lh) * poissonPmf(j, la) * tau(i, j, lh, la, rho);
      row.push(Math.max(0, p));
      total += Math.max(0, p);
    }
    m.push(row);
  }
  return m.map((r) => r.map((p) => p / total));
}
