import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { finishSignIn, useAuth } from '@/lib/auth';
import { C } from '@/lib/theme';

/** Where the browser hands control back after Google sign-in (milklog://auth/callback). */
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { session, profile } = useAuth();
  const [done, setDone] = useState(false);

  // Android may close the app while the browser is open. Then only this screen is left to use the code.
  useEffect(() => {
    if (!code) { setDone(true); return; }
    finishSignIn(code).finally(() => setDone(true));
  }, [code]);

  if (!done) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}><ActivityIndicator color={C.primary} /></View>;
  }
  if (!session) return <Redirect href="/login" />;
  if (!profile) return <Redirect href="/claim" />;
  return <Redirect href={profile.role === 'milkman' ? '/today' : '/'} />;
}
