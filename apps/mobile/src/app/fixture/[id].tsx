import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Disclaimer } from '../../components/Disclaimer';
import { PredictionCard } from '../../components/PredictionCard';
import { Research, type ResearchFacts } from '../../components/Research';
import { Card, Empty, ErrorBox, Loading, SectionTitle, s } from '../../components/ui';
import { bookmakersFor, fixtureTitle, oddsFor, PREDICTION_SELECT, type FixtureRow, type OddsRow, type Prediction } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ago, kickoff, MARKET_LABEL, odds } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { must, useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';

async function load(id: string, country: string | null | undefined) {
  const [fixture, preds, analysis, books] = await Promise.all([
    must(supabase.from('fixtures').select('id, kickoff_at, status, home_score, away_score, elapsed_minutes, venue, competitions(id, name, country_code), home:teams!fixtures_home_team_id_fkey(id, name, logo_url), away:teams!fixtures_away_team_id_fkey(id, name, logo_url)').eq('id', id).single()) as unknown as Promise<FixtureRow & { venue: string | null }>,
    must(supabase.from('predictions').select(PREDICTION_SELECT).eq('fixture_id', id).eq('status', 'published').order('rank_score', { ascending: false, nullsFirst: false })) as unknown as Promise<Prediction[]>,
    must(supabase.from('prediction_analysis').select('research, created_at').eq('fixture_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle()) as Promise<{ research: ResearchFacts; created_at: string } | null>,
    bookmakersFor(country),
  ]);
  const allOdds = await oddsFor(id, books.map((b) => b.id));
  return { fixture, preds, analysis, allOdds };
}

/** Best price per market/pick/line across bookmakers available to the user. */
function bestPrices(rows: OddsRow[]) {
  const m = new Map<string, OddsRow>();
  for (const r of rows) {
    const k = `${r.market}|${r.pick}|${r.line ?? ''}|${r.side ?? ''}`;
    if (!m.has(k) || m.get(k)!.odds < r.odds) m.set(k, r);
  }
  return [...m.values()].sort((a, b) => a.market.localeCompare(b.market) || (a.line ?? 0) - (b.line ?? 0));
}

export default function FixtureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const { data, error, loading, reload } = useQuery(() => load(id, profile?.country_code), [id, profile?.country_code]);
  useEffect(() => {
    const ch = supabase.channel(`fixture:${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'fixtures', filter: `id=eq.${id}` }, () => reload())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, reload]);
  if (loading && !data) return <Loading />;
  if (error || !data) return <View style={s.pad}><ErrorBox message={error ?? 'Not found'} onRetry={reload} /></View>;
  const f = data.fixture;
  const prices = bestPrices(data.allOdds);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: f.competitions?.name ?? 'Match' }} />
      <Card style={{ alignItems: 'center' }}>
        <Text style={[s.h1, { fontSize: 20, textAlign: 'center' }]}>{fixtureTitle(f)}</Text>
        {f.status === 'scheduled' ? <Text style={s.body}>{kickoff(f.kickoff_at)}</Text> : (
          <Text style={{ fontSize: 28, fontWeight: '900', color: f.status === 'live' ? colors.red : colors.text }}>{f.home_score ?? 0} – {f.away_score ?? 0}</Text>
        )}
        <Text style={s.muted}>{f.status === 'live' ? `Live ${f.elapsed_minutes ?? ''}'` : f.status.replace('_', ' ')}{f.venue ? ` · ${f.venue}` : ''}</Text>
      </Card>
      <SectionTitle title="Predictions" />
      {data.preds.length ? data.preds.map((p) => <PredictionCard key={p.id} p={p} />) : <Empty title="No published predictions for this match" body="The model did not have enough verified data, or no selection met our thresholds." />}
      {data.analysis?.research?.home ? <Research r={data.analysis.research} generatedAt={data.analysis.created_at} /> : null}
      {prices.length ? (
        <Card>
          <Text style={{ fontSize: 17, fontWeight: '800' }}>Best available odds</Text>
          <Text style={[s.muted, { marginBottom: space(2) }]}>From bookmakers available in your country. Latest update {ago(prices.reduce((t, r) => (r.updated_at > t ? r.updated_at : t), ''))}.</Text>
          {prices.map((r) => (
            <View key={r.id} style={[s.row, { justifyContent: 'space-between', paddingVertical: space(1.5) }]}>
              <Text style={[s.body, { flex: 1 }]}>{MARKET_LABEL[r.market] ?? r.market}: {r.pick}{r.line != null ? ` ${r.line}` : ''}</Text>
              <Text style={{ fontWeight: '800', width: 54, textAlign: 'right' }}>{odds(r.odds)}</Text>
              <Text style={[s.muted, { width: 90, textAlign: 'right' }]} numberOfLines={1}>{r.bookmakers.name}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      <Disclaimer />
    </ScrollView>
  );
}
