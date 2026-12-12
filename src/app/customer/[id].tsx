import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useQueryClient } from '@tanstack/react-query';
import { useCustomers, useInvoices, usePayments, usePrices, useProducts, useSettings } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { balanceOf, money, priceOn } from '@/lib/billing';
import { todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Badge, Btn, Card, Chips, Heading, StatusBanner, s, useOnline } from '@/components/ui';
import { DailyOrder } from '@/components/DailyOrder';
import { PriceEditor } from '@/components/PriceEditor';
import { BillingDayField, CutoffFields } from '@/components/TimingFields';
import type { Customer, Settings } from '@/lib/types';
import { C } from '@/lib/theme';

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const customers = useCustomers();
  const settings = useSettings();
  const products = useProducts();
  const prices = usePrices();
  const invoices = useInvoices(id);
  const payments = usePayments(id);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const c = customers.data?.find((x) => x.id === id);

  const makeInvite = async () => {
    setBusy(true); setCopied(false);
    const { data, error } = await supabase.rpc('create_invite', { p_customer: id });
    setBusy(false);
    if (error) { Alert.alert(t('genericError')); return; }
    setCode(data as string);
  };

  const copy = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setCopied(true);
  };

  if (!c) return <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} />;

  const balance = invoices.data && payments.data ? balanceOf(invoices.data, payments.data) : null;
  const billingDay = c.billing_cycle_start_day ?? settings.data?.billing_cycle_start_day ?? 1;
  const today = todayIST();

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <StatusBanner />
      <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink }}>{c.name}</Text>
      <Text style={{ color: C.sub, marginBottom: 14, fontSize: 16 }}>{c.flat_no}{c.phone ? ` · ${c.phone}` : ''}</Text>

      <Card>
        <Text style={{ color: C.sub, fontWeight: '600' }}>{balance !== null && balance < 0 ? t('advance') : t('amountDue')}</Text>
        <Text style={{ fontSize: 26, fontWeight: '800', color: balance !== null && balance > 0 ? C.danger : C.ok, marginBottom: 10 }}>
          {balance === null ? '—' : money(Math.abs(balance))}
        </Text>
        <Btn label={t('billsPayments')} onPress={() => router.push({ pathname: '/billing/[id]', params: { id: c.id } })} />
      </Card>

      <DailyOrder customerId={c.id} title={t('dailyOrder')} />

      <Card>
        <Heading>{t('prices')}</Heading>
        {(products.data ?? []).filter((p) => p.active).map((p) => {
          const current = priceOn(prices.data ?? [], c.id, p.id, today);
          const common = priceOn(prices.data ?? [], null, p.id, today);
          return (
            <View key={p.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => setEditing(editing === p.id ? null : p.id)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: C.ink, fontSize: 15, flex: 1 }}>{p.name}</Text>
                {current !== common ? <Badge text={t('specialPrice')} tone="warn" /> : null}
                <Text style={{ color: C.primary, fontWeight: '700', marginLeft: 10 }}>{current === null ? '—' : money(current)} / {p.unit} ✎</Text>
              </Pressable>
              {editing === p.id ? (
                <PriceEditor product={p} customerId={c.id} prices={prices.data ?? []} billingDay={billingDay} onDone={() => setEditing(null)} />
              ) : null}
            </View>
          );
        })}
      </Card>

      {settings.data ? <Timing key={c.id} customer={c} settings={settings.data} /> : null}

      <Card>
        <Heading>{t('inviteCode')}</Heading>
        {code ? (
          <View>
            <Text selectable style={{ fontSize: 20, fontWeight: '800', letterSpacing: 1, color: C.primary, marginBottom: 6 }}>{code}</Text>
            <Text style={{ color: C.sub, marginBottom: 10 }}>{t('inviteShown')}</Text>
            <Btn label={copied ? t('copied') : t('copy')} onPress={copy} />
          </View>
        ) : <Btn label={t('makeInvite')} kind="ghost" onPress={makeInvite} busy={busy} />}
      </Card>
    </ScrollView>
  );
}

/** This customer's own cutoff and billing day; null columns mean "use the common setting". */
function Timing({ customer, settings }: { customer: Customer; settings: Settings }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const online = useOnline();
  const [ownCutoff, setOwnCutoff] = useState(customer.cutoff_time !== null || customer.cutoff_days_before !== null);
  const [cutoff, setCutoff] = useState({
    time: customer.cutoff_time ?? settings.cutoff_time,
    daysBefore: customer.cutoff_days_before ?? settings.cutoff_days_before,
  });
  const [ownDay, setOwnDay] = useState(customer.billing_cycle_start_day !== null);
  const [day, setDay] = useState(customer.billing_cycle_start_day ?? settings.billing_cycle_start_day);
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const choices = [{ key: 'common', label: t('useDefault') }, { key: 'own', label: t('ownSetting') }];

  const save = async () => {
    setState('busy');
    const { error } = await supabase.from('customers').update({
      cutoff_time: ownCutoff ? cutoff.time : null,
      cutoff_days_before: ownCutoff ? cutoff.daysBefore : null,
      billing_cycle_start_day: ownDay ? day : null,
    }).eq('id', customer.id);
    if (error) { setState('idle'); Alert.alert(t('genericError')); return; }
    setState('saved');
    qc.invalidateQueries({ queryKey: ['customers'] });
  };

  return (
    <Card>
      <Heading>{t('cutoffHeading')}</Heading>
      <Chips options={choices} value={ownCutoff ? 'own' : 'common'} onChange={(v) => { setOwnCutoff(v === 'own'); setState('idle'); }} />
      {ownCutoff ? <CutoffFields {...cutoff} onChange={(v) => { setCutoff(v); setState('idle'); }} /> : null}
      <Text style={s.label}>{t('billingDay')}</Text>
      <Chips options={choices} value={ownDay ? 'own' : 'common'} onChange={(v) => { setOwnDay(v === 'own'); setState('idle'); }} />
      {ownDay ? <BillingDayField day={day} onChange={(v) => { setDay(v); setState('idle'); }} /> : null}
      <Btn label={state === 'saved' ? t('saved') : t('save')} onPress={save} busy={state === 'busy'} disabled={!online} />
    </Card>
  );
}
