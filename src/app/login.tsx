import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { ActionTile, Btn, Card, Icon, LinkBtn } from '@/components/ui';
import { InviteForm } from '@/components/InviteForm';
import { C } from '@/lib/theme';

export default function Login() {
  const { signInGoogle } = useAuth();
  const { t, toggle } = useI18n();
  const { top } = useSafeAreaInsets();
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const google = async () => {
    if (busy) return;
    setBusy(true); setFailed(false);
    const ok = await signInGoogle();
    setBusy(false);
    if (!ok) setFailed(true);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding">
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: C.primary, paddingTop: top + 12, paddingBottom: 36, paddingHorizontal: 20, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, alignItems: 'center' }}>
          <View style={{ alignSelf: 'flex-end' }}>
            <Btn small kind="soft" icon="translate" label={t('language')} onPress={toggle} />
          </View>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 12 }}>
            <Icon name="water" size={60} color={C.primary} />
          </View>
          <Text style={{ fontSize: 34, fontWeight: '800', color: C.primaryInk }}>{t('appName')}</Text>
          <Text style={{ fontSize: 17, color: C.primaryFaint, fontWeight: '600', marginTop: 4, textAlign: 'center' }}>{t('tagline')}</Text>
        </View>

        <View style={{ padding: 20 }}>
          {showCode ? (
            <Card>
              <InviteForm />
              <LinkBtn icon="arrow-left" label={t('back')} onPress={() => setShowCode(false)} />
            </Card>
          ) : (
            <View style={{ gap: 14 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink, textAlign: 'center', marginVertical: 8 }}>{t('whoAreYou')}</Text>
              <ActionTile wide icon="home-account" title={t('haveCode')} desc={t('customerDesc')} onPress={() => setShowCode(true)} />
              <ActionTile wide icon="truck-delivery" title={t('iAmMilkman')} desc={t('milkmanDesc')} onPress={google} />
              {busy ? <ActivityIndicator color={C.primary} /> : null}
              {failed ? <Text style={{ color: C.danger, fontSize: 16, textAlign: 'center' }}>{t('genericError')}</Text> : null}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
