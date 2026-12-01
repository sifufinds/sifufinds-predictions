// GENERATED from packages/engine/src/predict.ts by scripts/sync-engine.mjs. Do not edit.
/** End-to-end football fixture prediction: model → markets → odds comparison → gated, ranked outputs. */
import { expectedGoals, fitGoalModel, toMs, type Adjustments, type GoalModel, type MatchRecord } from './poisson.ts';
import { footballMarkets, selectionLabel, type Selection, type OutcomeProbability } from './markets.ts';
import { expectedValue, fairOdds } from './odds.ts';
import { assessDataQuality, type DataQuality } from './dataQuality.ts';
import { buildResearch, type ResearchFacts } from './research.ts';
import { calibrate, classifyConfidence, findBin, type CalibrationBin, type ConfidenceCategory, type ConfidenceThresholds, DEFAULT_THRESHOLDS } from './calibration.ts';

export interface OddsQuote { bookmaker: string; market: string; pick: string; line?: number | null; side?: string | null; odds: number; updatedAt: string }

export interface FixtureInput {
  fixtureId: string; home: string; away: string; kickoff: string; neutral?: boolean;
  adjustments?: Adjustments;
  injuries?: { home: string[]; away: string[] } | null;
  lineupsConfirmed?: boolean;
  weather?: string | null;
}

export interface FixturePrediction {
  fixtureId: string;
  selection: Selection;
  label: string;
  rawProbability: number;
  probability: number;
  outcome: OutcomeProbability;
  fairOdds: number;
  bestOdds: OddsQuote | null;
  expectedValue: number | null;
  confidence: ConfidenceCategory;
  dataQuality: number;
}

export interface FixtureAnalysis {
  status: 'ok' | 'insufficient_data';
  dataQuality: DataQuality;
  research: ResearchFacts | null;
  predictions: FixturePrediction[];
  modelExpectedGoals: { home: number; away: number } | null;
}

const sameQuote = (s: Selection, q: OddsQuote) =>
  q.market === s.market && q.pick === s.pick && (s.line === undefined || Number(q.line) === s.line) && (!s.side || q.side === s.side);

export function analyseFootballFixture(
  fixture: FixtureInput, history: MatchRecord[], quotes: OddsQuote[],
  opts: { model?: GoalModel; calibration?: CalibrationBin[]; thresholds?: ConfidenceThresholds; minProbability?: number } = {},
): FixtureAnalysis {
  const before = history.filter((m) => toMs(m.date) < Date.parse(fixture.kickoff));
  const count = (t: string) => before.filter((m) => m.home === t || m.away === t).length;
  const newest = before.reduce((mx, m) => Math.max(mx, toMs(m.date)), 0);
  const dq = assessDataQuality({
    homeMatches: count(fixture.home), awayMatches: count(fixture.away), hasOdds: quotes.length > 0,
    hasXg: before.some((m) => m.homeXg != null), hasLineups: !!fixture.lineupsConfirmed, hasInjuries: fixture.injuries != null,
    hasH2H: before.some((m) => (m.home === fixture.home && m.away === fixture.away) || (m.home === fixture.away && m.away === fixture.home)),
    dataAgeDays: newest ? (Date.parse(fixture.kickoff) - newest) / 86_400_000 : 9999,
  });
  if (!dq.sufficient) return { status: 'insufficient_data', dataQuality: dq, research: null, predictions: [], modelExpectedGoals: null };

  const model = opts.model ?? fitGoalModel(before, { asOf: fixture.kickoff });
  const xg = expectedGoals(model, fixture.home, fixture.away, { ...fixture.adjustments, neutralVenue: fixture.neutral });
  const research = buildResearch(before, fixture.home, fixture.away, fixture.kickoff, xg, {
    injuries: fixture.injuries ?? null, lineupsConfirmed: fixture.lineupsConfirmed, weather: fixture.weather ?? null, unavailable: dq.missing,
  });
  const bins = opts.calibration ?? [];
  const predictions: FixturePrediction[] = [];
  for (const { selection, probability: outcome } of footballMarkets(xg.home, xg.away, model.rho)) {
    const raw = outcome.win;
    if (raw < (opts.minProbability ?? 0.05)) continue;
    const cal = calibrate(raw, bins);
    const adjusted = { win: cal.probability, push: outcome.push, lose: Math.max(0, 1 - cal.probability - outcome.push) };
    const matching = quotes.filter((q) => sameQuote(selection, q) && q.odds > 1);
    const best = matching.reduce<OddsQuote | null>((b, q) => (!b || q.odds > b.odds ? q : b), null);
    const winGivenNoPush = outcome.push ? adjusted.win / (1 - outcome.push) : adjusted.win;
    predictions.push({
      fixtureId: fixture.fixtureId, selection, label: selectionLabel(selection, fixture.home, fixture.away),
      rawProbability: raw, probability: cal.probability, outcome: adjusted,
      fairOdds: fairOdds(Math.min(1, Math.max(1e-6, winGivenNoPush))),
      bestOdds: best,
      expectedValue: best ? expectedValue(adjusted.win, best.odds, adjusted.push) : null,
      confidence: classifyConfidence(cal.probability, findBin(raw, bins), dq.score, opts.thresholds ?? DEFAULT_THRESHOLDS),
      dataQuality: dq.score,
    });
  }
  return { status: 'ok', dataQuality: dq, research, predictions, modelExpectedGoals: xg };
}
