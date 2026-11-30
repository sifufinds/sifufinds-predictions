import { Link } from 'expo-router';
import * as Linking from 'expo-linking';
import { getLocales } from 'expo-localization';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, Chip, Field, s } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { must, useQuery } from '../../lib/useQuery';
import { colors, space } from '../../lib/theme';
import { normalisePhone, normaliseTelegram, validateSignUp, type SignUpForm } from '../../lib/validation';

interface Country { code: string; name: string; min_gambling_age: number; gambling_status: string }

export default function SignUp() {
  const region = getLocales()[0]?.regionCode ?? '';
  const [f, setF] = useState<SignUpForm>({ firstName: '', lastName: '', email: '', phone: '', telegram: '', password: '', confirm: '', country: region, dob: '', terms: false, privacy: false, marketing: false });
  const [query, setQuery] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { data: countries } = useQuery(() => must(supabase.from('countries').select('code, name, min_gambling_age, gambling_status').order('name')) as Promise<Country[]>);
  const selected = countries?.find((c) => c.code === f.country);
  const filtered = useMemo(() => (countries ?? []).filter((c) => !query || c.name.toLowerCase().includes(query.toLowerCase())).slice(0, 12), [countries, query]);
  const set = <K extends keyof SignUpForm>(k: K, v: SignUpForm[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    const e = validateSignUp(f, selected?.min_gambling_age ?? 18);
    if (!selected) e.country = 'Select your country from the list';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true); setServerError(null);
    const { error } = await supabase.auth.signUp({
      email: f.email.trim(), password: f.password,
      options: {
        emailRedirectTo: Linking.createURL('/auth/callback'),
        data: { first_name: f.firstName.trim(), last_name: f.lastName.trim(), country_code: f.country, date_of_birth: f.dob, terms_accepted: f.terms && f.privacy, terms_version: '1', marketing_consent: f.marketing, phone: normalisePhone(f.phone), telegram_username: normaliseTelegram(f.telegram) || null },
      },
    });
    setBusy(false);
    if (error) setServerError(error.message.includes('Database error') ? 'We could not create your account. Check your date of birth meets the minimum age for your country.' : error.message);
    else setSentTo(f.email.trim());
  };

  if (sentTo) return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Card>
        <Text style={[s.h1, { fontSize: 22, marginBottom: space(2) }]}>Check your inbox</Text>
        <Text style={[s.muted, { marginBottom: space(4) }]}>We sent a verification link to {sentTo}. Open it on this device to activate your account, then sign in.</Text>
        <Link href="/(auth)" style={s.link}>Go to sign in</Link>
      </Card>
    </ScrollView>
  );

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <Text style={[s.muted, { marginBottom: space(4) }]}>All predictions are free. We need a verified account to keep the platform 18+ and show bookmakers available in your country.</Text>
        <View style={{ flexDirection: 'row', gap: space(3) }}>
          <View style={{ flex: 1 }}><Field label="First name" value={f.firstName} onChangeText={(v) => set('firstName', v)} autoComplete="given-name" error={errors.firstName} /></View>
          <View style={{ flex: 1 }}><Field label="Last name" value={f.lastName} onChangeText={(v) => set('lastName', v)} autoComplete="family-name" error={errors.lastName} /></View>
        </View>
        <Field label="Email" value={f.email} onChangeText={(v) => set('email', v)} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={errors.email} />
        <Field label="Mobile number (with country code)" value={f.phone} onChangeText={(v) => set('phone', v)} placeholder="+234 803 123 4567" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" error={errors.phone} />
        <Field label="Telegram username (optional)" value={f.telegram} onChangeText={(v) => set('telegram', v)} placeholder="@username" autoCapitalize="none" autoCorrect={false} error={errors.telegram} />
        <Field label="Password (min 8 characters, letters and numbers)" value={f.password} onChangeText={(v) => set('password', v)} secureTextEntry autoComplete="new-password" error={errors.password} />
        <Field label="Confirm password" value={f.confirm} onChangeText={(v) => set('confirm', v)} secureTextEntry error={errors.confirm} />
        <Field label="Date of birth (YYYY-MM-DD)" value={f.dob} onChangeText={(v) => set('dob', v)} placeholder="1990-05-21" keyboardType="numbers-and-punctuation" error={errors.dob} />
        <Text style={s.label}>Country {selected ? `— ${selected.name}` : ''}</Text>
        <Field label="Search country" value={query} onChangeText={setQuery} placeholder="Start typing…" error={errors.country} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space(3) }}>
          {filtered.map((c) => <Chip key={c.code} label={c.name} active={c.code === f.country} onPress={() => set('country', c.code)} />)}
        </ScrollView>
        {selected?.gambling_status === 'prohibited' ? <Text style={[s.error, { marginBottom: space(3) }]}>Betting is prohibited in {selected.name}. You can still use statistics, but bookmaker links are not shown.</Text> : null}
        {[
          ['terms', <>I am at least {selected?.min_gambling_age ?? 18} and accept the <Link href="/legal/terms" style={s.link}>Terms of Use</Link></>],
          ['privacy', <>I have read the <Link href="/legal/privacy" style={s.link}>Privacy Policy</Link></>],
          ['marketing', <>Send me offers and promotions by SMS, WhatsApp, Telegram and email (optional). You can turn this off any time in Account.</>],
        ].map(([k, label]) => (
          <Pressable key={k as string} onPress={() => set(k as 'terms', !f[k as 'terms'])} style={[s.row, { marginBottom: space(3), gap: space(3) }]} accessibilityRole="switch">
            <Switch value={f[k as 'terms']} onValueChange={(v) => set(k as 'terms', v)} trackColor={{ true: colors.green }} />
            <Text style={[s.body, { flex: 1 }]}>{label}</Text>
          </Pressable>
        ))}
        {errors.terms ? <Text style={s.error}>{errors.terms}</Text> : null}
        {serverError ? <Text style={[s.error, { marginBottom: space(3) }]}>{serverError}</Text> : null}
        <Button title="Create free account" onPress={submit} loading={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
