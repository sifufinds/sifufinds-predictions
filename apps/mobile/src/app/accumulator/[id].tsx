import { Link, Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { PROFILE_LABEL } from '../../components/AccaCard';
import { Disclaimer } from '../../components/Disclaimer';
import { SettlementBadge, Stat } from '../../components/PredictionCard';
import { Button, Card, ErrorBox, Loading, s } from '../../components/ui';
import { fixtureTitle, getAcca } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { confirm } from '../../lib/confirm';
import { ev, kickoff, odds, pct } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';

export default function AccaDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { data: a, error, loading, reload } = useQuery(() => getAcca(id), [id]);
  if (loading && !a) return <Loading />;
  if (error || !a) return <View style={s.pad}><ErrorBox message={error ?? 'Not found'} onRetry={reload} /></View>;
  const mine = a.kind === 'custom';
  const remove = async () => {
    if (!(await confirm('Delete accumulator?', 'This removes it from your saved list.', 'Delete'))) return;
    await supabase.from('accumulators').delete().eq('id', a.id).eq('owner_user_id', session!.user.id);
    router.back();
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: a.title }} />
      <Card style={{ borderColor: colors.green, borderWidth: 1 }}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={{ fontSize: 18, fontWeight: '900', flex: 1 }}>{a.title}</Text>
          <SettlementBadge settlement={a.accumulator_results?.settlement} />
        </View>
        <Text style={s.muted}>{a.profile ? PROFILE_LABEL[a.profile] : a.target_odds ? `Target odds ${odds(a.target_odds)}` : 'Custom accumulator'}{a.for_date ? ` · ${a.for_date}` : ''}</Text>
        <View style={[s.row, { gap: space(5), marginTop: space(3), flexWrap: 'wrap' }]}>
          <Stat label="Combined odds" value={odds(a.combined_odds)} />
          <Stat label="Probability" value={pct(a.probability)} />
          <Stat label="If independent" value={pct(a.independent_probability)} />
          <Stat label="Expected value" value={ev(a.expected_value)} />
        </View>
        {a.accumulator_results ? <Text style={[s.muted, { marginTop: space(2) }]}>{a.accumulator_results.legs_won}/{a.accumulator_selections.length} legs won</Text> : null}
      </Card>
      {a.accumulator_selections.map((l) => (
        <Card key={l.id}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={s.muted}>{l.fixtures ? `${l.fixtures.competitions?.name ?? ''} · ${kickoff(l.fixtures.kickoff_at)}` : ''}</Text>
            <SettlementBadge settlement={l.predictions?.prediction_results?.settlement} />
          </View>
          {l.fixtures ? <Text style={{ fontWeight: '700' }}>{fixtureTitle(l.fixtures)}</Text> : null}
          {l.prediction_id ? <Link href={`/prediction/${l.prediction_id}`}><Text style={{ fontWeight: '800', color: colors.green }}>{l.label}</Text></Link> : <Text style={{ fontWeight: '800' }}>{l.label}</Text>}
          <Text style={s.muted}>Odds {odds(l.odds)}{l.bookmakers ? ` (${l.bookmakers.name})` : ''} · probability {pct(l.probability)}</Text>
        </Card>
      ))}
      {a.research_summary ? <Card><Text style={s.body}>{a.research_summary}</Text></Card> : null}
      <Text style={[s.muted, { marginBottom: space(2) }]}>Combined probability accounts for correlation between legs. Odds shown are those captured when the accumulator was built and may since have changed.</Text>
      {mine ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      <Disclaimer />
    </ScrollView>
  );
}
