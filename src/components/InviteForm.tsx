import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Btn, Field } from './ui';
import { C } from '@/lib/theme';

export function InviteForm() {
  const { claimInvite, claimError } = useAuth();
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    await claimInvite(code);
    setBusy(false);
  };

  const err = !claimError ? null
    : claimError === 'invalid_code' ? t('invalidCode')
    : claimError === 'too_many_attempts' ? t('tooManyAttempts')
    : claimError === 'already_linked' ? t('alreadyLinked') : t('genericError');

  return (
    <View>
      <Field
        icon="key-variant"
        label={t('enterCode')}
        value={code}
        onChangeText={(v) => setCode(v.toUpperCase())}
        placeholder={t('codePlaceholder')}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={40}
        style={{ letterSpacing: 1.5, fontWeight: '600' }}
      />
      {/* The milkman sends the code on WhatsApp; pick it out even if the whole message was copied. */}
      <Btn icon="content-paste" label={t('paste')} kind="soft" style={{ marginBottom: 12 }} onPress={async () => {
        const text = (await Clipboard.getStringAsync()).toUpperCase();
        setCode(text.match(/(?:[0-9A-F]{4}-){5}[0-9A-F]{4}/)?.[0] ?? text.trim().slice(0, 40));
      }} />
      {err ? <Text style={{ color: C.danger, marginBottom: 10, fontSize: 16 }}>{err}</Text> : null}
      <Btn icon="arrow-right" label={t('continue')} onPress={submit} busy={busy} disabled={code.replace(/[^0-9A-Z]/gi, '').length < 24} />
    </View>
  );
}
