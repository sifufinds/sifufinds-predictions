import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set');

// supabase-js's default key, set explicitly so the PKCE verifier key below is known.
const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
let keepVerifiers = false;
const authStorage = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => localStorage.setItem(k, v),
  removeItem: (k: string) => { if (!(keepVerifiers && k.endsWith('-code-verifier'))) localStorage.removeItem(k); },
};

export const supabase = createClient(url, key, {
  auth: { storage: authStorage, storageKey, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web',
    // Native email links carry a one-time code that only this install (holding the PKCE verifier) can redeem,
    // so another app registered for the sifufinds:// scheme cannot use an intercepted link.
    flowType: Platform.OS === 'web' ? 'implicit' : 'pkce' },
});

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/**
 * A rate-limited resend (429) still moves the server's pending recovery to the new PKCE challenge, but supabase-js
 * deletes that verifier on any error, which would make the email already sent unusable. Keep it on 429; on any other
 * failure put back the verifier the earlier email needs.
 */
export async function requestPasswordReset(email: string, redirectTo: string) {
  const legacyKey = `${storageKey}-code-verifier`;
  const previous = localStorage.getItem(legacyKey);
  keepVerifiers = true;
  try {
    const res = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (res.error && res.error.status !== 429) {
      if (previous === null) localStorage.removeItem(legacyKey); else localStorage.setItem(legacyKey, previous);
    }
    return res;
  } finally {
    keepVerifiers = false;
  }
}

export const functionsUrl = `${url}/functions/v1`;
