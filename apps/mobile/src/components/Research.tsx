import { Text, View } from 'react-native';
import { colors, space } from '../lib/theme';
import { pct } from '../lib/format';
import { Card, s } from './ui';

interface Form { played: number; form: string; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number; xgFor: number | null; xgAgainst: number | null; cleanSheets: number; bttsRate: number; over25Rate: number }
interface H2H { played: number; aWins: number; draws: number; bWins: number; avgGoals: number | null }
export interface ResearchFacts {
  home: string; away: string; homeForm?: Record<string, Form>; awayForm?: Record<string, Form>; homeAtHome?: Form; awayAway?: Form; h2h?: H2H | null;
  restDays?: { home: number | null; away: number | null }; congestion?: { home: number; away: number }; expectedGoals?: { home: number; away: number };
  injuries?: { home: string[]; away: string[] } | null; lineupsConfirmed?: boolean; weather?: string | null; unavailable?: string[];
}

const Unavailable = ({ what }: { what: string }) => <Text style={[s.muted, { fontStyle: 'italic' }]}>{what}: data unavailable</Text>;

function FormRow({ label, f }: { label: string; f?: Form }) {
  if (!f || !f.played) return <Unavailable what={label} />;
  const n = f.played;
  return (
    <View style={{ marginBottom: space(2) }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={{ fontWeight: '700' }}>{label}</Text>
        <Text style={{ letterSpacing: 2, fontWeight: '800', color: colors.green }} accessibilityLabel={`Form ${f.form}`}>{f.form}</Text>
      </View>
      <Text style={s.muted}>
        W{f.wins} D{f.draws} L{f.losses} · goals {(f.goalsFor / n).toFixed(2)}–{(f.goalsAgainst / n).toFixed(2)} per game
        {f.xgFor != null && f.xgAgainst != null ? ` · xG ${f.xgFor.toFixed(2)} / xGA ${f.xgAgainst.toFixed(2)}` : ' · xG unavailable'}
        {` · clean sheets ${f.cleanSheets} · BTTS ${pct(f.bttsRate, 0)} · over 2.5 ${pct(f.over25Rate, 0)}`}
      </Text>
    </View>
  );
}

export function Research({ r, generatedAt }: { r: ResearchFacts; generatedAt: string }) {
  return (
    <Card>
      <Text style={{ fontSize: 17, fontWeight: '800', marginBottom: space(2) }}>Research</Text>
      <Text style={[s.muted, { marginBottom: space(3) }]}>Verified data from our statistics provider as of {new Date(generatedAt).toLocaleString()}.</Text>
      <Text style={{ fontWeight: '800', color: colors.text, marginBottom: space(1) }}>{r.home}</Text>
      <FormRow label="Last 5" f={r.homeForm?.last5} />
      <FormRow label="Last 10" f={r.homeForm?.last10} />
      <FormRow label="At home" f={r.homeAtHome} />
      <Text style={{ fontWeight: '800', color: colors.text, marginVertical: space(1) }}>{r.away}</Text>
      <FormRow label="Last 5" f={r.awayForm?.last5} />
      <FormRow label="Last 10" f={r.awayForm?.last10} />
      <FormRow label="Away" f={r.awayAway} />
      <Text style={{ fontWeight: '800', marginTop: space(2) }}>Head-to-head</Text>
      {r.h2h?.played ? <Text style={s.body}>{r.h2h.played} meetings: {r.home} {r.h2h.aWins}, draws {r.h2h.draws}, {r.away} {r.h2h.bWins}{r.h2h.avgGoals != null ? ` · avg ${r.h2h.avgGoals.toFixed(2)} goals` : ''}</Text> : <Unavailable what="Head-to-head" />}
      <Text style={{ fontWeight: '800', marginTop: space(2) }}>Schedule</Text>
      {r.restDays ? <Text style={s.body}>Rest days: {r.restDays.home ?? '?'} vs {r.restDays.away ?? '?'} · matches in last 14 days: {r.congestion?.home ?? '?'} vs {r.congestion?.away ?? '?'}</Text> : <Unavailable what="Schedule" />}
      {r.expectedGoals ? <Text style={[s.body, { marginTop: space(2) }]}>Model expected goals: {r.expectedGoals.home.toFixed(2)} – {r.expectedGoals.away.toFixed(2)}</Text> : null}
      <Text style={{ fontWeight: '800', marginTop: space(2) }}>Team news</Text>
      {r.injuries ? (
        <Text style={s.body}>{r.home}: {r.injuries.home.length ? r.injuries.home.join(', ') : 'no reported absences'}{'\n'}{r.away}: {r.injuries.away.length ? r.injuries.away.join(', ') : 'no reported absences'}</Text>
      ) : <Unavailable what="Injuries & suspensions" />}
      <Text style={s.muted}>{r.lineupsConfirmed ? 'Line-ups confirmed.' : 'Line-ups not yet confirmed — uncertain.'}</Text>
      {r.weather ? <Text style={s.muted}>Weather: {r.weather}</Text> : null}
      {r.unavailable?.length ? <Text style={[s.muted, { marginTop: space(2) }]}>Not available for this match: {r.unavailable.join(', ')}.</Text> : null}
    </Card>
  );
}
