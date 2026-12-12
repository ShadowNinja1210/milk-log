import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppQueryProvider } from '@/lib/query';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider, useI18n } from '@/lib/i18n';
import { C } from '@/lib/theme';

function Gate() {
  const { session, profile, loading } = useAuth();
  const { t } = useI18n();
  if (loading) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}><ActivityIndicator color={C.primary} /></View>;
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !profile}>
        <Stack.Screen name="claim" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'milkman'}>
        <Stack.Screen name="(milkman)" />
        <Stack.Screen name="customer/[id]" options={{ headerShown: true, title: t('customers'), headerTintColor: C.primary }} />
        <Stack.Screen name="billing/[id]" options={{ headerShown: true, title: t('billsPayments'), headerTintColor: C.primary }} />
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
            <StatusBar style="dark" />
            <Gate />
          </AuthProvider>
        </AppQueryProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
