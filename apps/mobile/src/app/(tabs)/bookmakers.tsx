import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { BookmakerButton } from '../../components/BookmakerButton';
import { AdSlot } from '../../components/AdSlot';
import { Disclaimer } from '../../components/Disclaimer';
import { Badge, Card, Empty, ErrorBox, Loading, SectionTitle, s } from '../../components/ui';
import { bookmakersFor, offersFor } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { must, useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';

async function load(country: string | null | undefined) {
  const books = await bookmakersFor(country);
  const [offers, countryRow] = await Promise.all([
    offersFor(country, books.map((b) => b.id)),
    country ? must(supabase.from('countries').select('name, gambling_status, regulator, rg_helpline, rg_info').eq('code', country).maybeSingle()) : null,
  ]);
  return { books, offers, country: countryRow as { name: string; gambling_status: string; regulator: string | null; rg_helpline: string | null; rg_info: string | null } | null };
}

export default function Bookmakers() {
  const { profile } = useAuth();
  const { data, error, loading, reload } = useQuery(() => load(profile?.country_code), [profile?.country_code]);
  if (loading && !data) return <Loading />;
  const prohibited = data?.country?.gambling_status === 'prohibited';
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}>
      <Text style={s.muted}>Showing bookmakers available in {data?.country?.name ?? profile?.country_code ?? 'your country'}.{data?.country?.regulator ? ` Regulator: ${data.country.regulator}.` : ''} SifuFinds may earn a commission from links on this page.</Text>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {prohibited ? <Card><Text style={s.body}>Online betting is not permitted in your country, so no bookmaker links are shown. Statistics and predictions remain available for information only.</Text></Card> : null}
      <AdSlot placement="bookmakers_top" />
      {data?.offers.length ? <SectionTitle title="Current offers" /> : null}
      {data?.offers.map((o) => {
        const b = data.books.find((x) => x.id === o.bookmaker_id)!;
        return (
          <Card key={o.id}>
            <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '700' }}>{b.name.toUpperCase()}{o.featured ? ' · FEATURED' : ''}</Text>
            <Text style={{ fontSize: 16, fontWeight: '800', marginVertical: space(1) }}>{o.title}</Text>
            {o.description ? <Text style={s.body}>{o.description}</Text> : null}
            <Text style={[s.muted, { fontSize: 11, marginVertical: space(2) }]}>{o.terms ?? '18+. New customers only. T&Cs apply.'}{o.ends_at ? ` Ends ${new Date(o.ends_at).toLocaleDateString()}.` : ''}</Text>
            <BookmakerButton bookmakerId={b.id} name={b.name} source="offer" sourceId={o.id} campaign={o.campaign ?? undefined} title="Claim offer" />
          </Card>
        );
      })}
      <SectionTitle title="Bookmakers" />
      {data?.books.length ? data.books.map((b) => (
        <Card key={b.id}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={{ fontSize: 17, fontWeight: '800' }}>{b.name}</Text>
            {b.featured ? <Badge label="FEATURED" color={colors.gold} /> : null}
          </View>
          {b.welcome_bonus ? <Text style={[s.body, { marginTop: space(1) }]}>{b.welcome_bonus}</Text> : null}
          {b.licence_info ? <Text style={s.muted}>Licence: {b.licence_info}</Text> : null}
          <Text style={[s.muted, { fontSize: 11, marginVertical: space(2) }]}>{b.terms_text ?? '18+. T&Cs apply. Gamble responsibly.'}</Text>
          <BookmakerButton bookmakerId={b.id} name={b.name} source="bookmaker_page" />
        </Card>
      )) : !prohibited ? <Empty title="No bookmakers listed for your country yet" /> : null}
      {data?.country?.rg_helpline ? <Text style={[s.muted, { marginTop: space(2) }]}>Need help? {data.country.rg_helpline}</Text> : null}
      <Disclaimer />
    </ScrollView>
  );
}
