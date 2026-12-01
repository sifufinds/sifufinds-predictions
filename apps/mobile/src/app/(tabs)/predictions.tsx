import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import { PredictionCard } from '../../components/PredictionCard';
import { Chip, Empty, ErrorBox, Loading, s } from '../../components/ui';
import { listPredictions, type PredictionFilters } from '../../lib/api';
import { MARKET_LABEL } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { must, useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';

const ODDS_RANGES: { label: string; min?: number; max?: number }[] = [
  { label: 'Any odds' }, { label: '< 1.50', max: 1.5 }, { label: '1.50–2.00', min: 1.5, max: 2 }, { label: '2.00–3.00', min: 2, max: 3 }, { label: '3.00+', min: 3 },
];
const MARKETS = ['1X2', 'DC', 'BTTS', 'OU', 'DNB', 'AH', 'MATCH_WINNER', 'SPREAD', 'TOTAL_POINTS'];

function Row({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space(2) }}>{children}</ScrollView>;
}

export default function Predictions() {
  const [f, setF] = useState<PredictionFilters>({ day: 'today' });
  const [range, setRange] = useState(0);
  const set = (patch: Partial<PredictionFilters>) => setF((x) => ({ ...x, ...patch }));
  const { data: sports } = useQuery(() => must(supabase.from('sports').select('key, name').order('sort_order')) as Promise<{ key: string; name: string }[]>);
  const { data, error, loading, reload } = useQuery(() => listPredictions(f), [JSON.stringify(f)]);

  const header = (
    <View style={{ paddingTop: space(3) }}>
      <Row>{(['today', 'tomorrow', 'week'] as const).map((d) => <Chip key={d} label={d === 'week' ? 'Next 7 days' : d[0].toUpperCase() + d.slice(1)} active={f.day === d} onPress={() => set({ day: d })} />)}</Row>
      <Row>
        <Chip label="All sports" active={!f.sport} onPress={() => set({ sport: undefined })} />
        {sports?.map((sp) => <Chip key={sp.key} label={sp.name} active={f.sport === sp.key} onPress={() => set({ sport: sp.key })} />)}
      </Row>
      <Row>
        <Chip label="All markets" active={!f.market} onPress={() => set({ market: undefined })} />
        {MARKETS.map((m) => <Chip key={m} label={MARKET_LABEL[m] ?? m} active={f.market === m} onPress={() => set({ market: m })} />)}
      </Row>
      <Row>
        {ODDS_RANGES.map((r, i) => <Chip key={r.label} label={r.label} active={range === i} onPress={() => { setRange(i); set({ minOdds: r.min, maxOdds: r.max }); }} />)}
      </Row>
      <Row>
        <Chip label="Any confidence" active={!f.confidence} onPress={() => set({ confidence: undefined })} />
        {['high', 'medium', 'low'].map((c) => <Chip key={c} label={c[0].toUpperCase() + c.slice(1)} active={f.confidence === c} onPress={() => set({ confidence: c })} />)}
        <Chip label="Value only (EV > 0)" active={!!f.valueOnly} onPress={() => set({ valueOnly: !f.valueOnly })} />
      </Row>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {data ? <Text style={[s.muted, { marginBottom: space(2) }]}>{data.length} predictions</Text> : null}
    </View>
  );

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10) }}
      data={data ?? []}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PredictionCard p={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <Loading /> : <Empty title="No predictions match these filters" body="Try another day, sport or market. We only publish when the data supports a prediction." />}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={colors.green} />}
    />
  );
}
