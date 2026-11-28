// GENERATED from packages/engine/src/research.ts by scripts/sync-engine.mjs. Do not edit.
/** Structured research facts from match history, and a deterministic explanation used when no LLM is available. */
import type { MatchRecord } from './poisson.ts';

export interface FormSummary {
  team: string; window: number; played: number; form: string;
  wins: number; draws: number; losses: number;
  goalsFor: number; goalsAgainst: number; xgFor: number | null; xgAgainst: number | null;
  cleanSheets: number; bttsRate: number; over25Rate: number;
}

import { toMs } from './poisson.ts';

export function teamMatches(history: MatchRecord[], team: string, venue: 'all' | 'home' | 'away' = 'all', before?: string | number) {
  const cutoff = before !== undefined ? toMs(before) : Infinity;
  return history
    .filter((m) => toMs(m.date) < cutoff)
    .filter((m) => (venue !== 'away' && m.home === team) || (venue !== 'home' && m.away === team))
    .sort((a, b) => toMs(b.date) - toMs(a.date));
}

export function formSummary(history: MatchRecord[], team: string, window: number, venue: 'all' | 'home' | 'away' = 'all', before?: string | number): FormSummary {
  const ms = teamMatches(history, team, venue, before).slice(0, window);
  let w = 0, d = 0, l = 0, gf = 0, ga = 0, xf = 0, xa = 0, xn = 0, cs = 0, btts = 0, o25 = 0;
  let form = '';
  for (const m of ms) {
    const home = m.home === team;
    const f = home ? m.homeGoals : m.awayGoals, a = home ? m.awayGoals : m.homeGoals;
    gf += f; ga += a;
    const xgF = home ? m.homeXg : m.awayXg, xgA = home ? m.awayXg : m.homeXg;
    if (xgF != null && xgA != null) { xf += xgF; xa += xgA; xn++; }
    if (f > a) { w++; form += 'W'; } else if (f === a) { d++; form += 'D'; } else { l++; form += 'L'; }
    if (a === 0) cs++;
    if (f > 0 && a > 0) btts++;
    if (f + a > 2.5) o25++;
  }
  const n = ms.length || 1;
  return {
    team, window, played: ms.length, form, wins: w, draws: d, losses: l, goalsFor: gf, goalsAgainst: ga,
    xgFor: xn ? xf / xn : null, xgAgainst: xn ? xa / xn : null, cleanSheets: cs, bttsRate: btts / n, over25Rate: o25 / n,
  };
}

export function headToHead(history: MatchRecord[], a: string, b: string, limit = 10, before?: string | number) {
  const cutoff = before !== undefined ? toMs(before) : Infinity;
  const ms = history.filter((m) => toMs(m.date) < cutoff && ((m.home === a && m.away === b) || (m.home === b && m.away === a)))
    .sort((x, y) => toMs(y.date) - toMs(x.date)).slice(0, limit);
  let aw = 0, bw = 0, dr = 0, goals = 0;
  for (const m of ms) {
    goals += m.homeGoals + m.awayGoals;
    const winner = m.homeGoals > m.awayGoals ? m.home : m.homeGoals < m.awayGoals ? m.away : null;
    if (winner === a) aw++; else if (winner === b) bw++; else dr++;
  }
  return { played: ms.length, aWins: aw, bWins: bw, draws: dr, avgGoals: ms.length ? goals / ms.length : null, matches: ms };
}

export function restDays(history: MatchRecord[], team: string, kickoff: string | number): number | null {
  const last = teamMatches(history, team, 'all', kickoff)[0];
  return last ? Math.floor((toMs(kickoff) - toMs(last.date)) / 86_400_000) : null;
}

/** Matches played in the 14 days before kickoff (fixture congestion). */
export function congestion(history: MatchRecord[], team: string, kickoff: string | number): number {
  const k = toMs(kickoff);
  return teamMatches(history, team, 'all', kickoff).filter((m) => k - toMs(m.date) <= 14 * 86_400_000).length;
}

export interface ResearchFacts {
  home: string; away: string;
  homeForm: Record<'last5' | 'last10' | 'last15', FormSummary>;
  awayForm: Record<'last5' | 'last10' | 'last15', FormSummary>;
  homeAtHome: FormSummary; awayAway: FormSummary;
  h2h: ReturnType<typeof headToHead>;
  restDays: { home: number | null; away: number | null };
  congestion: { home: number; away: number };
  expectedGoals: { home: number; away: number };
  injuries?: { home: string[]; away: string[] } | null;
  lineupsConfirmed?: boolean;
  weather?: string | null;
  unavailable: string[];
}

export function buildResearch(history: MatchRecord[], home: string, away: string, kickoff: string, expectedGoals: { home: number; away: number }, extras: Partial<ResearchFacts> = {}): ResearchFacts {
  const f = (t: string, n: number) => formSummary(history, t, n, 'all', kickoff);
  return {
    home, away,
    homeForm: { last5: f(home, 5), last10: f(home, 10), last15: f(home, 15) },
    awayForm: { last5: f(away, 5), last10: f(away, 10), last15: f(away, 15) },
    homeAtHome: formSummary(history, home, 10, 'home', kickoff),
    awayAway: formSummary(history, away, 10, 'away', kickoff),
    h2h: headToHead(history, home, away, 10, kickoff),
    restDays: { home: restDays(history, home, kickoff), away: restDays(history, away, kickoff) },
    congestion: { home: congestion(history, home, kickoff), away: congestion(history, away, kickoff) },
    expectedGoals,
    unavailable: [],
    ...extras,
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Plain-language explanation built only from verified facts. Never promises an outcome. */
export function templateExplanation(r: ResearchFacts, pickLabel: string, probability: number, odds: number | null): string {
  const h10 = r.homeForm.last10, a10 = r.awayForm.last10;
  const parts = [
    `${pickLabel}: model probability ${pct(probability)}${odds ? ` against best available odds of ${odds.toFixed(2)} (implied ${pct(1 / odds)})` : ' (no bookmaker odds currently available)'}.`,
    `${r.home} last 10: ${h10.form || 'n/a'} (${h10.goalsFor} scored, ${h10.goalsAgainst} conceded); at home ${r.homeAtHome.wins}W-${r.homeAtHome.draws}D-${r.homeAtHome.losses}L.`,
    `${r.away} last 10: ${a10.form || 'n/a'} (${a10.goalsFor} scored, ${a10.goalsAgainst} conceded); away ${r.awayAway.wins}W-${r.awayAway.draws}D-${r.awayAway.losses}L.`,
    `Model expected goals: ${r.home} ${r.expectedGoals.home.toFixed(2)}, ${r.away} ${r.expectedGoals.away.toFixed(2)}.`,
  ];
  if (r.h2h.played) parts.push(`Head-to-head (last ${r.h2h.played}): ${r.home} ${r.h2h.aWins}, draws ${r.h2h.draws}, ${r.away} ${r.h2h.bWins}.`);
  if (h10.xgFor != null && a10.xgFor != null) parts.push(`Average xG for/against: ${r.home} ${h10.xgFor.toFixed(2)}/${h10.xgAgainst!.toFixed(2)}, ${r.away} ${a10.xgFor.toFixed(2)}/${a10.xgAgainst!.toFixed(2)}.`);
  if (r.restDays.home != null && r.restDays.away != null) parts.push(`Rest days: ${r.home} ${r.restDays.home}, ${r.away} ${r.restDays.away}.`);
  if (r.unavailable.length) parts.push(`Not available for this analysis: ${r.unavailable.join(', ')}.`);
  parts.push('Predictions are probabilities, not guarantees.');
  return parts.join(' ');
}
