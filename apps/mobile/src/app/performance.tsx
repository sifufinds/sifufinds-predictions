import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Stat } from '../components/PredictionCard';
import { Card, Chip, Empty, ErrorBox, Loading, SectionTitle, s } from '../components/ui';
import { MARKET_LABEL, pct } from '../lib/format';
import { calibration, groupBy, summarise, type PerfRow } from '../lib/performance';
import { supabase } from '../lib/supabase';
import { must, useQuery } from '../lib/useQuery';
import { colors, space } from '../lib/theme';

const PERIODS = [{ label: '7 days', days: 7 }, { label: '30 days', days: 30 }, { label: '90 days', days: 90 }, { label: 'All time', days: 0 }];

export default function Performance() {
  const [days, setDays] = useState(30);
  const { data, error, loading, reload } = useQuery(async () => {
    let q = supabase.from('prediction_performance_rows').select('*');
    if (days) q = q.gte('kickoff_at', new Date(Date.now() - days * 86_400_000).toISOString());
    return (await must(q.order('kickoff_at', { ascending: false }).limit(5000))) as PerfRow[];
  }, [days]);
  const sum = data ? summarise(data) : null;
  const pending = data?.filter((r) => r.settlement === 'unresolved').length ?? 0;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Text style={s.muted}>Every published prediction is recorded permanently and settled from official results. Nothing is deleted or edited after publication.</Text>
      <ScrollView horizontal style={{ marginVertical: space(3) }} showsHorizontalScrollIndicator={false}>
        {PERIODS.map((p) => <Chip key={p.label} label={p.label} active={days === p.days} onPress={() => setDays(p.days)} />)}
      </ScrollView>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {loading && !data ? <Loading /> : !sum || !sum.settled ? <Empty title="No settled predictions in this period" body={pending ? `${pending} predictions are awaiting results.` : undefined} /> : (
        <>
          <Card>
            <View style={[s.row, { gap: space(5), flexWrap: 'wrap' }]}>
              <Stat label="Settled" value={String(sum.settled)} />
              <Stat label="Hit rate" value={pct(sum.hitRate)} />
              <Stat label="Avg. predicted" value={pct(sum.avgProbability)} />
              <Stat label="ROI (1u level stakes)" value={sum.roi == null ? '—' : `${sum.roi >= 0 ? '+' : ''}${(sum.roi * 100).toFixed(1)}%`} color={sum.roi != null && sum.roi >= 0 ? colors.won : colors.lost} />
              <Stat label="Profit" value={`${sum.profit >= 0 ? '+' : ''}${sum.profit.toFixed(2)}u`} />
              <Stat label="Brier score" value={sum.brier == null ? '—' : sum.brier.toFixed(3)} />
            </View>
            <Text style={[s.muted, { marginTop: space(2) }]}>W {sum.won} · L {sum.lost} · void {sum.void} · pending {pending}. ROI uses the best odds available when each prediction was published; past performance does not guarantee future results.</Text>
          </Card>
          <SectionTitle title="Calibration" />
          <Card>
            <Text style={[s.muted, { marginBottom: space(2) }]}>When the model says X%, how often does it happen?</Text>
            {calibration(data!).map((b) => (
              <View key={b.from} style={{ marginBottom: space(2) }} accessibilityLabel={`Predicted ${pct(b.predicted, 0)}, observed ${pct(b.observed, 0)}, ${b.n} predictions`}>
                <Text style={{ fontSize: 12, color: colors.text }}>{Math.round(b.from * 100)}–{Math.round(b.to * 100)}% · n={b.n} · observed {pct(b.observed, 0)}</Text>
                <View style={{ height: 8, backgroundColor: colors.border, borderRadius: 4 }}>
                  <View style={{ position: 'absolute', height: 8, width: `${b.observed * 100}%`, backgroundColor: colors.green, borderRadius: 4 }} />
                  <View style={{ position: 'absolute', left: `${b.predicted * 100}%`, width: 2, height: 12, top: -2, backgroundColor: colors.gold }} />
                </View>
              </View>
            ))}
            <Text style={[s.muted, { fontSize: 11 }]}>Green = observed hit rate; gold marker = average predicted probability.</Text>
          </Card>
          {(['sport', 'market', 'confidence'] as const).map((k) => (
            <View key={k}>
              <SectionTitle title={`By ${k}`} />
              <Card>
                {groupBy(data!, k).map((g) => (
                  <View key={g.key} style={[s.row, { justifyContent: 'space-between', paddingVertical: space(1.5) }]}>
                    <Text style={[s.body, { flex: 1 }]}>{k === 'market' ? MARKET_LABEL[g.key] ?? g.key : g.key}</Text>
                    <Text style={[s.muted, { width: 60 }]}>n={g.settled}</Text>
                    <Text style={{ width: 60, fontWeight: '700' }}>{pct(g.hitRate, 0)}</Text>
                    <Text style={{ width: 64, textAlign: 'right', fontWeight: '700', color: g.roi != null && g.roi >= 0 ? colors.won : colors.lost }}>{g.roi == null ? '—' : `${(g.roi * 100).toFixed(1)}%`}</Text>
                  </View>
                ))}
              </Card>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
