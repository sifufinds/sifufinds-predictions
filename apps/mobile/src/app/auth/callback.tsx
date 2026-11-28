import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Button, Card, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { space } from '../../lib/theme';

/**
 * Email-confirmation landing (sifufinds://auth/callback). The link has already confirmed the address server-side;
 * we never install a session from an incoming link, so an unsolicited link cannot switch the signed-in account.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL() ?? '';
  const { session } = useAuth();
  const params = new URLSearchParams([url.split('#')[1], url.split('?')[1]?.split('#')[0]].filter(Boolean).join('&'));
  const error = params.get('error_description') ?? params.get('error');
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Card>
        <Text style={[s.h1, { fontSize: 22, marginBottom: space(2) }]}>{error ? 'Verification link problem' : 'Email confirmed'}</Text>
        <Text style={[s.muted, { marginBottom: space(4) }]}>
          {error ? `${error.replace(/\+/g, ' ')}. Sign in to request a new verification link.` : 'Your email address is verified. Sign in to continue.'}
        </Text>
        <Button title={session ? 'Continue' : 'Go to sign in'} onPress={() => router.replace(session ? '/' : '/(auth)')} />
      </Card>
    </ScrollView>
  );
}
