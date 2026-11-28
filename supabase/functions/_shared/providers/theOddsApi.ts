import type { NormBookmakerOdds, NormOddsEvent, NormOddsOutcome, OddsProvider } from './types.ts';
import { ProviderError } from './types.ts';

type Fetcher = (url: string, init?: RequestInit, label?: string) => Promise<Response>;

/** Maps The Odds API market keys to engine market keys. Soccer h2h is 3-way (1X2); other sports are moneyline. */
// deno-lint-ignore no-explicit-any
export function normaliseEvent(e: any): NormOddsEvent {
  const soccer = String(e.sport_key).startsWith('soccer');
  const pickFor = (name: string) => (name === e.home_team ? 'home' : name === e.away_team ? 'away' : name === 'Draw' ? 'draw' : null);
  // deno-lint-ignore no-explicit-any
  const bookmakers: NormBookmakerOdds[] = (e.bookmakers ?? []).map((b: any) => {
    const outcomes: NormOddsOutcome[] = [];
    for (const m of b.markets ?? []) {
      for (const o of m.outcomes ?? []) {
        if (!(o.price > 1)) continue;
        if (m.key === 'h2h') {
          const pick = pickFor(o.name);
          if (pick) outcomes.push({ market: soccer ? '1X2' : 'MATCH_WINNER', pick, line: null, side: null, odds: o.price });
        } else if (m.key === 'totals' && o.point != null) {
          outcomes.push({ market: soccer ? 'OU' : 'TOTAL_POINTS', pick: String(o.name).toLowerCase(), line: o.point, side: null, odds: o.price });
        } else if (m.key === 'spreads' && o.point != null) {
          const pick = pickFor(o.name);
          // Engine AH/SPREAD lines are expressed from the home side's perspective.
          if (pick) outcomes.push({ market: soccer ? 'AH' : 'SPREAD', pick, line: pick === 'home' ? o.point : -o.point, side: null, odds: o.price });
        } else if (m.key === 'btts') {
          outcomes.push({ market: 'BTTS', pick: String(o.name).toLowerCase(), line: null, side: null, odds: o.price });
        } else if (m.key === 'draw_no_bet') {
          const pick = pickFor(o.name);
          if (pick) outcomes.push({ market: 'DNB', pick, line: null, side: null, odds: o.price });
        }
      }
    }
    return { bookmakerKey: b.key, bookmakerName: b.title, updatedAt: b.last_update, outcomes };
  });
  return { providerId: e.id, sportKey: e.sport_key, kickoff: e.commence_time, home: e.home_team, away: e.away_team, bookmakers };
}

export function theOddsApi(apiKey: string, fetcher: Fetcher, opts: { regions?: string; markets?: string; base?: string } = {}): OddsProvider {
  const base = opts.base ?? 'https://api.the-odds-api.com/v4';
  return {
    key: 'the_odds_api',
    async odds(sportKey) {
      const params = new URLSearchParams({ apiKey, regions: opts.regions ?? 'uk,eu', markets: opts.markets ?? 'h2h,totals,spreads', oddsFormat: 'decimal', dateFormat: 'iso' });
      const res = await fetcher(`${base}/sports/${encodeURIComponent(sportKey)}/odds?${params}`, {}, `/sports/${sportKey}/odds`);
      if (res.status === 401) throw new ProviderError('the_odds_api', 'invalid key or quota exhausted', false);
      if (res.status === 429) throw new ProviderError('the_odds_api', 'rate limited');
      if (!res.ok) throw new ProviderError('the_odds_api', `HTTP ${res.status}`);
      const remaining = res.headers.get('x-requests-remaining');
      // deno-lint-ignore no-explicit-any
      const events = ((await res.json()) as any[]).map(normaliseEvent);
      return { events, remainingCredits: remaining != null ? Number(remaining) : null };
    },
  };
}
