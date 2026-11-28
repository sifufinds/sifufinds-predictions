import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Card, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { signOut } from '../../lib/push';
import { supabase } from '../../lib/supabase';
import { space } from '../../lib/theme';

export default function Verify() {
  const { session } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const email = session?.user.email ?? '';
  const resend = async () => {
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    setBusy(false);
    setMsg(error ? error.message : 'Verification email sent again.');
  };
  const check = async () => {
    setBusy(true);
    const { data, error } = await supabase.auth.refreshSession();
    setBusy(false);
    if (error) setMsg(error.message);
    else if (!data.user?.email_confirmed_at) setMsg('Not verified yet. Open the link in the email we sent you.');
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Card>
        <Text style={[s.h1, { fontSize: 22, marginBottom: space(2) }]}>Check your inbox</Text>
        <Text style={s.body}>We sent a verification link to <Text style={{ fontWeight: '700' }}>{email}</Text>. Predictions unlock once your email is verified.</Text>
      </Card>
      <Button title="I've verified my email" onPress={check} loading={busy} />
      <Text style={{ height: space(3) }} />
      <Button title="Resend email" variant="outline" onPress={resend} disabled={busy} />
      <Text style={{ height: space(3) }} />
      <Button title="Use a different account" variant="outline" onPress={() => signOut()} />
      {msg ? <Text style={[s.muted, { marginTop: space(4), textAlign: 'center' }]}>{msg}</Text> : null}
    </ScrollView>
  );
}
