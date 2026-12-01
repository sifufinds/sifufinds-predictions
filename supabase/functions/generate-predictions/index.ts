// Generates predictions for upcoming fixtures from stored real data, ranks them into categories and builds daily accumulators.
// POST { days?: number }
import { adminClient, setting } from '../_shared/supabase.ts';
import { handler, json, requireJobAuth } from '../_shared/http.ts';
import { runJob } from '../_shared/jobs.ts';
import { rewriteExplanation } from '../_shared/explain.ts';
import {
  analyseFootballFixture, analysePointsFixture, analyseEloFixture, templateExplanation, categorise, rankScore, findBin,
  dailyAccumulators, buildTargetAccumulators, type MatchRecord, type H2HResult, type OddsQuote, type FixturePrediction, type CalibrationBin, type AccaLeg, type AccaEvaluation,
} from '../_shared/engine/index.ts';

const CONF_ORDER = ['unrated', 'low', 'medium', 'high'];
const MAX_PER_FIXTURE = 25;

// deno-lint-ignore no-explicit-any
type Db = any;

async function calibrationFor(db: Db, sportKey: string): Promise<{ versionId: string | null; bins: CalibrationBin[] }> {
  const { data: mv } = await db.from('model_versions').select('id').eq('sport_key', sportKey).eq('active', true).order('trained_at', { ascending: false }).limit(1).maybeSingle();
  if (!mv) return { versionId: null, bins: [] };
  const { data: perf } = await db.from('model_performance').select('bins').eq('model_version_id', mv.id).eq('market', 'ALL').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return { versionId: mv.id, bins: perf?.bins ?? [] };
}

Deno.serve(handler(async (req) => {
  await requireJobAuth(req, ['super_admin', 'admin', 'editor']);
  const db = adminClient();
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  const days = Math.min(7, body.days ?? 3);

  const result = await runJob(db, 'generate-predictions', async () => {
    const autoPublish = await setting(db, 'auto_publish', false);
    const minDq = await setting(db, 'min_data_quality', 0.5);
    const minConf = await setting(db, 'min_confidence_to_publish', 'low');
    const llm = await setting(db, 'llm_explanations', { enabled: false });
    const oddsMaxAgeMin = await setting(db, 'odds_stale_after_minutes', 720);
    const stats = { fixtures: 0, analysed: 0, insufficient: 0, predictions: 0, versions: 0 };

    const { data: sports } = await db.from('sports').select('id, key, model_type, has_draw').eq('active', true).neq('model_type', 'none');
    for (const sport of sports ?? []) {
      const { versionId, bins } = await calibrationFor(db, sport.key);
      const { data: fixtures } = await db.from('fixtures')
        .select('id, competition_id, kickoff_at, neutral_venue, weather, home_team_id, away_team_id, home:teams!fixtures_home_team_id_fkey(name), away:teams!fixtures_away_team_id_fkey(name), competitions!inner(active)')
        .eq('sport_id', sport.id).eq('status', 'scheduled').eq('competitions.active', true)
        .gt('kickoff_at', new Date(Date.now() + 15 * 60_000).toISOString())
        .lt('kickoff_at', new Date(Date.now() + days * 86_400_000).toISOString());
      const byComp = new Map<string, Db[]>();
      for (const f of fixtures ?? []) byComp.set(f.competition_id, [...(byComp.get(f.competition_id) ?? []), f]);

      for (const [compId, fxs] of byComp) {
        const { data: hist } = await db.from('match_history').select('kickoff_at, home_team_id, away_team_id, home_score, away_score, home_xg, away_xg, neutral_venue')
          .eq('competition_id', compId).gt('kickoff_at', new Date(Date.now() - 730 * 86_400_000).toISOString()).order('kickoff_at').limit(5000);
        const records: MatchRecord[] = (hist ?? []).map((m: Db) => ({ home: m.home_team_id, away: m.away_team_id, homeGoals: m.home_score, awayGoals: m.away_score, homeXg: m.home_xg, awayXg: m.away_xg, date: m.kickoff_at }));
        const h2h: H2HResult[] = (hist ?? []).map((m: Db) => ({ home: m.home_team_id, away: m.away_team_id, homeScore: m.home_score, awayScore: m.away_score, date: m.kickoff_at, neutral: m.neutral_venue }));

        for (const f of fxs) {
          stats.fixtures++;
          const freshAfter = new Date(Date.now() - oddsMaxAgeMin * 60_000).toISOString();
          const [{ data: odds }, { data: inj }, { data: lu }] = await Promise.all([
            db.from('bookmaker_odds').select('bookmaker_id, market, pick, line, side, odds, provider_updated_at, updated_at').eq('fixture_id', f.id).eq('status', 'open').gt('updated_at', freshAfter),
            db.from('injuries').select('team_id, reason').eq('fixture_id', f.id),
            db.from('lineups').select('team_id, confirmed').eq('fixture_id', f.id),
          ]);
          const quotes: OddsQuote[] = (odds ?? []).map((o: Db) => ({ bookmaker: o.bookmaker_id, market: o.market, pick: o.pick, line: o.line != null ? Number(o.line) : null, side: o.side, odds: Number(o.odds), updatedAt: o.provider_updated_at ?? o.updated_at }));
          const input = {
            fixtureId: f.id, home: f.home_team_id, away: f.away_team_id, kickoff: f.kickoff_at, neutral: f.neutral_venue,
            injuries: inj && inj.length ? { home: inj.filter((i: Db) => i.team_id === f.home_team_id).map((i: Db) => i.reason), away: inj.filter((i: Db) => i.team_id === f.away_team_id).map((i: Db) => i.reason) } : null,
            lineupsConfirmed: (lu ?? []).filter((l: Db) => l.confirmed).length === 2,
            weather: f.weather ? JSON.stringify(f.weather) : null,
          };
          let preds: FixturePrediction[] = [], research: Db = null, dq: Db, expected: Db = null;
          if (sport.model_type === 'goals') {
            const a = analyseFootballFixture(input, records, quotes, { calibration: bins });
            preds = a.predictions; dq = a.dataQuality; expected = a.modelExpectedGoals ? { ...a.modelExpectedGoals, rho: null } : null;
            if (a.research) research = { ...a.research, home: f.home.name, away: f.away.name };
          } else {
            const a = sport.model_type === 'points' ? analysePointsFixture(input, h2h, quotes, { calibration: bins, hasDraw: sport.has_draw }) : analyseEloFixture(input, h2h, quotes, { calibration: bins });
            preds = a.predictions; dq = a.dataQuality; expected = a.model;
          }
          if (!preds.length) { stats.insufficient++; continue; }
          stats.analysed++;
          const name = (s: string) => s.replaceAll(f.home_team_id, f.home.name).replaceAll(f.away_team_id, f.away.name);
          const eligible = preds.filter((p) => p.dataQuality >= minDq && p.selection.market !== 'CS')
            .map((p) => ({ p, score: rankScore({ id: '', market: p.selection.market, probability: p.probability, odds: p.bestOdds?.odds ?? null, dataQuality: p.dataQuality, calibrationReliability: findBin(p.rawProbability, bins) ? 1 : 0, pushProbability: p.outcome.push }) }))
            .sort((a, b) => b.score - a.score).slice(0, MAX_PER_FIXTURE);
          if (!eligible.length) continue;

          const head = eligible[0]!.p;
          const template = research ? templateExplanation(research, name(head.label), head.probability, head.bestOdds?.odds ?? null)
            : `${name(head.label)}: model probability ${(head.probability * 100).toFixed(1)}%${head.bestOdds ? ` against best available odds of ${head.bestOdds.odds.toFixed(2)}` : ' (no bookmaker odds currently available)'}. ${dq.missing.length ? `Not available for this analysis: ${dq.missing.join(', ')}. ` : ''}Predictions are probabilities, not guarantees.`;
          const expl = await rewriteExplanation(template, llm);
          const { data: analysis } = await db.from('prediction_analysis').insert({
            fixture_id: f.id, model_version_id: versionId, research: research ?? {}, data_quality: dq, expected_scores: expected, explanation: expl.text, explanation_source: expl.source,
          }).select('id').single();
          if (!analysis) continue;

          for (const { p, score } of eligible) {
            const s = p.selection;
            const row = {
              fixture_id: f.id, sport_id: sport.id, analysis_id: analysis.id, model_version_id: versionId, market: s.market, pick: s.pick, line: s.line ?? null, side: s.side ?? null,
              label: name(p.label), probability: +p.probability.toFixed(5), raw_probability: +p.rawProbability.toFixed(5), push_probability: +p.outcome.push.toFixed(5),
              fair_odds: +p.fairOdds.toFixed(3), odds_at_publish: p.bestOdds?.odds ?? null, bookmaker_at_publish: p.bestOdds?.bookmaker ?? null,
              expected_value: p.expectedValue != null ? +p.expectedValue.toFixed(5) : null, confidence: p.confidence, data_quality: p.dataQuality, rank_score: +score.toFixed(5),
            };
            const same = (published: boolean) => {
              let q = db.from('predictions').select('id, status, version, probability, odds_at_publish').eq('fixture_id', f.id).eq('market', s.market).eq('pick', s.pick);
              q = s.line != null ? q.eq('line', s.line) : q.is('line', null);
              q = s.side ? q.eq('side', s.side) : q.is('side', null);
              if (published) q = q.eq('status', 'published');
              return q.order('version', { ascending: false }).limit(1).maybeSingle();
            };
            const { data: existing } = await same(false);
            const publishable = autoPublish && CONF_ORDER.indexOf(p.confidence) >= CONF_ORDER.indexOf(minConf);
            if (existing && ['pending_review', 'approved'].includes(existing.status)) {
              const { error } = await db.from('predictions').update(row).eq('id', existing.id);
              if (error) throw error;
            } else if (existing) {
              // Published, rejected or withdrawn: only a material change creates the next version.
              const moved = Math.abs(Number(existing.probability) - row.probability) >= 0.02 || (existing.odds_at_publish ?? null) !== row.odds_at_publish;
              if (!moved) continue;
              // A correction must supersede the version still live, even if a rejected/withdrawn version sits above it.
              const supersedes_id = existing.status === 'published' ? existing.id : (await same(true)).data?.id ?? null;
              const { error } = await db.from('predictions').insert({ ...row, version: existing.version + 1, supersedes_id, status: publishable ? 'published' : 'pending_review' });
              if (error) throw error;
              stats.versions++;
            } else {
              const { error } = await db.from('predictions').insert({ ...row, status: publishable ? 'published' : 'pending_review' });
              if (error) throw error;
            }
            stats.predictions++;
          }
        }
      }
    }

    // Daily categories and accumulators from currently published predictions in the next 36 hours.
    const today = new Date().toISOString().slice(0, 10);
    const { data: live } = await db.from('predictions')
      .select('id, market, pick, line, side, probability, odds_at_publish, data_quality, push_probability, rank_score, label, fixture_id, bookmaker_at_publish, fixtures!inner(competition_id, kickoff_at), sports!inner(key)')
      .eq('status', 'published').gt('fixtures.kickoff_at', new Date().toISOString()).lt('fixtures.kickoff_at', new Date(Date.now() + 36 * 3600_000).toISOString());
    const rankable = (live ?? []).map((p: Db) => ({ id: p.id, market: p.market, probability: Number(p.probability), odds: p.odds_at_publish ? Number(p.odds_at_publish) : null, dataQuality: Number(p.data_quality), calibrationReliability: 1, pushProbability: Number(p.push_probability) }));
    const cats = categorise(rankable, 20);
    await db.from('prediction_selections').delete().eq('selection_date', today);
    const selRows = Object.entries(cats).flatMap(([category, list]) => list.map((p, i) => ({ prediction_id: p.id, category, rank: i + 1, selection_date: today })));
    const top = [...rankable].sort((a, b) => rankScore(b) - rankScore(a)).slice(0, 10).map((p, i) => ({ prediction_id: p.id, category: 'todays_best', rank: i + 1, selection_date: today }));
    if (selRows.length + top.length) await db.from('prediction_selections').insert([...selRows, ...top]);

    const legs: AccaLeg[] = (live ?? []).filter((p: Db) => p.odds_at_publish).map((p: Db) => ({
      id: p.id, fixtureId: p.fixture_id, competitionId: p.fixtures.competition_id, sport: p.sports.key, market: p.market, label: p.label,
      probability: Number(p.probability), odds: Number(p.odds_at_publish), bookmaker: p.bookmaker_at_publish, dataQuality: Number(p.data_quality), kickoff: p.fixtures.kickoff_at,
    }));
    let accas = 0;
    const saveAcca = async (kind: 'daily' | 'target', a: AccaEvaluation, profile: string | null, target: number | null, title: string) => {
      const { data: acc, error } = await db.from('accumulators').insert({
        kind, profile, title, target_odds: target, combined_odds: a.combinedOdds, probability: +a.probability.toFixed(6), independent_probability: +a.independentProbability.toFixed(6),
        expected_value: a.expectedValue != null ? +a.expectedValue.toFixed(5) : null, data_quality: a.dataQuality, correlations: a.correlations, for_date: today, status: 'published',
        research_summary: `${a.legs.length} selections, combined odds ${a.combinedOdds?.toFixed(2)}, estimated probability ${(a.probability * 100).toFixed(1)}% (independent ${(a.independentProbability * 100).toFixed(1)}%). ${a.correlations.length ? `Correlation adjustments applied: ${a.correlations.map((c) => c.reason).join('; ')}.` : 'No correlated legs.'}`,
      }).select('id').single();
      if (error) throw error;
      const { error: legErr } = await db.from('accumulator_selections').insert(a.legs.map((l, i) => {
        const src = (live ?? []).find((p: Db) => p.id === l.id);
        return { accumulator_id: acc.id, prediction_id: l.id, fixture_id: l.fixtureId, market: l.market, pick: src!.pick, line: src!.line, side: src!.side, label: l.label, odds: l.odds, bookmaker_id: src!.bookmaker_at_publish ?? null, probability: l.probability, position: i + 1 };
      }));
      if (legErr) { await db.from('accumulators').delete().eq('id', acc.id); throw legErr; }
      accas++;
    };
    const { count: existingDaily } = await db.from('accumulators').select('id', { count: 'exact', head: true }).eq('kind', 'daily').eq('for_date', today);
    if (!existingDaily) {
      const titles: Record<string, string> = { conservative: 'Conservative Accumulator', balanced: 'Balanced Accumulator', goals: 'Goals Accumulator', mixed_sports: 'Mixed Sports Accumulator', higher_odds: 'Higher Odds Accumulator' };
      for (const [profile, a] of Object.entries(dailyAccumulators(legs))) if (a) await saveAcca('daily', a, profile, null, titles[profile]!);
      for (const target of [2, 3, 5, 10]) {
        const best = buildTargetAccumulators(legs, { target, tolerance: 0.15, minLegProbability: target <= 3 ? 0.6 : 0.45, minDataQuality: 0.5, results: 1 })[0];
        if (best) await saveAcca('target', best, null, target, `${target.toFixed(2)} Odds Accumulator`);
      }
    }
    return { ...stats, categories: selRows.length, accumulators: accas };
  });
  return json(result);
}));
