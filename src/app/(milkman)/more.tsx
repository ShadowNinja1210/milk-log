import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { ActionTile, AppBar, Grid, StatusBanner } from '@/components/ui';
import { UpdateCard } from '@/components/UpdateCard';
import { C } from '@/lib/theme';

export default function More() {
  const { t, toggle } = useI18n();
  const { signOut } = useAuth();

  const confirmSignOut = () => Alert.alert(t('signOut'), undefined, [
    { text: t('cancel'), style: 'cancel' },
    { text: t('signOut'), style: 'destructive', onPress: () => signOut() },
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={t('more')} />
      <StatusBanner />
      <UpdateCard />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
        <Grid>
          <ActionTile icon="tag-multiple" title={t('itemsRates')} desc={t('itemsRatesDesc')} onPress={() => router.push('/products')} />
          <ActionTile icon="clock-outline" title={t('timeBill')} desc={t('timeBillDesc')} onPress={() => router.push('/settings')} />
        </Grid>
        <Grid>
          <ActionTile icon="translate" title={t('languageTitle')} desc={t('languageDesc')} onPress={toggle} />
          <ActionTile icon="logout" tone="danger" title={t('signOut')} desc={t('logoutDesc')} onPress={confirmSignOut} />
        </Grid>
      </ScrollView>
    </View>
  );
}
