import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useSettings } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n, type Lang } from '@/lib/i18n';
import { Btn, Card, Chips, Heading, StatusBanner, useOnline } from '@/components/ui';
import { BillingDayField, CutoffFields } from '@/components/TimingFields';
import type { Settings } from '@/lib/types';
import { C } from '@/lib/theme';

export default function SettingsScreen() {
  const { t, lang, setLang } = useI18n();
  const { signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const settings = useSettings();

  const confirmSignOut = () => Alert.alert(t('signOut'), undefined, [
    { text: t('cancel'), style: 'cancel' },
    { text: t('signOut'), style: 'destructive', onPress: () => signOut() },
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{t('settings')}</Text>
      </View>
      <StatusBanner />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
        {settings.data ? <Common settings={settings.data} /> : <ActivityIndicator style={{ marginVertical: 20 }} color={C.primary} />}
        <Card>
          <Heading>भाषा / Language</Heading>
          <Chips<Lang> options={[{ key: 'hi', label: 'हिन्दी' }, { key: 'en', label: 'English' }]} value={lang} onChange={setLang} />
        </Card>
        <Btn label={t('signOut')} kind="ghost" onPress={confirmSignOut} />
      </ScrollView>
    </View>
  );
}

function Common({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const online = useOnline();
  const [cutoff, setCutoff] = useState({ time: settings.cutoff_time, daysBefore: settings.cutoff_days_before });
  const [day, setDay] = useState(settings.billing_cycle_start_day);
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');

  const save = async () => {
    setState('busy');
    const { error } = await supabase.from('settings').update({
      cutoff_time: cutoff.time, cutoff_days_before: cutoff.daysBefore, billing_cycle_start_day: day,
      updated_at: new Date().toISOString(),
    }).eq('id', 1);
    if (error) { setState('idle'); Alert.alert(t('genericError')); return; }
    setState('saved');
    qc.invalidateQueries({ queryKey: ['settings'] });
  };

  return (
    <Card>
      <Heading>{t('cutoffHeading')}</Heading>
      <CutoffFields {...cutoff} onChange={(v) => { setCutoff(v); setState('idle'); }} />
      <BillingDayField day={day} onChange={(v) => { setDay(v); setState('idle'); }} />
      <Btn label={state === 'saved' ? t('saved') : t('save')} onPress={save} busy={state === 'busy'} disabled={!online} />
    </Card>
  );
}
