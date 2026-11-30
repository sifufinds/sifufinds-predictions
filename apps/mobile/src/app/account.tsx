import * as Linking from 'expo-linking';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, Field, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { confirm, notify } from '../lib/confirm';
import { signOut } from '../lib/push';
import { supabase } from '../lib/supabase';
import { colors, space } from '../lib/theme';
import { normalisePhone, normaliseTelegram, passwordProblem } from '../lib/validation';

export default function Account() {
  const { session, profile, refreshProfile } = useAuth();
  const [first, setFirst] = useState(profile?.first_name ?? '');
  const [last, setLast] = useState(profile?.last_name ?? '');
  const [phone, setPhone] = useState(profile?.phone_e164 ?? '');
  const [telegram, setTelegram] = useState(profile?.telegram_username ?? '');
  const [marketing, setMarketing] = useState(profile?.marketing_consent ?? false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // The profile loads asynchronously (e.g. after a reload on this screen); fill the form once it arrives.
  const hydrated = useRef(!!profile);
  useEffect(() => {
    if (!profile || hydrated.current) return;
    hydrated.current = true;
    setFirst(profile.first_name ?? '');
    setLast(profile.last_name ?? '');
    setPhone(profile.phone_e164 ?? '');
    setTelegram(profile.telegram_username ?? '');
    setMarketing(profile.marketing_consent ?? false);
  }, [profile]);
  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    try { const m = await fn(); if (m) notify(m); } catch (e) { notify('Something went wrong', (e as Error).message); } finally { setBusy(null); }
  };
  const saveName = () => run('name', async () => {
    const { error } = await supabase.from('user_profiles').update({ first_name: first.trim(), last_name: last.trim() }).eq('user_id', session!.user.id);
    if (error) throw error; await refreshProfile(); return 'Profile updated';
  });
  const saveContact = () => run('contact', async () => {
    const p = normalisePhone(phone), tg = normaliseTelegram(telegram);
    if (!p) return 'Enter your mobile number with country code, e.g. +234 803 123 4567';
    if (tg == null) return 'Telegram usernames are 5-32 letters, numbers or underscores';
    const { error } = await supabase.from('user_profiles').update({ phone_e164: p, telegram_username: tg || null, marketing_consent: marketing }).eq('user_id', session!.user.id);
    if (error) throw error; await refreshProfile(); return 'Contact preferences saved';
  });
  const changeEmail = () => run('email', async () => {
    const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: Linking.createURL('/auth/callback') });
    if (error) throw error; setEmail(''); return 'Check both your current and new inbox to confirm the change.';
  });
  const changePassword = () => run('password', async () => {
    const pw = passwordProblem(password);
    if (pw) return pw;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error; setPassword(''); return 'Password updated';
  });
  const exportData = () => run('export', async () => {
    const { data, error } = await supabase.rpc('export_my_data');
    if (error) throw error;
    const json = JSON.stringify(data, null, 2);
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = 'sifufinds-data.json'; a.click();
      return;
    }
    const file = new File(Paths.cache, 'sifufinds-data.json');
    if (file.exists) file.delete();
    file.create(); file.write(json);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
  });
  const signOutEverywhere = () => run('global', async () => { await signOut('global'); });
  const deleteAccount = () => run('delete', async () => {
    if (!(await confirm('Delete your account?', 'This permanently deletes your profile, saved predictions, accumulators and preferences. This cannot be undone.', 'Delete account'))) return;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw error;
    await signOut('local');
  });
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={[s.label, { marginBottom: space(2) }]}>Profile</Text>
        <Field label="First name" value={first} onChangeText={setFirst} />
        <Field label="Last name" value={last} onChangeText={setLast} />
        <Text style={[s.muted, { marginBottom: space(3) }]}>Country: {profile?.country_code} · Date of birth: {profile?.date_of_birth}. Contact help@sifufinds.com to correct these.</Text>
        <Button title="Save" onPress={saveName} loading={busy === 'name'} />
      </Card>
      <Card>
        <Text style={[s.label, { marginBottom: space(2) }]}>Contact and offers</Text>
        <Field label="Mobile number (with country code)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="+234 803 123 4567" />
        <Field label="Telegram username (optional)" value={telegram} onChangeText={setTelegram} autoCapitalize="none" autoCorrect={false} placeholder="@username" />
        <Pressable onPress={() => setMarketing(!marketing)} style={[s.row, { marginBottom: space(3), gap: space(3) }]} accessibilityRole="switch">
          <Switch value={marketing} onValueChange={setMarketing} trackColor={{ true: colors.green }} />
          <Text style={[s.body, { flex: 1 }]}>Send me offers and promotions by SMS, WhatsApp, Telegram and email</Text>
        </Pressable>
        <Button title="Save contact preferences" onPress={saveContact} loading={busy === 'contact'} />
      </Card>
      <Card>
        <Text style={s.muted}>Current email: {session?.user.email}</Text>
        <Field label="New email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Button title="Change email" variant="outline" onPress={changeEmail} loading={busy === 'email'} disabled={!email} />
      </Card>
      <Card>
        <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
        <Button title="Change password" variant="outline" onPress={changePassword} loading={busy === 'password'} disabled={!password} />
      </Card>
      <Card>
        <Text style={[s.label, { marginBottom: space(2) }]}>Privacy</Text>
        <Button title="Download my data" variant="outline" onPress={exportData} loading={busy === 'export'} />
        <View style={{ height: space(3) }} />
        <Button title="Sign out of all devices" variant="outline" onPress={signOutEverywhere} loading={busy === 'global'} />
        <View style={{ height: space(3) }} />
        <Button title="Delete account" variant="danger" onPress={deleteAccount} loading={busy === 'delete'} />
      </Card>
    </ScrollView>
  );
}
