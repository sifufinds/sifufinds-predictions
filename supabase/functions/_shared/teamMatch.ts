/** Matches team names across providers (e.g. "Manchester United" vs "Man Utd"). */
const STOP = new Set(['fc', 'cf', 'sc', 'afc', 'ac', 'club', 'the', 'de', 'cd', 'sk', 'fk', 'bk', 'if']);
const ALIASES: Record<string, string> = { utd: 'united', man: 'manchester', st: 'saint', wolves: 'wolverhampton', spurs: 'tottenham' };

export function normaliseName(name: string): string {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => ALIASES[w] ?? w).join(' ');
}

function tokens(s: string) { return new Set(normaliseName(s).split(' ').filter(Boolean)); }

export function nameSimilarity(a: string, b: string): number {
  const na = normaliseName(a), nb = normaliseName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const ta = tokens(a), tb = tokens(b);
  const inter = [...ta].filter((t) => tb.has(t)).length;
  return inter / Math.max(ta.size, tb.size);
}

export function sameTeam(a: string, b: string, aliases: string[] = []): boolean {
  return [b, ...aliases].some((n) => nameSimilarity(a, n) >= 0.75);
}

/** Pairs an odds event with a fixture: both teams match and kick-off within 3 hours. */
export function matchEvent<F extends { home: string; away: string; kickoff: string; homeAliases?: string[]; awayAliases?: string[] }>(
  ev: { home: string; away: string; kickoff: string }, fixtures: F[],
): F | null {
  const t = Date.parse(ev.kickoff);
  return fixtures.find((f) => Math.abs(Date.parse(f.kickoff) - t) <= 3 * 3600_000 && sameTeam(ev.home, f.home, f.homeAliases) && sameTeam(ev.away, f.away, f.awayAliases)) ?? null;
}
