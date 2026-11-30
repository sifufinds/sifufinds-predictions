import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

export interface Profile { first_name: string; last_name: string; country_code: string | null; date_of_birth: string; phone_e164: string | null; telegram_username: string | null; marketing_consent: boolean }
interface AuthState { session: Session | null; verified: boolean; loading: boolean; profile: Profile | null; refreshProfile: () => Promise<void> }

const Ctx = createContext<AuthState>({ session: null, verified: false, loading: true, profile: null, refreshProfile: async () => {} });

async function loadProfile(uid: string): Promise<Profile | null> {
  const { data } = await supabase.from('user_profiles').select('first_name, last_name, country_code, date_of_birth, phone_e164, telegram_username, marketing_consent').eq('user_id', uid).maybeSingle();
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);

  const uid = session?.user.id;
  const verified = !!session?.user.email_confirmed_at;
  const refreshProfile = async () => { if (uid) setProfile(await loadProfile(uid)); };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!uid || !verified) return;
    let cancelled = false;
    loadProfile(uid).then((p) => { if (!cancelled) setProfile(p); });
    supabase.rpc('touch_activity', { p_platform: null }).then(() => {});
    return () => { cancelled = true; };
  }, [uid, verified]);

  const current = uid && verified ? profile : null;
  return <Ctx.Provider value={{ session, verified, loading, profile: current, refreshProfile }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
