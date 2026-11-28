import { Link, type Href } from 'expo-router';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { confirm } from '../../lib/confirm';
import { Button, Card, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { colors, space } from '../../lib/theme';

function Item({ href, label, sub }: { href: Href; label: string; sub?: string }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="button" style={{ paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{label}</Text>
        {sub ? <Text style={s.muted}>{sub}</Text> : null}
      </Pressable>
    </Link>
  );
}

export default function Profile() {
  const { session, profile } = useAuth();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Card>
        <Text style={{ fontSize: 20, fontWeight: '800' }}>{profile ? `${profile.first_name} ${profile.last_name}` : '—'}</Text>
        <Text style={s.muted}>{session?.user.email} · {profile?.country_code ?? 'No country'}</Text>
      </Card>
      <Card>
        <Item href="/saved" label="Saved predictions & accumulators" />
        <Item href="/performance" label="Results & model performance" sub="Accuracy, calibration and ROI of every published prediction" />
        <Item href="/notifications" label="Notifications" sub="Choose alerts and quiet hours" />
        <Item href="/account" label="Account & privacy" sub="Email, password, data export, delete account" />
      </Card>
      <Card>
        <Item href="/legal/responsible-gambling" label="Responsible gambling" />
        <Item href="/legal/terms" label="Terms of use" />
        <Item href="/legal/privacy" label="Privacy policy" />
        <Item href="/legal/affiliate-disclosure" label="Affiliate disclosure" />
        <Item href="/legal/advertising" label="Advertising policy" />
        <Item href="/legal/methodology" label="How our predictions work" />
      </Card>
      <Pressable onPress={() => Linking.openURL('https://t.me/sifufinds')} accessibilityRole="link"><Text style={[s.link, { textAlign: 'center', marginVertical: space(3) }]}>Join our Telegram channel</Text></Pressable>
      <Pressable onPress={() => Linking.openURL('mailto:help@sifufinds.com')} accessibilityRole="link"><Text style={[s.link, { textAlign: 'center', marginBottom: space(4) }]}>Contact support</Text></Pressable>
      <View><Button title="Sign out" variant="outline" onPress={async () => { if (await confirm('Sign out?', 'You can sign back in at any time.', 'Sign out')) supabase.auth.signOut(); }} /></View>
    </ScrollView>
  );
}
