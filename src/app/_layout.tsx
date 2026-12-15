import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppQueryProvider } from '@/lib/query';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { Loading } from '@/components/ui';
import { C } from '@/lib/theme';

function Gate() {
  const { session, profile, loading } = useAuth();
  if (loading) {
    return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.bg }}><Loading /></View>;
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      {/* The link the milkman sends opens here, whoever is (or is not) signed in on this phone. */}
      <Stack.Screen name="i/[code]" />
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !profile}>
        <Stack.Screen name="claim" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'milkman'}>
        <Stack.Screen name="(milkman)" />
        <Stack.Screen name="customer/[id]" />
        <Stack.Screen name="billing/[id]" />
        <Stack.Screen name="products" />
        <Stack.Screen name="settings" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'customer'}>
        <Stack.Screen name="(customer)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AppQueryProvider>
          <AuthProvider>
            {/* Every screen starts with the dark green bar. */}
            <StatusBar style="light" />
            <Gate />
          </AuthProvider>
        </AppQueryProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
