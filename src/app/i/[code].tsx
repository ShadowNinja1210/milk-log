import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { cleanInviteCode } from '@/lib/invite';
import { AppBar, Btn, Card, IconBox, Loading } from '@/components/ui';
import { C } from '@/lib/theme';

/**
 * Opened from the link the milkman sends. Signs the customer in with the code in the link,
 * so there is nothing to type. Anything that goes wrong ends at the normal code screen.
 */
export default function OpenInvite() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const clean = cleanInviteCode(code);
  const { t } = useI18n();
  const { loading, profile, claimInvite, claimError, signOut } = useAuth();
  const [phase, setPhase] = useState<'wait' | 'working' | 'already'>('wait');
  const started = useRef(false);

  useEffect(() => {
    if (phase !== 'wait' || loading || started.current || !clean) return;
    started.current = true;
    if (profile) { setPhase('already'); return; }
    setPhase('working');
    claimInvite(clean);
  }, [phase, loading, clean, profile, claimInvite]);

  // The claim worked: the profile appears, and the normal screen for a customer takes over.
  useEffect(() => {
    if (phase === 'working' && profile) router.replace('/');
  }, [phase, profile]);

  // Someone logged out from this screen to open the account in the link: carry on with it.
  useEffect(() => {
    if (phase === 'already' && !loading && !profile) { started.current = false; setPhase('wait'); }
  }, [phase, loading, profile]);

  const retry = () => { started.current = false; setPhase('wait'); };

  const problem = !clean ? t('inviteNoCode')
    : phase === 'already' ? t('inviteAlready')
    : claimError === 'invalid_code' ? t('invalidCode')
    : claimError === 'too_many_attempts' ? t('tooManyAttempts')
    : claimError === 'already_linked' ? t('alreadyLinked')
    : claimError ? t('genericError') : null;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={t('appName')} />
      <View style={{ padding: 16 }}>
        <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 28 }}>
          {problem ? (
            <>
              <IconBox name="alert-circle-outline" tone="warn" size={64} />
              <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink, textAlign: 'center' }}>{phase === 'already' ? t('inviteAlreadyTitle') : t('inviteFailed')}</Text>
              <Text style={{ fontSize: 17, color: C.sub, textAlign: 'center', lineHeight: 24 }}>{problem}</Text>
              <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 6 }}>
                {phase === 'already' ? (
                  <>
                    <Btn icon="home" label={t('openApp')} onPress={() => router.replace('/')} />
                    <Btn icon="logout" kind="ghost" label={t('signOut')} onPress={signOut} />
                  </>
                ) : (
                  <>
                    {claimError === 'generic' ? <Btn icon="refresh" label={t('retry')} onPress={retry} /> : null}
                    <Btn icon="key-variant" kind={claimError === 'generic' ? 'ghost' : 'primary'} label={t('enterCodeByHand')} onPress={() => router.replace('/')} />
                  </>
                )}
              </View>
            </>
          ) : (
            <>
              <Loading />
              <Text style={{ fontSize: 19, fontWeight: '700', color: C.ink, textAlign: 'center' }}>{t('inviteOpening')}</Text>
            </>
          )}
        </Card>
      </View>
    </View>
  );
}
