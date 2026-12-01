import { Link } from 'expo-router';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdSlot } from '../../components/AdSlot';
import { Disclaimer } from '../../components/Disclaimer';
import { PredictionCard } from '../../components/PredictionCard';
import { AccaCard } from '../../components/AccaCard';
import { Card, Empty, ErrorBox, Loading, SectionTitle, s } from '../../components/ui';
import { bookmakersFor, dailySelections, fixtureTitle, listAccas, PREDICTION_SELECT, type FixtureRow, type Prediction } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { kickoff } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { must, useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';

const today = () => new Date().toISOString().slice(0, 10);

async function loadHome(country: string | null | undefined) {
  const now = new Date().toISOString();
  const in24 = new Date(Date.now() + 86_400_000).toISOString();
  const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const [best, accas, fixtures, results, books] = await Promise.all([
    dailySelections('todays_best', today()),
    listAccas({ kind: 'daily', date: today() }),
    must(supabase.from('fixtures').select('id, kickoff_at, status, home_score, away_score, elapsed_minutes, competitions(id, name, country_code), home:teams!fixtures_home_team_id_fkey(id, name, logo_url), away:teams!fixtures_away_team_id_fkey(id, name, logo_url)')
      .or(`status.eq.live,and(status.eq.scheduled,kickoff_at.gte.${now},kickoff_at.lt.${in24})`).order('kickoff_at').limit(10)) as unknown as Promise<FixtureRow[]>,
    must(supabase.from('predictions').select(PREDICTION_SELECT.replace('prediction_results(', 'prediction_results!inner(')).gte('prediction_results.settled_at', threeDaysAgo).order('published_at', { ascending: false }).limit(5)) as unknown as Promise<Prediction[]>,
    bookmakersFor(country),
  ]);
  return { best, accas, fixtures, results, books };
}

export default function Home() {
  const { profile } = useAuth();
  const { data, error, loading, reload } = useQuery(() => loadHome(profile?.country_code), [profile?.country_code]);
  if (loading && !data) return <Loading />;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}>
      <Text style={s.h1}>Hi {profile?.first_name ?? 'there'}</Text>
      <Text style={s.muted}>Free, data-backed predictions. Probabilities, not promises.</Text>
      <Link href="/search" asChild>
        <Pressable style={StyleSheet.flatten([s.row, { backgroundColor: '#fff', borderRadius: 12, padding: space(3), marginTop: space(3), borderWidth: 1, borderColor: colors.border }])} accessibilityRole="search">
          <Text style={s.muted}>Search teams, players and competitions</Text>
        </Pressable>
      </Link>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <SectionTitle title="Today's best predictions" action={<Link href="/predictions" style={s.link}>All</Link>} />
      {data?.best.length ? data.best.slice(0, 5).map((p) => <PredictionCard key={p.id} p={p} />) : <Empty title="No published predictions yet today" body="Predictions appear once fixtures, statistics and odds have been verified and the model has enough data." />}

      <AdSlot placement="home_banner" />

      <SectionTitle title="Live & upcoming" />
      {data?.fixtures.length ? data.fixtures.map((f) => (
        <Link key={f.id} href={`/fixture/${f.id}`} asChild>
          <Pressable accessibilityRole="button"><Card style={{ paddingVertical: space(3) }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontWeight: '700', flex: 1, color: colors.text }} numberOfLines={1}>{fixtureTitle(f)}</Text>
              <Text style={{ color: f.status === 'live' ? colors.red : colors.muted, fontWeight: f.status === 'live' ? '800' : '400' }}>
                {f.status === 'live' ? `LIVE ${f.home_score ?? 0}–${f.away_score ?? 0}` : kickoff(f.kickoff_at)}
              </Text>
            </View>
            <Text style={s.muted}>{f.competitions?.name}</Text>
          </Card></Pressable>
        </Link>
      )) : <Empty title="No matches in the next 24 hours" />}

      <SectionTitle title="Daily accumulators" action={<Link href="/accumulators" style={s.link}>All</Link>} />
      {data?.accas.length ? data.accas.slice(0, 3).map((a) => <AccaCard key={a.id} a={a} />) : <Empty title="No accumulators published today" body="Accumulators are only built when enough qualifying predictions exist." />}

      <SectionTitle title="Recent results" action={<Link href="/performance" style={s.link}>Performance</Link>} />
      {data?.results.length ? data.results.map((p) => <PredictionCard key={p.id} p={p} showSlip={false} />) : <Empty title="No settled predictions in the last 3 days" />}

      {data?.books.length ? (
        <>
          <SectionTitle title="Bookmakers in your country" action={<Link href="/bookmakers" style={s.link}>Compare</Link>} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {data.books.slice(0, 8).map((b) => <Link key={b.id} href="/bookmakers" asChild><Pressable><Card style={{ marginRight: space(2), minWidth: 130 }}><Text style={{ fontWeight: '700' }}>{b.name}</Text><Text style={s.muted} numberOfLines={2}>{b.welcome_bonus ?? ''}</Text></Card></Pressable></Link>)}
          </ScrollView>
        </>
      ) : null}

      <Pressable onPress={() => Linking.openURL('https://t.me/sifufinds')} accessibilityRole="link">
        <Card style={{ backgroundColor: colors.greenDarker, marginTop: space(4) }}>
          <Text style={{ color: colors.gold, fontWeight: '800', fontSize: 16 }}>Join SifuFinds on Telegram</Text>
          <Text style={{ color: '#fff', marginTop: space(1) }}>Daily predictions, accumulators and results in the official channel.</Text>
        </Card>
      </Pressable>
      <Disclaimer />
    </ScrollView>
  );
}
