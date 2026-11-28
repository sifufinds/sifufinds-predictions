// GENERATED from packages/engine/src/generic.ts by scripts/sync-engine.mjs. Do not edit.
/** Predictions for non-football sports from points (basketball, rugby, NFL...) and Elo (combat sports, esports, tennis) models. */
import { fitElo, fitPointsModel, predictPoints, pointsProbabilities, eloExpected, type H2HResult, type EloOptions } from './ratings.ts';
import { selectionLabel, type Selection, type OutcomeProbability } from './markets.ts';
import { expectedValue, fairOdds } from './odds.ts';
import { assessDataQuality, type DataQuality } from './dataQuality.ts';
import { calibrate, classifyConfidence, findBin, DEFAULT_THRESHOLDS, type CalibrationBin, type ConfidenceThresholds } from './calibration.ts';
import { toMs } from './poisson.ts';
import type { FixtureInput, FixturePrediction, OddsQuote } from './predict.ts';

export interface GenericAnalysis {
  status: 'ok' | 'insufficient_data';
  dataQuality: DataQuality;
  model: { kind: 'points' | 'elo'; home: number; away: number; margin?: number; total?: number } | null;
  predictions: FixturePrediction[];
}

interface Opts { calibration?: CalibrationBin[]; thresholds?: ConfidenceThresholds; minProbability?: number; minMatches?: number; hasDraw?: boolean }

const sameQuote = (s: Selection, q: OddsQuote) =>
  q.market === s.market && q.pick === s.pick && (q.line ?? null) === (s.line ?? null) && (q.side ?? null) === (s.side ?? null);

function gate(fixture: FixtureInput, before: H2HResult[], quotes: OddsQuote[], minMatches: number): DataQuality {
  const count = (t: string) => before.filter((m) => m.home === t || m.away === t).length;
  const newest = before.reduce((mx, m) => Math.max(mx, toMs(m.date)), 0);
  return assessDataQuality({
    homeMatches: count(fixture.home), awayMatches: count(fixture.away), hasOdds: quotes.length > 0, hasXg: false,
    hasLineups: !!fixture.lineupsConfirmed, hasInjuries: fixture.injuries != null,
    hasH2H: before.some((m) => (m.home === fixture.home && m.away === fixture.away) || (m.home === fixture.away && m.away === fixture.home)),
    dataAgeDays: newest ? (Date.parse(fixture.kickoff) - newest) / 86_400_000 : 9999,
  }, minMatches);
}

function price(fixture: FixtureInput, priced: Array<{ selection: Selection; outcome: OutcomeProbability }>, quotes: OddsQuote[], dq: DataQuality, o: Opts): FixturePrediction[] {
  const bins = o.calibration ?? [];
  const out: FixturePrediction[] = [];
  for (const { selection, outcome } of priced) {
    if (outcome.win < (o.minProbability ?? 0.05)) continue;
    const cal = calibrate(outcome.win, bins);
    const adjusted = { win: cal.probability, push: outcome.push, lose: Math.max(0, 1 - cal.probability - outcome.push) };
    const best = quotes.filter((q) => sameQuote(selection, q) && q.odds > 1).reduce<OddsQuote | null>((b, q) => (!b || q.odds > b.odds ? q : b), null);
    const noPush = outcome.push ? adjusted.win / (1 - outcome.push) : adjusted.win;
    out.push({
      fixtureId: fixture.fixtureId, selection, label: selectionLabel(selection, fixture.home, fixture.away),
      rawProbability: outcome.win, probability: cal.probability, outcome: adjusted,
      fairOdds: fairOdds(Math.min(1, Math.max(1e-6, noPush))), bestOdds: best,
      expectedValue: best ? expectedValue(adjusted.win, best.odds, adjusted.push) : null,
      confidence: classifyConfidence(cal.probability, findBin(outcome.win, bins), dq.score, o.thresholds ?? DEFAULT_THRESHOLDS),
      dataQuality: dq.score,
    });
  }
  return out;
}

const win = (p: number): OutcomeProbability => ({ win: p, push: 0, lose: 1 - p });

/** Spread/total lines are taken from bookmaker quotes; no line is invented when none is offered. */
export function analysePointsFixture(fixture: FixtureInput, history: H2HResult[], quotes: OddsQuote[], o: Opts = {}): GenericAnalysis {
  const before = history.filter((m) => toMs(m.date) < Date.parse(fixture.kickoff));
  const dq = gate(fixture, before, quotes, o.minMatches ?? 8);
  if (!dq.sufficient) return { status: 'insufficient_data', dataQuality: dq, model: null, predictions: [] };
  const model = fitPointsModel(before);
  const p = predictPoints(model, fixture.home, fixture.away, fixture.neutral);
  const pr = pointsProbabilities(p.margin, model.marginSd, p.total, model.totalSd);
  const priced: Array<{ selection: Selection; outcome: OutcomeProbability }> = [];
  if (o.hasDraw) {
    priced.push({ selection: { market: 'MATCH_WINNER', pick: 'home' }, outcome: win(pr.homeWin) });
    priced.push({ selection: { market: 'MATCH_WINNER', pick: 'draw' }, outcome: win(pr.draw) });
    priced.push({ selection: { market: 'MATCH_WINNER', pick: 'away' }, outcome: win(pr.awayWin) });
  } else {
    const h = pr.homeWin / (pr.homeWin + pr.awayWin);
    priced.push({ selection: { market: 'MATCH_WINNER', pick: 'home' }, outcome: win(h) });
    priced.push({ selection: { market: 'MATCH_WINNER', pick: 'away' }, outcome: win(1 - h) });
  }
  const lines = (m: string) => [...new Set(quotes.filter((q) => q.market === m && q.line != null).map((q) => Number(q.line)))];
  for (const line of lines('SPREAD')) {
    const ph = pr.spread(line);
    priced.push({ selection: { market: 'SPREAD', pick: 'home', line }, outcome: win(ph) });
    priced.push({ selection: { market: 'SPREAD', pick: 'away', line }, outcome: win(1 - ph) });
  }
  for (const line of lines('TOTAL_POINTS')) {
    const po = pr.over(line);
    priced.push({ selection: { market: 'TOTAL_POINTS', pick: 'over', line }, outcome: win(po) });
    priced.push({ selection: { market: 'TOTAL_POINTS', pick: 'under', line }, outcome: win(1 - po) });
  }
  return { status: 'ok', dataQuality: dq, model: { kind: 'points', home: p.home, away: p.away, margin: p.margin, total: p.total }, predictions: price(fixture, priced, quotes, dq, o) };
}

export function analyseEloFixture(fixture: FixtureInput, history: H2HResult[], quotes: OddsQuote[], o: Opts & { elo?: EloOptions } = {}): GenericAnalysis {
  const before = history.filter((m) => toMs(m.date) < Date.parse(fixture.kickoff));
  const dq = gate(fixture, before, quotes, o.minMatches ?? 5);
  if (!dq.sufficient) return { status: 'insufficient_data', dataQuality: dq, model: null, predictions: [] };
  const elo = fitElo(before, o.elo);
  const rh = elo.ratings[fixture.home], ra = elo.ratings[fixture.away];
  if (rh == null || ra == null) return { status: 'insufficient_data', dataQuality: { ...dq, sufficient: false, reasons: [...dq.reasons, 'unrated participant'] }, model: null, predictions: [] };
  const ph = eloExpected(rh, ra, fixture.neutral ? 0 : elo.homeAdvantage);
  const priced = [
    { selection: { market: 'MATCH_WINNER', pick: 'home' } as Selection, outcome: win(ph) },
    { selection: { market: 'MATCH_WINNER', pick: 'away' } as Selection, outcome: win(1 - ph) },
  ];
  return { status: 'ok', dataQuality: dq, model: { kind: 'elo', home: rh, away: ra }, predictions: price(fixture, priced, quotes, dq, o) };
}
