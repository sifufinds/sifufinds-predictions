import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Button, Field, s } from '../../components/ui';
import { Disclaimer } from '../../components/Disclaimer';
import { supabase } from '../../lib/supabase';
import { colors, space } from '../../lib/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resent, setResent] = useState(false);
  const resend = async () => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: Linking.createURL('/auth/callback') } });
    if (error) setError(error.message); else setResent(true);
  };
  const submit = async () => {
    setBusy(true); setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    setUnconfirmed(error?.message === 'Email not confirmed');
    setResent(false);
    if (error) setError(error.message === 'Email not confirmed' ? 'Please verify your email first. Check your inbox for the link.' : error.message);
  };
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: space(16) }]} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: space(8) }}>
          <Text style={{ fontSize: 34, fontWeight: '900', color: colors.green }}>Sifu<Text style={{ color: colors.gold }}>Finds</Text></Text>
          <Text style={[s.muted, { fontSize: 15, marginTop: space(1) }]}>Research. Predict. Compare.</Text>
        </View>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" error={error} />
        <Button title="Sign in" onPress={submit} loading={busy} disabled={!email || !password} />
        <View style={{ alignItems: 'center', marginTop: space(4), gap: space(3) }}>
          {unconfirmed && (resent
            ? <Text style={s.muted}>New verification link sent to {email.trim()}.</Text>
            : <Text style={s.link} onPress={resend} accessibilityRole="button">Resend verification email</Text>)}
          <Link href="/forgot" style={s.link}>Forgot password?</Link>
          <Text style={s.body}>New to SifuFinds? <Link href="/sign-up" style={s.link}>Create a free account</Link></Text>
        </View>
        <Disclaimer compact />
        <View style={[s.row, { justifyContent: 'center', gap: space(4) }]}>
          <Link href="/legal/terms" style={s.muted}>Terms</Link>
          <Link href="/legal/privacy" style={s.muted}>Privacy</Link>
          <Link href="/legal/responsible-gambling" style={s.muted}>Responsible gambling</Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
