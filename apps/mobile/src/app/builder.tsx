import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { BookmakerButton } from '../components/BookmakerButton';
import { Disclaimer } from '../components/Disclaimer';
import { Stat } from '../components/PredictionCard';
import { Button, Card, Empty, ErrorBox, Field, Loading, s } from '../components/ui';
import { buildAcca, type BuiltAcca } from '../lib/api';
import { ev, odds, pct } from '../lib/format';
import { useSlip } from '../lib/slip';
import { useQuery } from '../lib/useQuery';
import { colors, space } from '../lib/theme';

export default function Builder() {
  const slip = useSlip();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('My accumulator');
  const ids = slip.legs.map((l) => l.predictionId);
  const q = useQuery<BuiltAcca | null>(() => (ids.length >= 2 ? buildAcca(ids) : Promise.resolve(null)), [ids.join(',')]);
  const result = q.error ? null : q.data;
  const error = q.error ?? saveError;

  const save = async () => {
    setBusy(true);
    try { const r = await buildAcca(ids, { title }); slip.clear(); router.replace(`/accumulator/${r.saved_id}`); } catch (e) { setSaveError((e as Error).message); } finally { setBusy(false); }
  };

  if (!slip.legs.length) return <View style={s.screen}><Empty title="Your accumulator is empty" body="Add predictions with “+ Acca” to build one." /></View>;
  const e = result?.evaluation;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      {slip.legs.map((l) => {
        const leg = result?.legs.find((x) => x.id === l.predictionId);
        return (
          <Card key={l.predictionId}>
            <Text style={s.muted}>{l.fixture}</Text>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontWeight: '800', color: colors.green, flex: 1 }}>{l.label}</Text>
              <Text style={{ fontWeight: '800' }}>{odds(leg?.odds ?? l.odds)}</Text>
            </View>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={s.muted}>Probability {pct(l.probability)}{leg && leg.odds == null ? ' · no current price in your country' : ''}</Text>
              <Text style={{ color: colors.red, fontWeight: '700' }} onPress={() => slip.toggle(l)} accessibilityRole="button">Remove</Text>
            </View>
          </Card>
        );
      })}
      {q.loading && ids.length >= 2 ? <Loading /> : null}
      {error ? <ErrorBox message={error} /> : null}
      {e ? (
        <Card style={{ borderColor: colors.green, borderWidth: 1 }}>
          <View style={[s.row, { gap: space(5), flexWrap: 'wrap' }]}>
            <Stat label="Best combined odds" value={odds(e.combinedOdds)} />
            <Stat label="Probability" value={pct(e.probability)} />
            <Stat label="If independent" value={pct(e.independentProbability)} />
            <Stat label="Expected value" value={ev(e.expectedValue)} />
          </View>
          {e.correlations.length ? <Text style={[s.muted, { marginTop: space(2) }]}>Correlation adjustments: {e.correlations.map((c) => c.reason).join('; ')}.</Text> : null}
          {e.missingOdds.length ? <Text style={[s.error, { marginTop: space(2) }]}>{e.missingOdds.length} selection(s) have no current price — combined odds unavailable.</Text> : null}
          <Text style={[s.muted, { marginTop: space(2), fontSize: 11 }]}>{result!.odds_note}</Text>
        </Card>
      ) : null}
      {result?.comparison.length ? (
        <Card>
          <Text style={{ fontSize: 17, fontWeight: '800', marginBottom: space(2) }}>Same accumulator at each bookmaker</Text>
          {result.comparison.map((b, i) => (
            <View key={b.bookmaker_id} style={[s.row, { justifyContent: 'space-between', paddingVertical: space(2) }]}>
              <Text style={{ fontWeight: '700', flex: 1 }}>{b.name}</Text>
              <Text style={{ fontWeight: '800', marginRight: space(3), color: i === 0 ? colors.green : colors.text }}>{odds(b.combined_odds)}</Text>
              {i === 0 ? <View style={{ width: 110 }}><BookmakerButton bookmakerId={b.bookmaker_id} name={b.name} source="accumulator" title="Bet now" /></View> : null}
            </View>
          ))}
        </Card>
      ) : result ? <Text style={s.muted}>No single bookmaker in your country prices every selection.</Text> : null}
      {result ? (
        <>
          <Field label="Name" value={title} onChangeText={setTitle} maxLength={80} />
          <Button title="Save accumulator" onPress={save} loading={busy} />
        </>
      ) : null}
      <Disclaimer />
    </ScrollView>
  );
}
