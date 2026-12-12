import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Btn, Field } from './ui';
import { C } from '@/lib/theme';

export function InviteForm() {
  const { claimInvite } = useAuth();
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setErr(null);
    const r = await claimInvite(code);
    setBusy(false);
    if (!r.ok) {
      setErr(r.error === 'invalid_code' ? t('invalidCode')
        : r.error === 'too_many_attempts' ? t('tooManyAttempts')
        : r.error === 'already_linked' ? t('alreadyLinked') : t('genericError'));
    }
  };

  return (
    <View>
      <Field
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
      {err ? <Text style={{ color: C.danger, marginBottom: 10 }}>{err}</Text> : null}
      <Btn label={t('continue')} onPress={submit} busy={busy} disabled={code.replace(/[^0-9A-Z]/gi, '').length < 24} />
    </View>
  );
}
