import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { supabase } from './supabase';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Registers the Expo push token for verified users. Requires a physical device and an EAS projectId. */
export async function registerPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'SifuFinds', importance: AndroidImportance.DEFAULT });
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  const status = existing === 'granted' ? existing : (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  await supabase.from('push_tokens').upsert(
    { user_id: u.user.id, token, platform: Platform.OS, device_name: Device.deviceName ?? null, last_seen_at: new Date().toISOString() },
    { onConflict: 'token' },
  );
  return token;
}

export function usePushRegistration(verified: boolean) {
  useEffect(() => {
    if (!verified || Platform.OS === 'web') return;
    registerPushToken().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
    });
    return () => sub.remove();
  }, [verified]);
}
