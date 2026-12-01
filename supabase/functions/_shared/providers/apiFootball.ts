import type { FixtureStatus, NormFixture, NormInjury, NormLineup, NormTeamStats, SportsProvider } from './types.ts';
import { ProviderError } from './types.ts';

type Fetcher = (url: string, init?: RequestInit, label?: string) => Promise<Response>;

const STATUS: Record<string, FixtureStatus> = {
  TBD: 'scheduled', NS: 'scheduled',
  '1H': 'live', HT: 'live', '2H': 'live', ET: 'live', BT: 'live', P: 'live', SUSP: 'live', INT: 'live', LIVE: 'live',
  FT: 'finished', AET: 'finished', PEN: 'finished', AWD: 'finished', WO: 'finished',
  PST: 'postponed', CANC: 'cancelled', ABD: 'abandoned',
};

export const mapStatus = (short: string): FixtureStatus => STATUS[short] ?? 'scheduled';

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace('%', ''));
  return Number.isFinite(n) ? n : null;
};

// deno-lint-ignore no-explicit-any
export function normaliseFixture(r: any): NormFixture {
  return {
    providerId: String(r.fixture.id),
    competition: { providerId: String(r.league.id), name: r.league.name, country: r.league.country ?? null, logo: r.league.logo ?? null, season: r.league.season != null ? String(r.league.season) : null },
    home: { providerId: String(r.teams.home.id), name: r.teams.home.name, logo: r.teams.home.logo ?? null },
    away: { providerId: String(r.teams.away.id), name: r.teams.away.name, logo: r.teams.away.logo ?? null },
    kickoff: new Date(r.fixture.date).toISOString(),
    venue: r.fixture.venue?.name ?? null,
    status: mapStatus(r.fixture.status?.short ?? 'NS'),
    elapsed: r.fixture.status?.elapsed ?? null,
    homeScore: r.goals?.home ?? null, awayScore: r.goals?.away ?? null,
    htHome: r.score?.halftime?.home ?? null, htAway: r.score?.halftime?.away ?? null,
  };
}

// deno-lint-ignore no-explicit-any
export function normaliseStats(rows: any[]): NormTeamStats[] {
  return rows.map((r) => {
    const s: Record<string, unknown> = Object.fromEntries((r.statistics ?? []).map((x: { type: string; value: unknown }) => [x.type, x.value]));
    return {
      teamProviderId: String(r.team.id),
      xg: num(s['expected_goals']), shots: num(s['Total Shots']), shotsOnTarget: num(s['Shots on Goal']), possession: num(s['Ball Possession']),
      corners: num(s['Corner Kicks']), yellowCards: num(s['Yellow Cards']), redCards: num(s['Red Cards']), fouls: num(s['Fouls']),
      extra: s,
    };
  });
}

export function apiFootball(apiKey: string, fetcher: Fetcher, base = 'https://v3.football.api-sports.io'): SportsProvider {
  // deno-lint-ignore no-explicit-any
  async function get(path: string, params: Record<string, string>): Promise<any[]> {
    const url = `${base}${path}?${new URLSearchParams(params)}`;
    const res = await fetcher(url, { headers: { 'x-apisports-key': apiKey } }, path);
    if (res.status === 429) throw new ProviderError('api_football', 'rate limited');
    if (!res.ok) throw new ProviderError('api_football', `HTTP ${res.status}`);
    const body = await res.json();
    const errors = body.errors && (Array.isArray(body.errors) ? body.errors : Object.values(body.errors));
    if (errors && errors.length) throw new ProviderError('api_football', JSON.stringify(body.errors), false);
    return body.response ?? [];
  }
  return {
    key: 'api_football',
    fixtures: async ({ league, season, from, to }) => (await get('/fixtures', { league, season, from, to })).map(normaliseFixture),
    fixturesByIds: async (ids) => {
      const out: NormFixture[] = [];
      for (let i = 0; i < ids.length; i += 20) out.push(...(await get('/fixtures', { ids: ids.slice(i, i + 20).join('-') })).map(normaliseFixture));
      return out;
    },
    liveFixtures: async () => (await get('/fixtures', { live: 'all' })).map(normaliseFixture),
    statistics: async (id) => normaliseStats(await get('/fixtures/statistics', { fixture: id })),
    injuries: async (id): Promise<NormInjury[]> => (await get('/injuries', { fixture: id })).map((r) => ({
      teamProviderId: String(r.team.id), playerProviderId: r.player?.id != null ? String(r.player.id) : null, playerName: r.player?.name ?? 'Unknown',
      kind: /suspend|card/i.test(r.player?.reason ?? '') ? 'suspension' : /question|doubt/i.test(r.player?.type ?? '') ? 'doubtful' : 'injury',
      reason: r.player?.reason ?? null,
    })),
    lineups: async (id): Promise<NormLineup[]> => (await get('/fixtures/lineups', { fixture: id })).map((r) => ({
      teamProviderId: String(r.team.id), formation: r.formation ?? null,
      // deno-lint-ignore no-explicit-any
      starters: (r.startXI ?? []).map((p: any) => ({ id: p.player?.id != null ? String(p.player.id) : undefined, name: p.player?.name, pos: p.player?.pos ?? null })),
      // deno-lint-ignore no-explicit-any
      substitutes: (r.substitutes ?? []).map((p: any) => ({ id: p.player?.id != null ? String(p.player.id) : undefined, name: p.player?.name, pos: p.player?.pos ?? null })),
    })),
  };
}
