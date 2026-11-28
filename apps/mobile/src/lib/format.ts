export const pct = (p: number | string | null | undefined, dp = 1) => (p == null ? '—' : `${(Number(p) * 100).toFixed(dp)}%`);
export const odds = (o: number | string | null | undefined) => (o == null ? '—' : Number(o).toFixed(2));
export const ev = (v: number | string | null | undefined) => (v == null ? '—' : `${Number(v) >= 0 ? '+' : ''}${(Number(v) * 100).toFixed(1)}%`);

export function kickoff(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86_400_000);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Today ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} ${time}`;
}

export function ago(iso: string | null | undefined) {
  if (!iso) return 'unknown';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export const CONFIDENCE_LABEL: Record<string, string> = {
  high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence', unrated: 'Unrated (model not yet calibrated)',
};

export const MARKET_LABEL: Record<string, string> = {
  '1X2': 'Match result', DC: 'Double chance', DNB: 'Draw no bet', BTTS: 'Both teams to score', OU: 'Total goals', TEAM_OU: 'Team goals',
  AH: 'Asian handicap', CS: 'Correct score', HT_1X2: 'Half-time result', HT_OU: 'Half-time goals', CORNERS_OU: 'Corners', CARDS_OU: 'Cards',
  PLAYER_ANYTIME: 'Anytime scorer', MATCH_WINNER: 'Winner', SPREAD: 'Spread', TOTAL_POINTS: 'Total points', SET_HANDICAP: 'Set handicap', TOTAL_SETS: 'Total sets',
};
