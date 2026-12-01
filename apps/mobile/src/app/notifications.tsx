import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, Field, Loading, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { notify } from '../lib/confirm';
import { registerPushToken } from '../lib/push';
import { supabase } from '../lib/supabase';
import { colors, space } from '../lib/theme';

const TOGGLES: [string, string][] = [
  ['notify_daily_best', 'Daily best predictions'], ['notify_accumulators', 'Daily accumulators'], ['notify_upcoming', 'Upcoming matches for favourites'],
  ['notify_prediction_updates', 'Prediction updates & corrections'], ['notify_team_news', 'Team news & line-ups'], ['notify_odds_movements', 'Significant odds movements'],
  ['notify_results', 'Results of saved predictions'], ['notify_promotions', 'Bookmaker promotions (marketing)'], ['notify_sponsored', 'Sponsored messages (marketing)'], ['notify_telegram', 'Telegram announcements'],
];
type Prefs = Record<string, boolean | string | null>;

export default function Notifications() {
  const { session } = useAuth();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { supabase.from('user_preferences').select('*').eq('user_id', session!.user.id).single().then(({ data }) => setPrefs(data)); }, [session]);
  if (!prefs) return <Loading />;
  const set = (k: string, v: boolean | string | null) => setPrefs((p) => ({ ...p!, [k]: v }));
  const save = async () => {
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    const qs = (prefs.quiet_hours_start as string | null) || null, qe = (prefs.quiet_hours_end as string | null) || null;
    if ((qs && !hhmm.test(qs.slice(0, 5))) || (qe && !hhmm.test(qe.slice(0, 5)))) return notify('Quiet hours must be HH:MM, e.g. 22:00');
    setBusy(true);
    const patch = Object.fromEntries(TOGGLES.map(([k]) => [k, prefs[k]]));
    const { error } = await supabase.from('user_preferences').update({ ...patch, quiet_hours_start: qs, quiet_hours_end: qe, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }).eq('user_id', session!.user.id);
    setBusy(false);
    notify(error ? 'Could not save' : 'Preferences saved', error?.message);
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Card>
        {TOGGLES.map(([k, label]) => (
          <View key={k} style={[s.row, { justifyContent: 'space-between', paddingVertical: space(2) }]}>
            <Text style={[s.body, { flex: 1 }]}>{label}</Text>
            <Switch accessibilityLabel={label} value={!!prefs[k]} onValueChange={(v) => set(k, v)} trackColor={{ true: colors.green }} />
          </View>
        ))}
      </Card>
      <Card>
        <Text style={[s.label, { marginBottom: space(2) }]}>Quiet hours (no notifications)</Text>
        <View style={{ flexDirection: 'row', gap: space(3) }}>
          <View style={{ flex: 1 }}><Field label="From" value={(prefs.quiet_hours_start as string | null)?.slice(0, 5) ?? ''} onChangeText={(v) => set('quiet_hours_start', v)} placeholder="22:00" /></View>
          <View style={{ flex: 1 }}><Field label="To" value={(prefs.quiet_hours_end as string | null)?.slice(0, 5) ?? ''} onChangeText={(v) => set('quiet_hours_end', v)} placeholder="08:00" /></View>
        </View>
        <Text style={s.muted}>Times use your device timezone. We send at most a few notifications a day.</Text>
      </Card>
      <Button title="Save preferences" onPress={save} loading={busy} />
      <View style={{ height: space(3) }} />
      <Button title="Enable push on this device" variant="outline" onPress={async () => notify((await registerPushToken()) ? 'Push notifications enabled' : 'Push notifications are unavailable on this device or permission was denied')} />
    </ScrollView>
  );
}
