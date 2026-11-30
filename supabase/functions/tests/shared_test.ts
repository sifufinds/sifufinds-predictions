import { assert, assertEquals } from 'jsr:@std/assert@1';
import { normaliseFixture, mapStatus } from '../_shared/providers/apiFootball.ts';
import { normaliseEvent } from '../_shared/providers/theOddsApi.ts';
import { matchEvent, sameTeam } from '../_shared/teamMatch.ts';
import { inQuietHours } from '../_shared/notify.ts';

Deno.test('API-Football status mapping', () => {
  assertEquals(mapStatus('FT'), 'finished');
  assertEquals(mapStatus('2H'), 'live');
  assertEquals(mapStatus('PST'), 'postponed');
});

Deno.test('API-Football fixture normalisation keeps only provider data', () => {
  const f = normaliseFixture({
    fixture: { id: 99, date: '2026-12-01T20:00:00+00:00', venue: { name: 'Anfield' }, status: { short: 'FT', elapsed: 90 } },
    league: { id: 39, name: 'Premier League', country: 'England', season: 2026, logo: 'x' },
    teams: { home: { id: 40, name: 'Liverpool', logo: 'l' }, away: { id: 50, name: 'Manchester City', logo: 'm' } },
    goals: { home: 2, away: 1 }, score: { halftime: { home: 1, away: 0 } },
  });
  assertEquals(f.providerId, '99');
  assertEquals(f.status, 'finished');
  assertEquals([f.homeScore, f.awayScore, f.htHome, f.htAway], [2, 1, 1, 0]);
  assertEquals(f.home.name, 'Liverpool');
});

Deno.test('The Odds API normalisation maps markets and drops invalid prices', () => {
  const e = normaliseEvent({
    id: 'e1', sport_key: 'soccer_epl', commence_time: '2026-12-01T20:00:00Z', home_team: 'Liverpool', away_team: 'Manchester City',
    bookmakers: [{ key: 'bet365', title: 'Bet365', last_update: '2026-12-01T10:00:00Z', markets: [
      { key: 'h2h', outcomes: [{ name: 'Liverpool', price: 2.1 }, { name: 'Draw', price: 3.4 }, { name: 'Manchester City', price: 1 }] },
      { key: 'totals', outcomes: [{ name: 'Over', price: 1.8, point: 2.5 }, { name: 'Under', price: 2.0, point: 2.5 }] },
      { key: 'spreads', outcomes: [{ name: 'Manchester City', price: 1.9, point: -0.5 }] },
    ] }],
  });
  const o = e.bookmakers[0]!.outcomes;
  assert(o.some((x) => x.market === '1X2' && x.pick === 'home' && x.odds === 2.1));
  assert(!o.some((x) => x.market === '1X2' && x.pick === 'away'), 'price of 1.00 is rejected');
  assert(o.some((x) => x.market === 'OU' && x.pick === 'over' && x.line === 2.5));
  assert(o.some((x) => x.market === 'AH' && x.pick === 'away' && x.line === 0.5), 'spread expressed from home perspective');
});

Deno.test('team matching handles common aliases and kickoff tolerance', () => {
  assert(sameTeam('Man Utd', 'Manchester United'));
  assert(sameTeam('Wolves', 'Wolverhampton Wanderers'));
  assert(!sameTeam('Manchester City', 'Manchester United'));
  const fx = [{ id: 'a', home: 'Tottenham Hotspur', away: 'Arsenal', kickoff: '2026-12-01T20:00:00Z' }];
  assertEquals(matchEvent({ home: 'Spurs', away: 'Arsenal', kickoff: '2026-12-01T19:45:00Z' }, fx)?.id, 'a');
  assertEquals(matchEvent({ home: 'Spurs', away: 'Arsenal', kickoff: '2026-12-02T20:00:00Z' }, fx), null);
});

Deno.test('quiet hours respect timezone and overnight windows', () => {
  const t = new Date('2026-12-01T23:30:00Z');
  assert(inQuietHours(t, 'UTC', '22:00', '07:00'));
  assert(!inQuietHours(t, 'Asia/Tokyo', '22:00', '07:00')); // 08:30 in Tokyo
  assert(!inQuietHours(t, 'UTC', null, null));
});

Deno.test('ESPN status, odds conversion and event normalisation', async () => {
  const { americanToDecimal, espnStatus, normaliseEspnEvent, normaliseEspnOdds, normaliseEspnStats } = await import('../_shared/providers/espn.ts');
  assertEquals(espnStatus({ name: 'STATUS_FULL_TIME', state: 'post', completed: true }), 'finished');
  assertEquals(espnStatus({ name: 'STATUS_POSTPONED', state: 'post' }), 'postponed');
  assertEquals(espnStatus({ name: 'STATUS_FIRST_HALF', state: 'in' }), 'live');
  assertEquals(americanToDecimal('+240'), 3.4);
  assertEquals(americanToDecimal(-200), 1.5);
  assertEquals(americanToDecimal('EVEN'), 2);
  assertEquals(americanToDecimal(''), null);
  assertEquals(americanToDecimal('+50'), null);
  const comp = (state: string, odds: unknown[] = []) => ({
    date: '2026-11-29T14:00Z', status: { type: { state, name: 'STATUS_SCHEDULED' } }, venue: { fullName: 'Anfield' },
    competitors: [
      { homeAway: 'home', score: '0', team: { id: '364', displayName: 'Liverpool', logo: 'l.png' } },
      { homeAway: 'away', score: '0', team: { id: '359', displayName: 'Arsenal', logo: 'a.png' } },
    ], odds,
  });
  const f = normaliseEspnEvent('eng.1', { name: 'English Premier League' }, { id: '1', competitions: [comp('pre')] })!;
  assertEquals([f.providerId, f.status, f.homeScore, f.home.name, f.venue], ['eng.1:1', 'scheduled', null, 'Liverpool', 'Anfield']);
  const odds = [{
    provider: { name: 'DraftKings' }, drawOdds: { moneyLine: 250 },
    moneyline: { home: { close: { odds: '+120' } }, away: { close: { odds: '+200' } } },
    total: { over: { close: { line: 'o2.5', odds: '-120' } }, under: { close: { line: 'u2.5', odds: '+100' } } },
    pointSpread: { home: { close: { line: '-0.5', odds: '+120' } }, away: { close: { line: '+0.5', odds: '-150' } } },
  }];
  const ev = normaliseEspnOdds('eng.1', { id: '1', competitions: [comp('pre', [null, ...odds])] }, '2026-11-28T00:00:00Z')!;
  assertEquals(ev.bookmakers[0]!.bookmakerKey, 'draftkings');
  assertEquals(ev.bookmakers[0]!.outcomes.map((o) => `${o.market}:${o.pick}:${o.line}:${o.odds}`),
    ['1X2:home:null:2.2', '1X2:draw:null:3.5', '1X2:away:null:3', 'OU:over:2.5:1.833', 'OU:under:2.5:2', 'AH:home:-0.5:2.2', 'AH:away:-0.5:1.667']);
  assertEquals(normaliseEspnOdds('eng.1', { id: '1', competitions: [comp('in', odds)] }, ''), null, 'no prices once the match has started');
  assertEquals(normaliseEspnOdds('eng.1', { id: '1', competitions: [comp('pre', [])] }, ''), null);
  const st = normaliseEspnStats({ boxscore: { teams: [{ team: { id: '364' }, statistics: [{ name: 'totalShots', displayValue: '12' }, { name: 'possessionPct', displayValue: '58.2' }] }] } });
  assertEquals([st[0]!.shots, st[0]!.possession, st[0]!.xg], [12, 58.2, null]);
});

Deno.test('ESPN extra-time finals settle on the 90-minute score', async () => {
  const { normaliseEspnEvent } = await import('../_shared/providers/espn.ts');
  const ev = (linescores?: unknown[]) => ({ id: '9', competitions: [{ date: '2026-11-29T14:00Z', status: { period: 4, type: { state: 'post', completed: true, name: 'STATUS_FINAL_AET' } },
    competitors: [
      { homeAway: 'home', score: '3', linescores: linescores && [{ displayValue: '1' }, { displayValue: '0' }, { displayValue: '2' }], team: { id: '1', displayName: 'A' } },
      { homeAway: 'away', score: '1', linescores: linescores && [{ displayValue: '0' }, { displayValue: '1' }, { displayValue: '0' }], team: { id: '2', displayName: 'B' } },
    ] }] });
  const withPeriods = normaliseEspnEvent('uefa.champions', {}, ev([1]))!;
  assertEquals([withPeriods.homeScore, withPeriods.awayScore, withPeriods.htHome, withPeriods.htAway], [1, 1, 1, 0]);
  const scoreboard = normaliseEspnEvent('uefa.champions', {}, ev())!;
  assertEquals([scoreboard.status, scoreboard.homeScore, scoreboard.awayScore], ['finished', null, null]);
});

