import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Loading } from '../../components/ui';
import { supabase } from '../../lib/supabase';

/** Email-confirmation landing (sifufinds://auth/callback#access_token=...&refresh_token=...). */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  useEffect(() => {
    const frag = new URLSearchParams(url?.split('#')[1] ?? '');
    const access_token = frag.get('access_token'), refresh_token = frag.get('refresh_token');
    const done = () => router.replace('/');
    if (access_token && refresh_token) supabase.auth.setSession({ access_token, refresh_token }).finally(done);
    else done();
  }, [url]);
  return <Loading />;
}
