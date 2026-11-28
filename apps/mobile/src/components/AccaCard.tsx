import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { Acca } from '../lib/api';
import { ev, odds, pct } from '../lib/format';
import { colors, space } from '../lib/theme';
import { SettlementBadge, Stat } from './PredictionCard';
import { Card, s } from './ui';

export const PROFILE_LABEL: Record<string, string> = { conservative: 'Conservative', balanced: 'Balanced', goals: 'Goals', mixed_sports: 'Mixed sports', higher_odds: 'Higher odds' };

export function AccaCard({ a }: { a: Acca }) {
  return (
    <Link href={`/accumulator/${a.id}`} asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`${a.title}, ${a.accumulator_selections.length} selections`}>
        <Card>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, flex: 1 }} numberOfLines={1}>{a.title}</Text>
            <SettlementBadge settlement={a.accumulator_results?.settlement} />
          </View>
          <Text style={s.muted}>{a.profile ? PROFILE_LABEL[a.profile] : a.target_odds ? `Target ${odds(a.target_odds)}` : 'Custom'} · {a.accumulator_selections.length} selections</Text>
          {a.accumulator_selections.slice(0, 4).map((l) => <Text key={l.id} style={[s.body, { fontSize: 13, marginTop: 2 }]} numberOfLines={1}>• {l.label} @ {odds(l.odds)}</Text>)}
          <View style={[s.row, { gap: space(4), marginTop: space(2) }]}>
            <Stat label="Combined odds" value={odds(a.combined_odds)} />
            <Stat label="Probability" value={pct(a.probability)} />
            <Stat label="Value" value={ev(a.expected_value)} />
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}
