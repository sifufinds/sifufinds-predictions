import { Text, View } from 'react-native';
import type { OddsRow } from '../lib/api';
import { ago, odds } from '../lib/format';
import { colors, space } from '../lib/theme';
import { BookmakerButton } from './BookmakerButton';
import { Card, Empty, s } from './ui';

/** Bookmaker price comparison for one selection. Prices are timestamped; never described as real-time. */
export function OddsTable({ rows, fairOdds, sourceId, source = 'odds_comparison' }: { rows: OddsRow[]; fairOdds?: number | null; sourceId?: string; source?: 'odds_comparison' | 'prediction' }) {
  const sorted = [...rows].sort((a, b) => b.odds - a.odds);
  const latest = sorted.reduce<string | null>((t, r) => { const u = r.provider_updated_at ?? r.updated_at; return !t || u > t ? u : t; }, null);
  return (
    <Card>
      <Text style={{ fontSize: 17, fontWeight: '800' }}>Bookmaker odds</Text>
      <Text style={[s.muted, { marginBottom: space(2) }]}>Latest prices received {ago(latest)}. Odds change frequently and may be delayed — always check the bookmaker before betting.</Text>
      {sorted.length ? sorted.map((r, i) => (
        <View key={r.id} style={[s.row, { justifyContent: 'space-between', paddingVertical: space(2), borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700' }}>{r.bookmakers.name}{i === 0 ? '  ★ best' : ''}</Text>
            <Text style={s.muted}>updated {ago(r.provider_updated_at ?? r.updated_at)}{fairOdds && r.odds > fairOdds ? ' · above fair odds' : ''}</Text>
          </View>
          <Text style={{ fontSize: 18, fontWeight: '800', color: i === 0 ? colors.green : colors.text, marginRight: space(3) }}>{odds(r.odds)}</Text>
          {i === 0 ? <View style={{ width: 110 }}><BookmakerButton bookmakerId={r.bookmaker_id} name={r.bookmakers.name} source={source} sourceId={sourceId} title="Bet now" /></View> : null}
        </View>
      )) : <Empty title="No current odds from bookmakers available in your country" />}
    </Card>
  );
}
