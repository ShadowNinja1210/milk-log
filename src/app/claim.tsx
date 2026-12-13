import React from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { AppBar, Btn, Card } from '@/components/ui';
import { InviteForm } from '@/components/InviteForm';
import { C } from '@/lib/theme';

export default function Claim() {
  const { signOut, refreshProfile } = useAuth();
  const { t, toggle } = useI18n();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding">
      <AppBar title={t('noAccess')} subtitle={t('noAccessHelp')}
        right={<Btn small kind="soft" icon="translate" label={t('language')} onPress={toggle} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Card><InviteForm /></Card>
        <View style={{ gap: 10 }}>
          <Btn icon="refresh" label={t('retry')} kind="ghost" onPress={refreshProfile} />
          <Btn icon="logout" label={t('signOut')} kind="ghost" onPress={signOut} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
