import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { AdSlot } from '../../components/AdSlot';
import { Disclaimer } from '../../components/Disclaimer';
import { OddsTable } from '../../components/OddsTable';
import { SettlementBadge, Stat } from '../../components/PredictionCard';
import { Research, type ResearchFacts } from '../../components/Research';
import { Button, Card, ErrorBox, Loading, s } from '../../components/ui';
import { bookmakersFor, fixtureTitle, oddsFor, PREDICTION_SELECT, sameSelection, type Prediction } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { CONFIDENCE_LABEL, ev, kickoff, MARKET_LABEL, odds, pct } from '../../lib/format';
import { useSlip } from '../../lib/slip';
import { supabase } from '../../lib/supabase';
import { must, useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';
import { useState } from 'react';

interface Analysis { research: ResearchFacts; data_quality: { score: number; sufficient: boolean; missing: string[]; reasons: string[] } | null; explanation: string | null; explanation_source: string | null; created_at: string }

async function load(id: string, country: string | null | undefined, userId: string) {
  const p = (await must(supabase.from('predictions').select(PREDICTION_SELECT).eq('id', id).single())) as unknown as Prediction;
  const [analysis, books, saved, versions] = await Promise.all([
    p.analysis_id ? must(supabase.from('prediction_analysis').select('research, data_quality, explanation, explanation_source, created_at').eq('id', p.analysis_id).maybeSingle()) as Promise<Analysis | null> : null,
    bookmakersFor(country),
    must(supabase.from('saved_predictions').select('prediction_id').eq('user_id', userId).eq('prediction_id', id).maybeSingle()),
    must(supabase.from('predictions').select('id, version, status, published_at, probability, label').eq('fixture_id', p.fixture_id).eq('market', p.market).eq('pick', p.pick).order('version')) as Promise<{ id: string; version: number; status: string; published_at: string; probability: number; label: string }[]>,
  ]);
  const odds = (await oddsFor(p.fixture_id, books.map((b) => b.id))).filter((o) => sameSelection(o, p));
  return { p, analysis, odds, saved: !!saved, versions };
}

export default function PredictionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, session } = useAuth();
  const slip = useSlip();
  const { data, error, loading, reload } = useQuery(() => load(id, profile?.country_code, session!.user.id), [id, profile?.country_code]);
  const [saving, setSaving] = useState(false);
  if (loading && !data) return <Loading />;
  if (error || !data) return <View style={s.pad}><ErrorBox message={error ?? 'Not found'} onRetry={reload} /></View>;
  const { p, analysis } = data;
  const f = p.fixtures;
  const started = f.status !== 'scheduled';
  const toggleSave = async () => {
    setSaving(true);
    if (data.saved) await supabase.from('saved_predictions').delete().eq('user_id', session!.user.id).eq('prediction_id', p.id);
    else await supabase.from('saved_predictions').insert({ user_id: session!.user.id, prediction_id: p.id });
    setSaving(false); reload();
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: MARKET_LABEL[p.market] ?? 'Prediction' }} />
      <Text style={s.muted}>{p.sports.name} · {f.competitions?.name} · {kickoff(f.kickoff_at)}</Text>
      <Link href={`/fixture/${f.id}`}><Text style={[s.h1, { fontSize: 22 }]}>{fixtureTitle(f)}</Text></Link>
      {f.status !== 'scheduled' && f.home_score != null ? <Text style={s.body}>{f.status === 'live' ? 'Live' : 'Final'}: {f.home_score}–{f.away_score}</Text> : null}
      {p.status === 'superseded' ? <Card style={{ backgroundColor: '#fff7e6' }}><Text style={s.body}>This prediction was updated after publication. See the latest version below.</Text></Card> : null}

      <Card style={{ marginTop: space(3), borderColor: colors.green, borderWidth: 1 }}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={{ fontSize: 20, fontWeight: '900', color: colors.green, flex: 1 }}>{p.label}</Text>
          <SettlementBadge settlement={p.prediction_results?.settlement} />
        </View>
        <View style={[s.row, { gap: space(5), marginTop: space(3), flexWrap: 'wrap' }]}>
          <Stat label="Model probability" value={pct(p.probability)} />
          <Stat label="Fair odds" value={odds(p.fair_odds)} />
          <Stat label="Odds at publication" value={odds(p.odds_at_publish)} />
          <Stat label="Expected value" value={ev(p.expected_value)} color={p.expected_value != null && p.expected_value > 0 ? colors.won : undefined} />
        </View>
        <Text style={[s.muted, { marginTop: space(2) }]}>{CONFIDENCE_LABEL[p.confidence]} · data quality {p.data_quality != null ? Math.round(Number(p.data_quality) * 100) : '—'}/100 · version {p.version} · published {new Date(p.published_at).toLocaleString()}{p.bookmakers ? ` · price from ${p.bookmakers.name}` : ''}</Text>
        <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
          {!started ? <View style={{ flex: 1 }}><Button title={slip.has(p.id) ? 'Remove from acca' : 'Add to acca'} variant="outline" onPress={() => slip.toggle({ predictionId: p.id, fixtureId: p.fixture_id, label: p.label, fixture: fixtureTitle(f), probability: Number(p.probability), odds: p.odds_at_publish })} /></View> : null}
          <View style={{ flex: 1 }}><Button title={data.saved ? 'Saved ✓' : 'Save'} variant="outline" onPress={toggleSave} loading={saving} /></View>
        </View>
      </Card>

      {analysis?.explanation ? (
        <Card>
          <Text style={{ fontSize: 17, fontWeight: '800', marginBottom: space(2) }}>Why the model likes this</Text>
          <Text style={s.body}>{analysis.explanation}</Text>
          <Text style={[s.muted, { marginTop: space(2), fontSize: 11 }]}>{analysis.explanation_source === 'llm' ? 'Written with AI assistance from the model output; all numbers come from the statistical model.' : 'Generated from the statistical model output.'}</Text>
        </Card>
      ) : null}

      {!started ? <OddsTable rows={data.odds} fairOdds={p.fair_odds} sourceId={p.id} source="prediction" /> : null}
      <AdSlot placement="prediction_detail" />
      {analysis?.research?.home ? <Research r={analysis.research} generatedAt={analysis.created_at} /> : null}
      {analysis?.data_quality?.missing?.length ? (
        <Card><Text style={{ fontWeight: '800' }}>Data limitations</Text><Text style={s.muted}>Missing when this prediction was made: {analysis.data_quality.missing.join(', ')}.</Text></Card>
      ) : null}
      {data.versions.length > 1 ? (
        <Card>
          <Text style={{ fontWeight: '800', marginBottom: space(1) }}>Version history</Text>
          {data.versions.map((v) => <Link key={v.id} href={`/prediction/${v.id}`}><Text style={[s.body, v.id === p.id && { fontWeight: '800' }]}>v{v.version} · {pct(v.probability)} · {v.status} · {new Date(v.published_at).toLocaleString()}</Text></Link>)}
        </Card>
      ) : null}
      <Disclaimer />
    </ScrollView>
  );
}
