import { Stack } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { colors } from '../../lib/theme';

export default function AuthLayout() {
  const { session } = useAuth();
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.green }, headerTintColor: '#fff', contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ title: 'Create account' }} />
        <Stack.Screen name="forgot" options={{ title: 'Reset password' }} />
      </Stack.Protected>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="verify" options={{ title: 'Verify your email', headerBackVisible: false }} />
      </Stack.Protected>
    </Stack>
  );
}
