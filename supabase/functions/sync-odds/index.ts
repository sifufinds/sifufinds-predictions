// Pulls bookmaker odds for competitions that have an odds-provider sport key and matches events to fixtures.
// Competition mapping: competitions.provider_refs.the_odds_api = 'soccer_epl' (set in admin).
import { adminClient } from '../_shared/supabase.ts';
import { handler, json, providerBase, requireJobAuth, HttpError } from '../_shared/http.ts';
import { loggedFetch, recordProviderError, runJob } from '../_shared/jobs.ts';
import { theOddsApi } from '../_shared/providers/theOddsApi.ts';
import { matchEvent } from '../_shared/teamMatch.ts';

Deno.serve(handler(async (req) => {
  await requireJobAuth(req);
  const db = adminClient();
  const { data: integ } = await db.from('api_integrations').select('*').eq('key', 'the_odds_api').single();
  const key = Deno.env.get('THE_ODDS_API_KEY');
  if (!integ?.enabled || !key) {
    await recordProviderError(db, 'the_odds_api', 'config', !key ? 'API key not configured' : 'integration disabled');
    throw new HttpError(503, 'The Odds API integration is not configured');
  }
  const provider = theOddsApi(key, loggedFetch(db, 'the_odds_api'), { regions: integ.config?.regions, markets: integ.config?.markets, base: providerBase(integ.base_url, ['api.the-odds-api.com']) });

  const result = await runJob(db, 'sync-odds', async () => {
    const { data: comps } = await db.from('competitions').select('id, provider_refs').eq('active', true).not('provider_refs->>the_odds_api', 'is', null);
    let matched = 0, unmatched = 0, prices = 0, remaining: number | null = null;
    for (const c of comps ?? []) {
      const { data: fx } = await db.from('fixtures')
        .select('id, kickoff_at, home:teams!fixtures_home_team_id_fkey(name, aliases), away:teams!fixtures_away_team_id_fkey(name, aliases)')
        .eq('competition_id', c.id).in('status', ['scheduled', 'live']).gt('kickoff_at', new Date(Date.now() - 3 * 3600_000).toISOString());
      if (!fx?.length) continue;
      // deno-lint-ignore no-explicit-any
      const fixtures = fx.map((f: any) => ({ id: f.id, kickoff: f.kickoff_at, home: f.home.name, away: f.away.name, homeAliases: f.home.aliases, awayAliases: f.away.aliases }));
      const { events, remainingCredits } = await provider.odds(c.provider_refs.the_odds_api);
      remaining = remainingCredits;
      for (const ev of events) {
        const f = matchEvent(ev, fixtures);
        if (!f) { unmatched++; continue; }
        matched++;
        const { data, error } = await db.rpc('ingest_odds', { p_provider: 'the_odds_api', p_fixture: f.id, p_books: ev.bookmakers });
        if (error) throw error;
        prices += data ?? 0;
      }
    }
    if (remaining != null) await db.from('api_integrations').update({ config: { ...integ.config, remaining_credits: remaining } }).eq('key', 'the_odds_api');
    return { matched, unmatched, prices, remaining_credits: remaining };
  });
  return json(result);
}));
