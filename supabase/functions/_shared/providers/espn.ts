// ESPN public site API (no key, no signup). Fixtures, live scores, results, team statistics, lineups and the
// sportsbook prices ESPN displays (currently DraftKings). ESPN rejects date ranges, so each day is fetched separately.
import type { FixtureStatus, NormBookmakerOdds, NormFixture, NormLineup, NormOddsEvent, NormOddsOutcome, NormTeamStats, OddsProvider, SportsProvider } from './types.ts';
import { ProviderError } from './types.ts';

type Fetcher = (url: string, init?: RequestInit, label?: string) => Promise<Response>;
// deno-lint-ignore no-explicit-any
type Any = any;

export const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';

export function espnStatus(t: { name?: string; state?: string; completed?: boolean } = {}): FixtureStatus {
  const n = t.name ?? '';
  if (/POSTPONED|DELAYED/.test(n)) return 'postponed';
  if (/CANCEL/.test(n)) return 'cancelled';
  if (/ABANDON|FORFEIT/.test(n)) return 'abandoned';
  if (t.state === 'in' || /SUSPENDED/.test(n)) return 'live';
  if (t.state === 'post') return t.completed ? 'finished' : 'postponed';
  return 'scheduled';
}

/** American moneyline ("+240", "-175") to decimal odds; null when missing or invalid. */
export function americanToDecimal(v: unknown): number | null {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/^EVEN$/i, '100'));
  if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
  return +(n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n)).toFixed(3);
}

const int = (v: unknown) => { const n = parseInt(String(v ?? ''), 10); return Number.isFinite(n) ? n : null; };
const num = (v: unknown) => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : null; };
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

function days(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`) && out.length < 400; d = new Date(d.getTime() + 86_400_000)) out.push(ymd(d));
  return out;
}

export function normaliseEspnEvent(league: string, leagueInfo: Any, e: Any): NormFixture | null {
  const c = e.competitions?.[0];
  const home = c?.competitors?.find((x: Any) => x.homeAway === 'home');
  const away = c?.competitors?.find((x: Any) => x.homeAway === 'away');
  if (!c || !home?.team || !away?.team) return null;
  const status = espnStatus(c.status?.type ?? e.status?.type);
  const scored = status === 'live' || status === 'finished';
  // ESPN's score includes extra time; markets settle on 90 minutes, i.e. the first two periods. Scoreboards omit
  // period scores, so an extra-time final gets no score until the results sync reads the summary.
  const extraTime = status === 'finished' && (/AET|PEN|EXTRA|SHOOTOUT/.test(c.status?.type?.name ?? '') || (c.status?.period ?? 0) > 2);
  const regulation = (x: Any) => {
    if (!extraTime) return int(x.score);
    const p = (x.linescores ?? []).slice(0, 2).map((l: Any) => int(l.displayValue ?? l.value));
    return p.length === 2 && p.every((v: number | null) => v != null) ? p[0] + p[1] : null;
  };
  const ht = (x: Any) => (status === 'finished' || (c.status?.period ?? 0) > 1 ? int(x.linescores?.[0]?.displayValue ?? x.linescores?.[0]?.value) : null);
  const team = (x: Any) => ({ providerId: String(x.team.id), name: x.team.displayName ?? x.team.name, logo: x.team.logo ?? x.team.logos?.[0]?.href ?? null });
  return {
    providerId: `${league}:${e.id}`,
    competition: { providerId: league, name: leagueInfo?.name ?? league, country: null, logo: leagueInfo?.logos?.[0]?.href ?? null, season: leagueInfo?.season?.year != null ? String(leagueInfo.season.year) : null },
    home: team(home), away: team(away),
    kickoff: new Date(c.date ?? e.date).toISOString(),
    venue: c.venue?.fullName ?? null,
    status,
    elapsed: status === 'live' ? int(String(c.status?.displayClock ?? '').replace(/'.*/, '')) : null,
    homeScore: scored ? regulation(home) : null, awayScore: scored ? regulation(away) : null,
    htHome: ht(home), htAway: ht(away),
  };
}

/** Prices shown on ESPN for a not-yet-started event. Lines are expressed from the home side's perspective, as the engine expects. */
export function normaliseEspnOdds(league: string, e: Any, fetchedAt: string): NormOddsEvent | null {
  const c = e.competitions?.[0];
  if (c?.status?.type?.state !== 'pre') return null;
  const home = c.competitors?.find((x: Any) => x.homeAway === 'home');
  const away = c.competitors?.find((x: Any) => x.homeAway === 'away');
  const bookmakers: NormBookmakerOdds[] = [];
  for (const o of c.odds ?? []) {
    const name = o?.provider?.name;
    if (!name) continue;
    const out: NormOddsOutcome[] = [];
    const push = (market: string, pick: string, line: number | null, price: unknown) => {
      const odds = americanToDecimal(price);
      if (odds && odds > 1) out.push({ market, pick, line, side: null, odds });
    };
    const px = (s: Any) => s?.close?.odds ?? s?.open?.odds;
    push('1X2', 'home', null, px(o.moneyline?.home) ?? o.homeTeamOdds?.moneyLine);
    push('1X2', 'draw', null, o.drawOdds?.moneyLine);
    push('1X2', 'away', null, px(o.moneyline?.away) ?? o.awayTeamOdds?.moneyLine);
    const totalLine = num(String(o.total?.over?.close?.line ?? '').replace(/^[ou]/, '')) ?? num(o.overUnder);
    if (totalLine != null) {
      push('OU', 'over', totalLine, px(o.total?.over) ?? o.overOdds);
      push('OU', 'under', totalLine, px(o.total?.under) ?? o.underOdds);
    }
    const hl = num(o.pointSpread?.home?.close?.line), al = num(o.pointSpread?.away?.close?.line);
    if (hl != null) push('AH', 'home', hl, px(o.pointSpread.home));
    if (al != null) push('AH', 'away', -al, px(o.pointSpread.away));
    if (out.length) bookmakers.push({ bookmakerKey: String(name).toLowerCase().replace(/[^a-z0-9]+/g, ''), bookmakerName: name, updatedAt: fetchedAt, outcomes: out });
  }
  if (!bookmakers.length || !home?.team || !away?.team) return null;
  return { providerId: `${league}:${e.id}`, sportKey: league, kickoff: new Date(c.date ?? e.date).toISOString(), home: home.team.displayName, away: away.team.displayName, bookmakers };
}

export function normaliseEspnStats(summary: Any): NormTeamStats[] {
  return (summary.boxscore?.teams ?? []).map((t: Any) => {
    const s: Record<string, string> = Object.fromEntries((t.statistics ?? []).map((x: Any) => [x.name, x.displayValue]));
    return {
      teamProviderId: String(t.team.id), xg: null,
      shots: int(s.totalShots), shotsOnTarget: int(s.shotsOnTarget), possession: num(s.possessionPct),
      corners: int(s.wonCorners), yellowCards: int(s.yellowCards), redCards: int(s.redCards), fouls: int(s.foulsCommitted),
      extra: s,
    };
  }).filter((t: NormTeamStats) => t.shots != null || t.possession != null);
}

export function espn(fetcher: Fetcher, leagues: string[] = [], base = ESPN_BASE): SportsProvider & OddsProvider {
  // ESPN's edge returns 403 for Deno's default User-Agent and for ones containing a URL; plain "SifuFinds/1.0" works.
  async function get(path: string, params: Record<string, string> = {}): Promise<Any> {
    const qs = new URLSearchParams(params).toString();
    const res = await fetcher(`${base}${path}${qs ? `?${qs}` : ''}`, { headers: { 'User-Agent': 'SifuFinds/1.0' } }, path);
    if (res.status === 429) throw new ProviderError('espn', 'rate limited');
    if (!res.ok) throw new ProviderError('espn', `HTTP ${res.status} ${path}`);
    return res.json();
  }
  const scoreboard = (league: string, date?: string) => get(`/${league}/scoreboard`, date ? { dates: date } : {});
  const summary = (id: string) => { const [league, event] = id.split(':'); return get(`/${league}/summary`, { event }); };
  const events = (league: string, sb: Any) => (sb.events ?? []).map((e: Any) => normaliseEspnEvent(league, sb.leagues?.[0], e)).filter(Boolean) as NormFixture[];

  return {
    key: 'espn',
    async fixtures({ league, from, to }) {
      const dates = days(from, to);
      if (dates.length <= 7) return (await Promise.all(dates.map((d) => scoreboard(league, d)))).flatMap((sb) => events(league, sb));
      // Long ranges: ESPN accepts a whole month (YYYYMM), which keeps history backfills to a few requests per league.
      const months = [...new Set(dates.map((d) => d.slice(0, 6)))];
      const lo = Date.parse(`${from}T00:00:00Z`), hi = Date.parse(`${to}T23:59:59Z`);
      const all = (await Promise.all(months.map((m) => get(`/${league}/scoreboard`, { dates: m, limit: '1000' })))).flatMap((sb) => events(league, sb));
      return all.filter((f) => { const t = Date.parse(f.kickoff); return t >= lo && t <= hi; });
    },
    async fixturesByIds(ids) {
      const out: NormFixture[] = [];
      for (const id of ids) {
        const s = await summary(id);
        const header = s.header;
        const f = header && normaliseEspnEvent(id.split(':')[0]!, header.league, { ...header, competitions: header.competitions });
        if (f) out.push(f);
      }
      return out;
    },
    async liveFixtures() {
      const out: NormFixture[] = [];
      for (const l of leagues) out.push(...events(l, await scoreboard(l)).filter((f) => f.status === 'live'));
      return out;
    },
    statistics: async (id) => normaliseEspnStats(await summary(id)),
    injuries: () => Promise.resolve([]),
    async lineups(id): Promise<NormLineup[]> {
      const s = await summary(id);
      const player = (p: Any) => ({ id: p.athlete?.id != null ? String(p.athlete.id) : undefined, name: p.athlete?.displayName ?? 'Unknown', pos: p.position?.abbreviation ?? null });
      return (s.rosters ?? []).filter((r: Any) => r.roster?.length).map((r: Any) => ({
        teamProviderId: String(r.team.id), formation: r.formation ?? null,
        starters: r.roster.filter((p: Any) => p.starter).map(player),
        substitutes: r.roster.filter((p: Any) => !p.starter).map(player),
      }));
    },
    async odds(league) {
      const fetchedAt = new Date().toISOString();
      const out: NormOddsEvent[] = [];
      for (let i = 0; i < 4; i++) {
        const sb = await scoreboard(league, ymd(new Date(Date.now() + i * 86_400_000)));
        for (const e of sb.events ?? []) { const ev = normaliseEspnOdds(league, e, fetchedAt); if (ev) out.push(ev); }
      }
      return { events: out, remainingCredits: null };
    },
  };
}
