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
