// Syncs fixtures, live scores, results, statistics and team news from the configured sports provider.
// Uses API-Football when it is enabled and API_FOOTBALL_KEY is set, otherwise the keyless ESPN feed.
// POST { mode: 'upcoming' | 'live' | 'results' | 'team_news' | 'history', days?: number, from?: string, to?: string }
import { adminClient } from '../_shared/supabase.ts';
import { handler, json, providerBase, requireJobAuth, HttpError } from '../_shared/http.ts';
import { loggedFetch, recordProviderError, runJob } from '../_shared/jobs.ts';
import { apiFootball } from '../_shared/providers/apiFootball.ts';
import { ESPN_BASE, espn } from '../_shared/providers/espn.ts';
import type { SportsProvider } from '../_shared/providers/types.ts';

const day = (d: Date) => d.toISOString().slice(0, 10);

Deno.serve(handler(async (req) => {
  await requireJobAuth(req);
  const db = adminClient();
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  const mode: string = body.mode ?? 'upcoming';

  const { data: integs } = await db.from('api_integrations').select('*').in('key', ['api_football', 'espn']).eq('enabled', true);
  const af = integs?.find((i) => i.key === 'api_football');
  const es = integs?.find((i) => i.key === 'espn');
  const key = Deno.env.get('API_FOOTBALL_KEY');
  const usable = new Map<string, SportsProvider>();
  if (af && key) usable.set('api_football', apiFootball(key, loggedFetch(db, 'api_football'), providerBase(af.base_url, ['v3.football.api-sports.io'])));
  if (es) usable.set('espn', espn(loggedFetch(db, 'espn'), (es.config?.leagues ?? []).map((l: { league: string }) => String(l.league)), providerBase(es.base_url, ['site.api.espn.com']) ?? ESPN_BASE));
  const integ = af && key ? af : es;
  if (!integ) {
    await recordProviderError(db, 'espn', 'config', 'no sports provider enabled');
    throw new HttpError(503, 'No sports data provider is enabled');
  }
  const P = integ.key as string;
  const leagues: Array<{ league: string | number; season?: string | number }> = integ.config?.leagues ?? [];
  const provider = usable.get(P)!;

  const result = await runJob(db, `sync-fixtures:${mode}`, async () => {
    let count = 0;
    if (mode === 'upcoming' || mode === 'history') {
      const from = body.from ?? day(new Date(Date.now() - (mode === 'history' ? (P === 'espn' ? 120 : 365) : 1) * 86_400_000));
      const to = body.to ?? day(new Date(Date.now() + (body.days ?? 7) * 86_400_000));
      for (const l of leagues) {
        const rows = await provider.fixtures({ league: String(l.league), season: String(l.season ?? ''), from, to });
        const { data, error } = await db.rpc('ingest_fixtures', { p_provider: P, p_sport: 'football', p_rows: rows });
        if (error) throw error;
        count += data ?? 0;
      }
    } else if (mode === 'live') {
      const leagueIds = new Set(leagues.map((l) => String(l.league)));
      const rows = (await provider.liveFixtures()).filter((f) => leagueIds.size === 0 || leagueIds.has(f.competition.providerId));
      const { data, error } = await db.rpc('ingest_fixtures', { p_provider: P, p_sport: 'football', p_rows: rows });
      if (error) throw error;
      count = data ?? 0;
    } else if (mode === 'results') {
      // Every enabled provider, so fixtures imported before a provider switch still get their results.
      for (const [prov, client] of usable) {
        // Fixtures that should have finished but are not settled here, plus recent finals still missing a score or half-time split.
        const [{ data: open }, { data: partial }] = await Promise.all([
          db.from('fixtures').select('provider_id').eq('provider', prov).in('status', ['scheduled', 'live', 'postponed'])
            .lt('kickoff_at', new Date(Date.now() - 105 * 60_000).toISOString())
            .gt('kickoff_at', new Date(Date.now() - 14 * 86_400_000).toISOString()).limit(200),
          db.from('fixtures').select('provider_id').eq('provider', prov).eq('status', 'finished').or('home_score.is.null,ht_home.is.null')
            .gt('kickoff_at', new Date(Date.now() - 3 * 86_400_000).toISOString()).limit(100),
        ]);
        const ids = [...new Set([...(open ?? []), ...(partial ?? [])].map((f) => f.provider_id as string))];
        if (!ids.length) continue;
        const rows = await client.fixturesByIds(ids);
        const { error } = await db.rpc('ingest_fixtures', { p_provider: prov, p_sport: 'football', p_rows: rows });
        if (error) throw error;
        count += rows.length;
        // Statistics (xG, corners, cards) for newly finished fixtures.
        const finishedIds = rows.filter((r) => r.status === 'finished').map((r) => r.providerId);
        const { data: finished } = await db.from('fixtures').select('id, provider_id').eq('provider', prov).in('provider_id', finishedIds);
        for (const f of finished ?? []) {
          const stats = await client.statistics(f.provider_id);
          if (stats.length) await db.rpc('ingest_team_stats', { p_provider: prov, p_fixture: f.id, p_rows: stats });
        }
      }
    } else if (mode === 'team_news') {
      const { data: soon } = await db.from('fixtures').select('id, provider_id').eq('provider', P).eq('status', 'scheduled')
        .gt('kickoff_at', new Date().toISOString()).lt('kickoff_at', new Date(Date.now() + (body.hours ?? 24) * 3600_000).toISOString()).limit(body.limit ?? 30);
      for (const f of soon ?? []) {
        const [injuries, lineups] = await Promise.all([provider.injuries(f.provider_id), provider.lineups(f.provider_id)]);
        await db.rpc('ingest_team_news', { p_provider: P, p_fixture: f.id, p_injuries: P === 'espn' ? null : injuries, p_lineups: lineups.length ? lineups : null });
        count++;
      }
    } else {
      throw new HttpError(400, `unknown mode ${mode}`);
    }
    return { mode, count };
  });
  return json(result);
}));
