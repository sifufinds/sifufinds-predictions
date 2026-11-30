import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Field, s } from '../components/ui';
import { supabase } from '../lib/supabase';
import { passwordProblem } from '../lib/validation';
import { space } from '../lib/theme';

/** Opened from the password-reset email (sifufinds://reset-password#access_token=...&refresh_token=...). */
export default function ResetPassword() {
  const url = Linking.useLinkingURL();
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!url) return;
    const frag = new URLSearchParams(url.split('#')[1] ?? '');
    const access_token = frag.get('access_token'), refresh_token = frag.get('refresh_token');
    if (access_token && refresh_token) supabase.auth.setSession({ access_token, refresh_token });
  }, [url]);
  const submit = async () => {
    const pw = passwordProblem(password);
    if (pw) return setMsg(pw);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setMsg(error.message); else { setMsg('Password updated.'); router.replace('/'); }
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <Button title="Update password" onPress={submit} loading={busy} />
      {msg ? <Text style={[s.muted, { marginTop: space(4) }]}>{msg}</Text> : null}
    </ScrollView>
  );
}
