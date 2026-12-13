import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSettings } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import { AppBar, Btn, Card, Loading, SectionTitle, StatusBanner, useOnline } from '@/components/ui';
import { BillingDayField, CutoffFields } from '@/components/TimingFields';
import type { Settings } from '@/lib/types';
import { C } from '@/lib/theme';

export default function SettingsScreen() {
  const { t } = useI18n();
  const settings = useSettings();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={t('timeBill')} onBack={() => router.back()} />
      <StatusBanner />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
        {settings.data ? <Common settings={settings.data} /> : <Loading />}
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
    <View>
      <Card>
        <SectionTitle icon="clock-outline" title={t('cutoffHeading')} />
        <CutoffFields {...cutoff} onChange={(v) => { setCutoff(v); setState('idle'); }} />
      </Card>
      <Card>
        <SectionTitle icon="calendar-month" title={t('billingDay')} />
        <View style={{ alignItems: 'center' }}>
          <BillingDayField day={day} onChange={(v) => { setDay(v); setState('idle'); }} />
        </View>
      </Card>
      <Btn icon="check" label={state === 'saved' ? t('saved') : t('save')} onPress={save} busy={state === 'busy'} disabled={!online} />
    </View>
  );
}
