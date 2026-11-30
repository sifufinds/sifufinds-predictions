// Pulls bookmaker odds for competitions that have an odds-provider key and matches events to fixtures.
// Uses The Odds API when enabled with THE_ODDS_API_KEY (competitions.provider_refs.the_odds_api = 'soccer_epl'),
// otherwise the keyless ESPN feed (competitions.provider_refs.espn = 'eng.1', set automatically by ESPN fixture sync).
import { adminClient } from '../_shared/supabase.ts';
import { handler, json, providerBase, requireJobAuth, HttpError } from '../_shared/http.ts';
import { loggedFetch, recordProviderError, runJob } from '../_shared/jobs.ts';
import { theOddsApi } from '../_shared/providers/theOddsApi.ts';
import { ESPN_BASE, espn } from '../_shared/providers/espn.ts';
import type { OddsProvider } from '../_shared/providers/types.ts';
import { matchEvent } from '../_shared/teamMatch.ts';

Deno.serve(handler(async (req) => {
  await requireJobAuth(req);
  const db = adminClient();
  const { data: integs } = await db.from('api_integrations').select('*').in('key', ['the_odds_api', 'espn']).eq('enabled', true);
  const toa = integs?.find((i) => i.key === 'the_odds_api');
  const key = Deno.env.get('THE_ODDS_API_KEY');
  const integ = toa && key ? toa : integs?.find((i) => i.key === 'espn');
  if (!integ) {
    await recordProviderError(db, 'espn', 'config', 'no odds provider enabled');
    throw new HttpError(503, 'No odds provider is enabled');
  }
  const P = integ.key as string;
  const provider: OddsProvider = P === 'the_odds_api'
    ? theOddsApi(key!, loggedFetch(db, P), { regions: integ.config?.regions, markets: integ.config?.markets, base: providerBase(integ.base_url, ['api.the-odds-api.com']) })
    : espn(loggedFetch(db, P), [], providerBase(integ.base_url, ['site.api.espn.com']) ?? ESPN_BASE);

  const result = await runJob(db, 'sync-odds', async () => {
    const { data: comps } = await db.from('competitions').select('id, provider_refs').eq('active', true).not(`provider_refs->>${P}`, 'is', null);
    let matched = 0, unmatched = 0, prices = 0, remaining: number | null = null;
    for (const c of comps ?? []) {
      const { data: fx } = await db.from('fixtures')
        .select('id, provider, provider_id, kickoff_at, home:teams!fixtures_home_team_id_fkey(name, aliases), away:teams!fixtures_away_team_id_fkey(name, aliases)')
        .eq('competition_id', c.id).in('status', ['scheduled', 'live']).gt('kickoff_at', new Date(Date.now() - 3 * 3600_000).toISOString());
      if (!fx?.length) continue;
      // deno-lint-ignore no-explicit-any
      const fixtures = fx.map((f: any) => ({ id: f.id, providerKey: f.provider === P ? f.provider_id : null, kickoff: f.kickoff_at, home: f.home.name, away: f.away.name, homeAliases: f.home.aliases, awayAliases: f.away.aliases }));
      const { events, remainingCredits } = await provider.odds(c.provider_refs[P]);
      remaining = remainingCredits;
      for (const ev of events) {
        const f = fixtures.find((x) => x.providerKey === ev.providerId) ?? matchEvent(ev, fixtures);
        if (!f) { unmatched++; continue; }
        matched++;
        const { data, error } = await db.rpc('ingest_odds', { p_provider: P, p_fixture: f.id, p_books: ev.bookmakers });
        if (error) throw error;
        prices += data ?? 0;
      }
    }
    if (remaining != null) await db.from('api_integrations').update({ config: { ...integ.config, remaining_credits: remaining } }).eq('key', P);
    return { matched, unmatched, prices, remaining_credits: remaining };
  });
  return json(result);
}));
