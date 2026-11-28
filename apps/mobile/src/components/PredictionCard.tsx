import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { fixtureTitle, type Prediction } from '../lib/api';
import { CONFIDENCE_LABEL, ev, kickoff, odds, pct } from '../lib/format';
import { useSlip } from '../lib/slip';
import { colors, space } from '../lib/theme';
import { Badge, Card, s } from './ui';

const CONF_COLOR: Record<string, string> = { high: colors.green, medium: '#2563eb', low: '#b45309', unrated: colors.muted };
export const SETTLE_COLOR: Record<string, string> = { won: colors.won, lost: colors.lost, void: colors.void, half_won: colors.won, half_lost: colors.lost, push: colors.void };

export function SettlementBadge({ settlement }: { settlement?: string | null }) {
  if (!settlement || settlement === 'unresolved') return null;
  return <Badge label={settlement.replace('_', ' ').toUpperCase()} color={SETTLE_COLOR[settlement] ?? colors.muted} />;
}

export function PredictionCard({ p, showSlip = true }: { p: Prediction; showSlip?: boolean }) {
  const slip = useSlip();
  const f = p.fixtures;
  const inSlip = slip.has(p.id);
  const started = f.status !== 'scheduled';
  return (
    <Link href={`/prediction/${p.id}`} asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`${fixtureTitle(f)}: ${p.label}, probability ${pct(p.probability)}`}>
        <Card>
          <View style={[s.row, { justifyContent: 'space-between', marginBottom: space(1) }]}>
            <Text style={s.muted} numberOfLines={1}>{p.sports.name} · {f.competitions?.name ?? ''}</Text>
            <Text style={s.muted}>{f.status === 'live' ? `LIVE ${f.elapsed_minutes ?? ''}'` : kickoff(f.kickoff_at)}</Text>
          </View>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }} numberOfLines={1}>{fixtureTitle(f)}</Text>
          {f.home_score != null && f.status !== 'scheduled' ? <Text style={s.muted}>Score {f.home_score}–{f.away_score}</Text> : null}
          <View style={[s.row, { justifyContent: 'space-between', marginTop: space(2) }]}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.green, flex: 1 }} numberOfLines={2}>{p.label}</Text>
            <SettlementBadge settlement={p.prediction_results?.settlement} />
          </View>
          <View style={[s.row, { marginTop: space(2), gap: space(4) }]}>
            <Stat label="Probability" value={pct(p.probability)} />
            <Stat label="Fair odds" value={odds(p.fair_odds)} />
            <Stat label="Best odds" value={odds(p.odds_at_publish)} />
            <Stat label="Value" value={ev(p.expected_value)} color={p.expected_value != null && p.expected_value > 0 ? colors.won : undefined} />
          </View>
          <View style={[s.row, { justifyContent: 'space-between', marginTop: space(2) }]}>
            <Badge label={CONFIDENCE_LABEL[p.confidence] ?? p.confidence} color={CONF_COLOR[p.confidence] ?? colors.muted} />
            {showSlip && !started ? (
              <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={inSlip ? 'Remove from accumulator' : 'Add to accumulator'}
                onPress={(e) => { e.preventDefault(); slip.toggle({ predictionId: p.id, fixtureId: p.fixture_id, label: p.label, fixture: fixtureTitle(f), probability: Number(p.probability), odds: p.odds_at_publish }); }}>
                <Text style={{ color: inSlip ? colors.red : colors.green, fontWeight: '700' }}>{inSlip ? '− Remove' : '+ Acca'}</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View>
      <Text style={{ fontSize: 11, color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: 15, fontWeight: '700', color: color ?? colors.text }}>{value}</Text>
    </View>
  );
}
