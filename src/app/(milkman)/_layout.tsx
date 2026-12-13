import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { C } from '@/lib/theme';
import { Icon, type IconName } from '@/components/ui';

/** Today's delivery is the main job, so the app opens there. */
export const unstable_settings = { anchor: 'today' };

const tab = (on: IconName, off: IconName) => ({ focused }: { focused: boolean }) => (
  <View style={{ width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? C.primarySoft : 'transparent' }}>
    <Icon name={focused ? on : off} size={26} color={focused ? C.primary : C.sub} />
  </View>
);

export default function MilkmanTabs() {
  const { t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs backBehavior="initialRoute" screenOptions={{ headerShown: false, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.sub, tabBarStyle: { backgroundColor: C.card, height: 74 + bottom, paddingTop: 8 }, tabBarLabelStyle: { fontSize: 13, fontWeight: '800', marginTop: 4 } }}>
      <Tabs.Screen name="today" options={{ title: t('today'), tabBarIcon: tab('clipboard-check', 'clipboard-check-outline') }} />
      <Tabs.Screen name="customers" options={{ title: t('customers'), tabBarIcon: tab('account-group', 'account-group-outline') }} />
      <Tabs.Screen name="money" options={{ title: t('money'), tabBarIcon: tab('wallet', 'wallet-outline') }} />
      <Tabs.Screen name="more" options={{ title: t('more'), tabBarIcon: tab('view-grid', 'view-grid-outline') }} />
    </Tabs>
  );
}
