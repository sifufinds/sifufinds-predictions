import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Platform, ScrollView, Text } from 'react-native';
import { Button, Field, s } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { space } from '../../lib/theme';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Platform.OS === 'web' ? undefined : Linking.createURL('/reset-password') });
    setBusy(false);
    setMsg(error ? error.message : 'If an account exists for that email, a reset link is on its way.');
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Text style={[s.body, { marginBottom: space(4) }]}>Enter your account email and we will send you a link to choose a new password.</Text>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Button title="Send reset link" onPress={submit} loading={busy} disabled={!email} />
      {msg ? <Text style={[s.muted, { marginTop: space(4) }]}>{msg}</Text> : null}
    </ScrollView>
  );
}
