import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Btn } from '@/components/ui';
import { InviteForm } from '@/components/InviteForm';
import { C } from '@/lib/theme';

export default function Claim() {
  const { signOut, refreshProfile } = useAuth();
  const { t, toggle } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: insets.top + 56, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ position: 'absolute', right: 20, top: insets.top + 12 }}>
        <Btn label={t('language')} kind="ghost" onPress={toggle} style={{ minHeight: 40 }} />
      </View>
      <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink, marginBottom: 6 }}>{t('noAccess')}</Text>
      <Text style={{ color: C.sub, marginBottom: 24, fontSize: 16 }}>{t('noAccessHelp')}</Text>
      <InviteForm />
      <View style={{ height: 16 }} />
      <Btn label={t('retry')} kind="ghost" onPress={refreshProfile} />
      <View style={{ height: 8 }} />
      <Btn label={t('signOut')} kind="ghost" onPress={signOut} />
    </ScrollView>
  );
}
