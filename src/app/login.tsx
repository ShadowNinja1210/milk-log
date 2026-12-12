import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Btn } from '@/components/ui';
import { InviteForm } from '@/components/InviteForm';
import { C } from '@/lib/theme';

export default function Login() {
  const { signInGoogle } = useAuth();
  const { t, toggle } = useI18n();
  const insets = useSafeAreaInsets();
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const google = async () => {
    setBusy(true); setFailed(false);
    const ok = await signInGoogle();
    setBusy(false);
    if (!ok) setFailed(true);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: insets.top + 16, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ position: 'absolute', right: 20, top: insets.top + 12 }}>
          <Btn label={t('language')} kind="ghost" onPress={toggle} style={{ minHeight: 40 }} />
        </View>
        <Text style={{ fontSize: 34, fontWeight: '800', color: C.ink, marginBottom: 6 }}>🥛 {t('appName')}</Text>
        <Text style={{ color: C.sub, marginBottom: 32, fontSize: 16 }}>{t('haveCode')}?</Text>

        {showCode ? (
          <InviteForm />
        ) : (
          <View style={{ gap: 12 }}>
            <Btn label={t('haveCode')} onPress={() => setShowCode(true)} />
            <Btn label={t('signInGoogle')} kind="ghost" onPress={google} busy={busy} />
            {failed ? <Text style={{ color: C.danger }}>{t('genericError')}</Text> : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
