/** Provider-neutral shapes. Mobile and admin apps only ever see database rows, so providers can be swapped here. */
export type FixtureStatus = 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled' | 'abandoned';

export interface NormTeam { providerId: string; name: string; logo?: string | null; country?: string | null }
export interface NormCompetition { providerId: string; name: string; country?: string | null; logo?: string | null; season?: string | null }
export interface NormFixture {
  providerId: string;
  competition: NormCompetition;
  home: NormTeam; away: NormTeam;
  kickoff: string;
  venue?: string | null;
  status: FixtureStatus;
  elapsed?: number | null;
  homeScore: number | null; awayScore: number | null;
  htHome?: number | null; htAway?: number | null;
}
export interface NormTeamStats {
  teamProviderId: string;
  xg: number | null; shots: number | null; shotsOnTarget: number | null; possession: number | null;
  corners: number | null; yellowCards: number | null; redCards: number | null; fouls: number | null;
  extra: Record<string, unknown>;
}
export interface NormInjury { teamProviderId: string; playerProviderId?: string | null; playerName: string; kind: 'injury' | 'suspension' | 'doubtful' | 'other'; reason?: string | null }
export interface NormLineup { teamProviderId: string; formation: string | null; starters: { id?: string; name: string; pos?: string | null }[]; substitutes: { id?: string; name: string; pos?: string | null }[] }

export interface SportsProvider {
  key: string;
  fixtures(params: { league: string; season: string; from: string; to: string }): Promise<NormFixture[]>;
  fixturesByIds(ids: string[]): Promise<NormFixture[]>;
  liveFixtures(): Promise<NormFixture[]>;
  statistics(fixtureId: string): Promise<NormTeamStats[]>;
  injuries(fixtureId: string): Promise<NormInjury[]>;
  lineups(fixtureId: string): Promise<NormLineup[]>;
}

export interface NormOddsOutcome { market: string; pick: string; line: number | null; side: string | null; odds: number }
export interface NormBookmakerOdds { bookmakerKey: string; bookmakerName: string; updatedAt: string; outcomes: NormOddsOutcome[] }
export interface NormOddsEvent { providerId: string; sportKey: string; kickoff: string; home: string; away: string; bookmakers: NormBookmakerOdds[] }

export interface OddsProvider {
  key: string;
  odds(sportKey: string): Promise<{ events: NormOddsEvent[]; remainingCredits: number | null }>;
}

export class ProviderError extends Error {
  constructor(public provider: string, message: string, public retryable = true) { super(`${provider}: ${message}`); }
}
