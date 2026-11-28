// GENERATED from packages/engine/src/markets.ts by scripts/sync-engine.mjs. Do not edit.
/** Market definitions, probabilities from a score matrix, and settlement. */
import { scoreMatrix } from './poisson.ts';

export type MarketKey =
  | '1X2' | 'DC' | 'DNB' | 'BTTS' | 'OU' | 'TEAM_OU' | 'AH' | 'CS'
  | 'HT_1X2' | 'HT_OU' | 'CORNERS_OU' | 'CARDS_OU' | 'PLAYER_ANYTIME'
  | 'MATCH_WINNER' | 'SPREAD' | 'TOTAL_POINTS' | 'SET_HANDICAP' | 'TOTAL_SETS';

export interface Selection {
  market: MarketKey;
  /** home|draw|away|1X|12|X2|yes|no|over|under|"2-1" (CS) */
  pick: string;
  line?: number;
  /** home|away for team-specific markets */
  side?: 'home' | 'away';
  playerId?: string;
}

export interface OutcomeProbability { win: number; push: number; lose: number }

export const MARKET_LABELS: Record<MarketKey, string> = {
  '1X2': 'Match result', DC: 'Double chance', DNB: 'Draw no bet', BTTS: 'Both teams to score', OU: 'Total goals',
  TEAM_OU: 'Team total goals', AH: 'Asian handicap', CS: 'Correct score', HT_1X2: 'First-half result',
  HT_OU: 'First-half goals', CORNERS_OU: 'Total corners', CARDS_OU: 'Total cards', PLAYER_ANYTIME: 'Anytime scorer',
  MATCH_WINNER: 'Match winner', SPREAD: 'Handicap', TOTAL_POINTS: 'Total points', SET_HANDICAP: 'Set handicap', TOTAL_SETS: 'Total sets',
};

export const GOALS_MARKETS: MarketKey[] = ['OU', 'BTTS', 'TEAM_OU', 'HT_OU'];
export const WINNER_MARKETS: MarketKey[] = ['1X2', 'DC', 'DNB', 'MATCH_WINNER', 'AH', 'SPREAD'];

export function selectionLabel(s: Selection, home = 'Home', away = 'Away'): string {
  const team = (p: string) => (p === 'home' ? home : p === 'away' ? away : p);
  switch (s.market) {
    case '1X2': case 'HT_1X2': case 'MATCH_WINNER': case 'DNB':
      return `${s.market === 'HT_1X2' ? '1st half: ' : ''}${s.pick === 'draw' ? 'Draw' : team(s.pick)}${s.market === 'DNB' ? ' (draw no bet)' : ''}`;
    case 'DC': return { '1X': `${home} or draw`, '12': `${home} or ${away}`, X2: `${away} or draw` }[s.pick] ?? s.pick;
    case 'BTTS': return `Both teams to score: ${s.pick === 'yes' ? 'Yes' : 'No'}`;
    case 'OU': case 'HT_OU': case 'CORNERS_OU': case 'CARDS_OU': case 'TOTAL_POINTS': case 'TOTAL_SETS':
      return `${MARKET_LABELS[s.market]} ${s.pick === 'over' ? 'over' : 'under'} ${s.line}`;
    case 'TEAM_OU': return `${team(s.side ?? 'home')} ${s.pick} ${s.line} goals`;
    case 'AH': case 'SPREAD': case 'SET_HANDICAP': {
      const l = s.pick === 'home' ? s.line! : -s.line!;
      return `${team(s.pick)} ${l > 0 ? '+' : ''}${l}`;
    }
    case 'CS': return `Correct score ${s.pick}`;
    case 'PLAYER_ANYTIME': return `Anytime scorer: ${s.pick}`;
  }
}

/** Probability of a selection given a football score matrix (full-time or half-time). */
export function probabilityFromMatrix(m: number[][], s: Selection): OutcomeProbability {
  let win = 0, push = 0;
  for (let i = 0; i < m.length; i++) {
    for (let j = 0; j < m[i]!.length; j++) {
      const p = m[i]![j]!;
      const r = gradeScore(s, i, j);
      if (r === 'won') win += p; else if (r === 'void') push += p;
    }
  }
  return { win, push, lose: Math.max(0, 1 - win - push) };
}

/** Grades score-determined selections. Returns null when the market is not decided by score alone. */
export function gradeScore(s: Selection, h: number, a: number): 'won' | 'lost' | 'void' | null {
  const res = h > a ? 'home' : h < a ? 'away' : 'draw';
  const ou = (total: number) => {
    if (s.line === undefined) throw new Error(`${s.market} needs a line`);
    if (total === s.line) return 'void';
    return (s.pick === 'over') === total > s.line ? 'won' : 'lost';
  };
  switch (s.market) {
    case '1X2': case 'HT_1X2': case 'MATCH_WINNER': return res === s.pick ? 'won' : 'lost';
    case 'DNB': return res === 'draw' ? 'void' : res === s.pick ? 'won' : 'lost';
    case 'DC': return dc(s.pick, res) ? 'won' : 'lost';
    case 'BTTS': return (h > 0 && a > 0) === (s.pick === 'yes') ? 'won' : 'lost';
    case 'OU': case 'HT_OU': case 'TOTAL_POINTS': return ou(h + a);
    case 'TEAM_OU': return ou(s.side === 'away' ? a : h);
    case 'AH': case 'SPREAD': case 'SET_HANDICAP': {
      if (s.line === undefined) throw new Error(`${s.market} needs a line`);
      const margin = h - a + s.line; // line is the home handicap
      if (margin === 0) return 'void';
      return (margin > 0) === (s.pick === 'home') ? 'won' : 'lost';
    }
    case 'CS': return s.pick === `${h}-${a}` ? 'won' : 'lost';
    default: return null;
  }
}

function dc(pick: string, res: 'home' | 'draw' | 'away'): boolean {
  if (pick === '1X') return res !== 'away';
  if (pick === '12') return res !== 'draw';
  if (pick === 'X2') return res !== 'home';
  throw new Error(`bad double-chance pick ${pick}`);
}

export const FOOTBALL_TOTAL_LINES = [0.5, 1.5, 2.5, 3.5, 4.5];
export const FOOTBALL_AH_LINES = [-2.5, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2.5];
/** Share of goals scored in the first half (long-run top-flight average ~0.45). */
export const FIRST_HALF_SHARE = 0.45;

export interface PricedSelection { selection: Selection; probability: OutcomeProbability }

/** Every score-derived football market for a fixture. */
export function footballMarkets(lh: number, la: number, rho: number): PricedSelection[] {
  const ft = scoreMatrix(lh, la, rho);
  const ht = scoreMatrix(lh * FIRST_HALF_SHARE, la * FIRST_HALF_SHARE, 0, 8);
  const out: PricedSelection[] = [];
  const add = (m: number[][], selection: Selection) => out.push({ selection, probability: probabilityFromMatrix(m, selection) });
  for (const pick of ['home', 'draw', 'away']) add(ft, { market: '1X2', pick });
  for (const pick of ['1X', '12', 'X2']) add(ft, { market: 'DC', pick });
  for (const pick of ['home', 'away']) add(ft, { market: 'DNB', pick });
  for (const pick of ['yes', 'no']) add(ft, { market: 'BTTS', pick });
  for (const line of FOOTBALL_TOTAL_LINES) for (const pick of ['over', 'under']) add(ft, { market: 'OU', pick, line });
  for (const side of ['home', 'away'] as const) for (const line of [0.5, 1.5, 2.5]) for (const pick of ['over', 'under']) add(ft, { market: 'TEAM_OU', pick, line, side });
  for (const line of FOOTBALL_AH_LINES) for (const pick of ['home', 'away']) add(ft, { market: 'AH', pick, line });
  for (const pick of ['home', 'draw', 'away']) add(ht, { market: 'HT_1X2', pick });
  for (const line of [0.5, 1.5]) for (const pick of ['over', 'under']) add(ht, { market: 'HT_OU', pick, line });
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) add(ft, { market: 'CS', pick: `${i}-${j}` });
  return out;
}

/** Poisson total for count markets (corners, cards) from team for/against averages. */
export function countTotalProbability(expectedTotal: number, line: number, pick: 'over' | 'under'): OutcomeProbability {
  let cdf = 0, p = Math.exp(-expectedTotal), pushP = 0;
  for (let k = 0; k <= 60; k++) {
    if (k > 0) p *= expectedTotal / k;
    if (k < line) cdf += p; else if (k === line) pushP = p;
  }
  const under = cdf, over = Math.max(0, 1 - cdf - pushP);
  return pick === 'over' ? { win: over, push: pushP, lose: under } : { win: under, push: pushP, lose: over };
}

/** Anytime scorer: team expected goals × player share × expected minutes fraction. */
export function anytimeScorerProbability(teamExpectedGoals: number, playerGoalShare: number, expectedMinutesFraction: number): number {
  const lambda = teamExpectedGoals * playerGoalShare * expectedMinutesFraction;
  return 1 - Math.exp(-lambda);
}

export interface EventResult {
  status: 'finished' | 'cancelled' | 'postponed' | 'abandoned';
  homeScore: number;
  awayScore: number;
  htHome?: number | null;
  htAway?: number | null;
  corners?: number | null;
  cards?: number | null;
  scorers?: string[] | null;
}

export type Settlement = 'won' | 'lost' | 'void' | 'unresolved';

export function settleSelection(s: Selection, r: EventResult): Settlement {
  if (r.status !== 'finished') return 'void';
  switch (s.market) {
    case 'HT_1X2': case 'HT_OU':
      if (r.htHome == null || r.htAway == null) return 'unresolved';
      return gradeScore(s, r.htHome, r.htAway)!;
    case 'CORNERS_OU': case 'CARDS_OU': {
      const v = s.market === 'CORNERS_OU' ? r.corners : r.cards;
      if (v == null) return 'unresolved';
      if (v === s.line) return 'void';
      return (s.pick === 'over') === v > s.line! ? 'won' : 'lost';
    }
    case 'PLAYER_ANYTIME':
      if (!r.scorers) return 'unresolved';
      return r.scorers.includes(s.playerId ?? s.pick) ? 'won' : 'lost';
    case 'TOTAL_SETS':
      return gradeScore({ ...s, market: 'OU' }, r.homeScore, r.awayScore)!;
    default:
      return gradeScore(s, r.homeScore, r.awayScore) ?? 'unresolved';
  }
}

/** Joint win probability of several same-fixture selections, computed from one score matrix (no independence assumption). */
export function sameGameJointProbability(m: number[][], selections: Selection[]): number {
  let p = 0;
  for (let i = 0; i < m.length; i++) for (let j = 0; j < m[i]!.length; j++) {
    if (selections.every((s) => {
      const g = gradeScore(s, i, j);
      if (g === null) throw new Error(`${s.market} cannot be combined from the score matrix`);
      return g === 'won';
    })) p += m[i]![j]!;
  }
  return p;
}
