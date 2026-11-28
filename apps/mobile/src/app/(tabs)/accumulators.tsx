import { Link } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { AccaCard } from '../../components/AccaCard';
import { Button, Card, Chip, Empty, ErrorBox, Loading, SectionTitle, s } from '../../components/ui';
import { Disclaimer } from '../../components/Disclaimer';
import { listAccas } from '../../lib/api';
import { odds, pct } from '../../lib/format';
import { useSlip } from '../../lib/slip';
import { useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';

const TARGETS = [2, 3, 5, 10];

export default function Accumulators() {
  const slip = useSlip();
  const [target, setTarget] = useState<number | null>(5);
  const date = new Date().toISOString().slice(0, 10);
  const daily = useQuery(() => listAccas({ kind: 'daily', date }), [date]);
  const targeted = useQuery(() => listAccas({ kind: 'target', date }), [date]);
  const loading = daily.loading || targeted.loading;
  const reload = () => { daily.reload(); targeted.reload(); };
  const shownTargets = (targeted.data ?? []).filter((a) => target == null || Math.abs(Number(a.target_odds) - target) < 0.01);
  const slipOdds = slip.legs.every((l) => l.odds) ? slip.legs.reduce((t, l) => t * Number(l.odds), 1) : null;
  const slipProb = slip.legs.reduce((t, l) => t * l.probability, 1);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}>
      <Card style={{ borderColor: colors.green, borderWidth: 1 }}>
        <Text style={{ fontWeight: '800', fontSize: 16 }}>Your accumulator builder</Text>
        {slip.legs.length ? (
          <>
            {slip.legs.map((l) => <Text key={l.predictionId} style={[s.body, { fontSize: 13 }]} numberOfLines={1}>• {l.fixture}: {l.label}</Text>)}
            <Text style={[s.muted, { marginTop: space(1) }]}>{slip.legs.length} legs · est. odds {odds(slipOdds)} · independent probability {pct(slipProb)}</Text>
            <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
              <View style={{ flex: 1 }}><Link href="/builder" asChild><Button title="Review & compare" onPress={() => {}} disabled={slip.legs.length < 2} /></Link></View>
              <View style={{ flex: 1 }}><Button title="Clear" variant="outline" onPress={slip.clear} /></View>
            </View>
          </>
        ) : <Text style={s.muted}>Tap “+ Acca” on any prediction to build your own. Correlated selections from the same match are blocked.</Text>}
      </Card>

      <SectionTitle title="Target odds accumulators" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {TARGETS.map((t) => <Chip key={t} label={`≈ ${t.toFixed(2)}`} active={target === t} onPress={() => setTarget(t)} />)}
        <Chip label="All" active={target == null} onPress={() => setTarget(null)} />
      </ScrollView>
      <View style={{ height: space(2) }} />
      {targeted.error ? <ErrorBox message={targeted.error} onRetry={reload} /> : null}
      {targeted.loading && !targeted.data ? <Loading /> : shownTargets.length ? shownTargets.map((a) => <AccaCard key={a.id} a={a} />) : <Empty title="No accumulator near this target today" body="We only publish when enough qualifying selections are available." />}

      <SectionTitle title="Today's five daily accumulators" />
      {daily.error ? <ErrorBox message={daily.error} onRetry={reload} /> : null}
      {daily.loading && !daily.data ? <Loading /> : daily.data?.length ? daily.data.map((a) => <AccaCard key={a.id} a={a} />) : <Empty title="No daily accumulators yet" />}

      <Link href="/saved" style={[s.link, { marginTop: space(4), textAlign: 'center' }]}>My saved accumulators →</Link>
      <Disclaimer />
    </ScrollView>
  );
}
