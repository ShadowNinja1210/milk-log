import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { secureStorage, supabase } from './supabase';
import { clearLocalData } from './query';
import type { Profile } from './types';

WebBrowser.maybeCompleteAuthSession();

type ClaimResult = { ok: true } | { ok: false; error: 'invalid_code' | 'too_many_attempts' | 'already_linked' | 'generic' };

type AuthCtx = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isAnonymous: boolean;
  signInGoogle: () => Promise<boolean>;
  claimInvite: (code: string) => Promise<ClaimResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthCtx | null>(null);
const profileKey = (uid: string) => `milklog.profile.${uid}`;

async function loadProfile(uid: string): Promise<Profile | null> {
  try {
    const { data, error } = await supabase.from('profiles').select('role, customer_id').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    if (data) await secureStorage.setItem(profileKey(uid), JSON.stringify(data));
    else await secureStorage.removeItem(profileKey(uid));
    return (data as Profile | null) ?? null;
  } catch {
    // offline: fall back to the last known profile
    const cached = await secureStorage.getItem(profileKey(uid));
    return cached ? (JSON.parse(cached) as Profile) : null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session) setProfile(await loadProfile(data.session.user.id));
      if (alive) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (!next) { setProfile(null); return; }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // avoid awaiting inside the auth callback (deadlock risk in supabase-js)
        setTimeout(() => { loadProfile(next.user.id).then((p) => alive && setProfile(p)); }, 0);
      }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session) setProfile(await loadProfile(session.user.id));
  }, [session]);

  const signInGoogle = useCallback(async () => {
    const redirectTo = Linking.createURL('auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) return false;
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success') return false;
    const code = new URL(res.url).searchParams.get('code');
    if (!code) return false;
    const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
    return !exErr;
  }, []);

  const claimInvite = useCallback(async (code: string): Promise<ClaimResult> => {
    try {
      let { data: { session: s } } = await supabase.auth.getSession();
      if (!s) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error || !data.session) return { ok: false, error: 'generic' };
        s = data.session;
      }
      const { data, error } = await supabase.rpc('claim_invite', { p_code: code });
      if (error) return { ok: false, error: 'generic' };
      const r = data as { ok: boolean; error?: string };
      if (!r.ok) {
        const e = r.error === 'invalid_code' || r.error === 'too_many_attempts' || r.error === 'already_linked' ? r.error : 'generic';
        return { ok: false, error: e };
      }
      setProfile(await loadProfile(s.user.id));
      return { ok: true };
    } catch {
      return { ok: false, error: 'generic' };
    }
  }, []);

  const signOut = useCallback(async () => {
    const uid = session?.user.id;
    await supabase.auth.signOut();
    if (uid) await secureStorage.removeItem(profileKey(uid));
    await clearLocalData();
    setProfile(null);
  }, [session]);

  const value = useMemo<AuthCtx>(() => ({
    session, profile, loading,
    isAnonymous: !!session?.user.is_anonymous,
    signInGoogle, claimInvite, signOut, refreshProfile,
  }), [session, profile, loading, signInGoogle, claimInvite, signOut, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(AuthContext);
  if (!c) throw new Error('AuthProvider missing');
  return c;
}
