import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../lib/auth';
import { SlipProvider } from '../lib/slip';
import { Loading } from '../components/ui';
import { colors } from '../lib/theme';
import { usePushRegistration } from '../lib/push';

function Root() {
  const { verified, loading } = useAuth();
  usePushRegistration(verified);
  if (loading) return <Loading />;
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.green }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={verified}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="prediction/[id]" options={{ title: 'Prediction' }} />
        <Stack.Screen name="fixture/[id]" options={{ title: 'Match analysis' }} />
        <Stack.Screen name="accumulator/[id]" options={{ title: 'Accumulator' }} />
        <Stack.Screen name="builder" options={{ title: 'Accumulator builder' }} />
        <Stack.Screen name="performance" options={{ title: 'Results & performance' }} />
        <Stack.Screen name="search" options={{ title: 'Search' }} />
        <Stack.Screen name="saved" options={{ title: 'Saved' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="account" options={{ title: 'Account & privacy' }} />
      </Stack.Protected>
      <Stack.Protected guard={!verified}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="legal/[page]" options={{ title: 'SifuFinds' }} />
      <Stack.Screen name="reset-password" options={{ title: 'Set new password' }} />
    </Stack>
  );
}

export default function Layout() {
  return (
    <AuthProvider>
      <SlipProvider>
        <StatusBar style="light" />
        <Root />
      </SlipProvider>
    </AuthProvider>
  );
}
