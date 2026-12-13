import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { AUTH_STORAGE_KEY, secureStorage, supabase } from './supabase';
import { clearLocalData, queryClient } from './query';
import type { Profile } from './types';

WebBrowser.maybeCompleteAuthSession();

// The sign-in code can arrive twice, from the browser call and as a link into the app. It only works once.
const exchanges = new Map<string, Promise<boolean>>();

export function finishSignIn(code: string): Promise<boolean> {
  let result = exchanges.get(code);
  if (!result) {
    result = supabase.auth.exchangeCodeForSession(code).then(({ error }) => !error, () => false);
    exchanges.set(code, result);
  }
  return result;
}

type ClaimError = 'invalid_code' | 'too_many_attempts' | 'already_linked' | 'generic';

type AuthCtx = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isAnonymous: boolean;
  signInGoogle: () => Promise<boolean>;
  claimInvite: (code: string) => Promise<void>;
  /** Kept here because a first attempt moves the user from the login screen to the claim screen. */
  claimError: ClaimError | null;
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

/**
 * supabase-js reports no session when the access token has expired and it cannot
 * reach the server. The stored one is still good, so keep the user signed in.
 */
async function currentSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (data.session || !isAuthRetryableFetchError(error)) return data.session;
  const stored = await secureStorage.getItem(AUTH_STORAGE_KEY);
  return stored ? (JSON.parse(stored) as Session) : null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [claimError, setClaimError] = useState<ClaimError | null>(null);

  useEffect(() => {
    let alive = true;
    currentSession().then(async (s) => {
      if (!alive) return;
      setSession(s);
      if (s) setProfile(await loadProfile(s.user.id));
      if (alive) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION') return; // handled above, including the offline case
      setSession(next);
      if (!next) { setProfile(null); return; }
      // Screens may hold errors from requests made before the token was renewed. Retry only those:
      // refetching everything here can loop, because a fetch can itself renew the token.
      if (event === 'TOKEN_REFRESHED') {
        setTimeout(() => queryClient.refetchQueries({ predicate: (q) => q.state.status === 'error' }, { cancelRefetch: false }), 0);
      }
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
    return code ? finishSignIn(code) : false;
  }, []);

  const claimInvite = useCallback(async (code: string) => {
    setClaimError(null);
    try {
      let { data: { session: s } } = await supabase.auth.getSession();
      if (!s) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error || !data.session) { setClaimError('generic'); return; }
        s = data.session;
      }
      const { data, error } = await supabase.rpc('claim_invite', { p_code: code });
      const r = data as { ok: boolean; error?: string } | null;
      if (error || !r?.ok) {
        const e = r?.error;
        setClaimError(e === 'invalid_code' || e === 'too_many_attempts' || e === 'already_linked' ? e : 'generic');
        return;
      }
      setProfile(await loadProfile(s.user.id));
    } catch {
      setClaimError('generic');
    }
  }, []);

  const signOut = useCallback(async () => {
    const uid = session?.user.id;
    await supabase.auth.signOut();
    if (uid) await secureStorage.removeItem(profileKey(uid));
    await clearLocalData();
    setClaimError(null);
    setProfile(null);
  }, [session]);

  const value = useMemo<AuthCtx>(() => ({
    session, profile, loading,
    isAnonymous: !!session?.user.is_anonymous,
    signInGoogle, claimInvite, claimError, signOut, refreshProfile,
  }), [session, profile, loading, signInGoogle, claimInvite, claimError, signOut, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(AuthContext);
  if (!c) throw new Error('AuthProvider missing');
  return c;
}
