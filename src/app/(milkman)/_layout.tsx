import React from 'react';
import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { useI18n } from '@/lib/i18n';
import { C } from '@/lib/theme';

const icon = (e: string) => () => <Text style={{ fontSize: 20 }}>{e}</Text>;

export default function MilkmanTabs() {
  const { t } = useI18n();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.primary, tabBarStyle: { backgroundColor: C.card }, tabBarLabelStyle: { fontSize: 12, fontWeight: '600' } }}>
      <Tabs.Screen name="today" options={{ title: t('today'), tabBarIcon: icon('🚚') }} />
      <Tabs.Screen name="customers" options={{ title: t('customers'), tabBarIcon: icon('👥') }} />
      <Tabs.Screen name="products" options={{ title: t('products'), tabBarIcon: icon('🥛') }} />
      <Tabs.Screen name="settings" options={{ title: t('settings'), tabBarIcon: icon('⚙️') }} />
    </Tabs>
  );
}
