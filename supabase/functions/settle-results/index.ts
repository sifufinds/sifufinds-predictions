// Settles published predictions and accumulators against verified final results stored from the sports provider.
import { adminClient } from '../_shared/supabase.ts';
import { handler, json, requireJobAuth } from '../_shared/http.ts';
import { runJob } from '../_shared/jobs.ts';
import { settleSelection, type EventResult, type MarketKey, type Settlement } from '../_shared/engine/index.ts';

// deno-lint-ignore no-explicit-any
type Row = any;

Deno.serve(handler(async (req) => {
  await requireJobAuth(req);
  const db = adminClient();
  const result = await runJob(db, 'settle-results', async () => {
    const { data: preds } = await db.from('predictions')
      .select('id, fixture_id, market, pick, line, side, fixtures!inner(id, status, home_team_id, away_team_id, home_score, away_score, ht_home, ht_away), prediction_results(prediction_id)')
      .in('status', ['published', 'superseded']).not('published_at', 'is', null).is('prediction_results', null)
      .in('fixtures.status', ['finished', 'cancelled', 'abandoned']).order('published_at').limit(2000);
    const none = (x: unknown) => x == null || (Array.isArray(x) && x.length === 0);
    const pending: Row[] = ((preds ?? []) as Row[]).filter((p) => none(p.prediction_results));
    const fixtureIds = [...new Set(pending.map((p: Row) => p.fixture_id))];
    const { data: stats } = fixtureIds.length ? await db.from('team_statistics').select('fixture_id, corners, yellow_cards, red_cards').in('fixture_id', fixtureIds) : { data: [] };
    const agg = new Map<string, { corners: number | null; cards: number | null }>();
    for (const id of fixtureIds) {
      const s = (stats ?? []).filter((r: Row) => r.fixture_id === id);
      const sum = (f: (r: Row) => number | null | undefined) => (s.length === 2 && s.every((r: Row) => f(r) != null) ? s.reduce((t: number, r: Row) => t + Number(f(r)), 0) : null);
      agg.set(id as string, { corners: sum((r) => r.corners), cards: sum((r) => (r.yellow_cards != null ? Number(r.yellow_cards) + Number(r.red_cards ?? 0) : null)) });
    }
    const counts: Record<Settlement, number> = { won: 0, lost: 0, void: 0, unresolved: 0 };
    const rows = [];
    for (const p of pending) {
      const f = p.fixtures;
      if (f.status === 'finished' && (f.home_score == null || f.away_score == null)) continue;
      const r: EventResult = { status: f.status, homeScore: f.home_score ?? 0, awayScore: f.away_score ?? 0, htHome: f.ht_home, htAway: f.ht_away, ...agg.get(p.fixture_id) };
      const s = settleSelection({ market: p.market as MarketKey, pick: p.pick, line: p.line != null ? Number(p.line) : undefined, side: p.side ?? undefined }, r);
      if (s === 'unresolved') { counts.unresolved++; continue; }
      counts[s]++;
      rows.push({ prediction_id: p.id, settlement: s, result_source: 'api_football', notes: f.status !== 'finished' ? `fixture ${f.status}` : null });
    }
    if (rows.length) {
      const { error } = await db.from('prediction_results').upsert(rows, { onConflict: 'prediction_id', ignoreDuplicates: true });
      if (error) throw error;
    }

    // Accumulators: settle once every leg has a result.
    const { data: accas } = await db.from('accumulators').select('id, accumulator_selections(prediction_id, odds), accumulator_results(accumulator_id)').eq('status', 'published').is('accumulator_results', null).order('created_at').limit(500);
    let accasSettled = 0;
    for (const a of accas ?? []) {
      if (!none(a.accumulator_results)) continue;
      const ids = a.accumulator_selections.map((s: Row) => s.prediction_id).filter(Boolean);
      if (!ids.length || ids.length !== a.accumulator_selections.length) continue;
      const { data: res } = await db.from('prediction_results').select('prediction_id, settlement').in('prediction_id', ids);
      if ((res ?? []).length !== ids.length) continue;
      const by = new Map((res ?? []).map((r: Row) => [r.prediction_id, r.settlement]));
      const lost = [...by.values()].includes('lost');
      const won = a.accumulator_selections.filter((s: Row) => by.get(s.prediction_id) === 'won');
      const settlement = lost ? 'lost' : won.length ? 'won' : 'void';
      const settledOdds = settlement === 'won' ? won.reduce((t: number, s: Row) => t * Number(s.odds), 1) : null;
      await db.from('accumulator_results').insert({ accumulator_id: a.id, settlement, legs_won: won.length, settled_odds: settledOdds ? +settledOdds.toFixed(3) : null });
      accasSettled++;
    }
    return { ...counts, accumulators: accasSettled };
  });
  return json(result);
}));
