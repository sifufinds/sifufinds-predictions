// Custom accumulator builder for verified users. Uses current open bookmaker prices, compares bookmakers,
// applies correlation rules and optionally saves the slip.
// POST { prediction_ids: string[], save?: boolean, title?: string }
import { adminClient } from '../_shared/supabase.ts';
import { handler, json, requireVerifiedUser, HttpError } from '../_shared/http.ts';
import { evaluateAccumulator, CorrelatedSelectionError, type AccaLeg } from '../_shared/engine/index.ts';

// deno-lint-ignore no-explicit-any
type Row = any;

Deno.serve(handler(async (req) => {
  const user = await requireVerifiedUser(req);
  const body = await req.json().catch(() => ({}));
  const raw: unknown = body?.prediction_ids;
  if (!Array.isArray(raw) || raw.length > 50 || !raw.every((id) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
    throw new HttpError(400, 'prediction_ids must be a list of prediction ids');
  }
  const ids: string[] = [...new Set<string>(raw)];
  if (ids.length < 2 || ids.length > 12) throw new HttpError(400, 'Select between 2 and 12 predictions');
  const db = adminClient();

  const { data: preds } = await db.from('predictions')
    .select('id, fixture_id, market, pick, line, side, label, probability, data_quality, sports!inner(key), fixtures!inner(competition_id, kickoff_at, status)')
    .in('id', ids).eq('status', 'published');
  if ((preds ?? []).length !== ids.length) throw new HttpError(400, 'Some selections are no longer available');
  if (preds!.some((p: Row) => p.fixtures.status !== 'scheduled' || Date.parse(p.fixtures.kickoff_at) <= Date.now())) throw new HttpError(400, 'Some events have already started');

  const { data: country } = await db.from('user_profiles').select('country_code').eq('user_id', user.id).single();
  const { data: books } = await db.rpc('bookmakers_for_country', { p_country: country?.country_code });
  const allowed = new Set((books ?? []).map((b: Row) => b.id));
  const { data: odds } = await db.from('bookmaker_odds').select('fixture_id, bookmaker_id, market, pick, line, side, odds, updated_at')
    .in('fixture_id', preds!.map((p: Row) => p.fixture_id)).eq('status', 'open');

  const priceFor = (p: Row, bookmaker?: string) => (odds ?? []).filter((o: Row) =>
    o.fixture_id === p.fixture_id && o.market === p.market && o.pick === p.pick && (o.line == null ? p.line == null : Number(o.line) === Number(p.line)) && (o.side ?? null) === (p.side ?? null)
    && allowed.has(o.bookmaker_id) && (!bookmaker || o.bookmaker_id === bookmaker));

  const legs: AccaLeg[] = preds!.map((p: Row) => {
    const best = priceFor(p).sort((a: Row, b: Row) => b.odds - a.odds)[0];
    return { id: p.id, fixtureId: p.fixture_id, competitionId: p.fixtures.competition_id, sport: p.sports.key, market: p.market, label: p.label,
      probability: Number(p.probability), odds: best ? Number(best.odds) : null, bookmaker: best?.bookmaker_id ?? null, dataQuality: Number(p.data_quality), kickoff: p.fixtures.kickoff_at };
  });
  let evaluation;
  try { evaluation = evaluateAccumulator(legs); } catch (e) {
    if (e instanceof CorrelatedSelectionError) throw new HttpError(400, e.message);
    throw e;
  }
  const comparison = (books ?? []).map((b: Row) => {
    const prices = preds!.map((p: Row) => priceFor(p, b.id)[0]?.odds);
    return prices.every((x) => x) ? { bookmaker_id: b.id, name: b.name, logo_url: b.logo_url, combined_odds: +prices.reduce((t: number, x: number) => t * Number(x), 1).toFixed(2) } : null;
  }).filter(Boolean).sort((a: Row, b: Row) => b.combined_odds - a.combined_odds);

  let saved: string | null = null;
  if (body.save) {
    const { data: acc, error } = await db.from('accumulators').insert({
      kind: 'custom', owner_user_id: user.id, title: String(body.title ?? 'My accumulator').slice(0, 80), combined_odds: evaluation.combinedOdds,
      probability: +evaluation.probability.toFixed(6), independent_probability: +evaluation.independentProbability.toFixed(6),
      expected_value: evaluation.expectedValue != null ? +evaluation.expectedValue.toFixed(5) : null, data_quality: evaluation.dataQuality, correlations: evaluation.correlations, status: 'published',
    }).select('id').single();
    if (error) throw error;
    const { error: legErr } = await db.from('accumulator_selections').insert(legs.map((l, i) => {
      const p = preds!.find((x: Row) => x.id === l.id);
      return { accumulator_id: acc.id, prediction_id: l.id, fixture_id: l.fixtureId, market: l.market, pick: p!.pick, line: p!.line, side: p!.side, label: l.label, odds: l.odds, bookmaker_id: l.bookmaker, probability: l.probability, position: i + 1 };
    }));
    if (legErr) { await db.from('accumulators').delete().eq('id', acc.id); throw legErr; }
    saved = acc.id;
  }
  return json({ evaluation, legs, comparison, saved_id: saved, odds_note: 'Prices are the latest received from bookmakers via our odds provider and may be delayed.' });
}));
