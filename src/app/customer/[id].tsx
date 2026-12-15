import React, { useState } from 'react';
import { Alert, Linking, ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useQueryClient } from '@tanstack/react-query';
import { useCustomers, useInvoices, usePayments, usePrices, useProducts, useSettings } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { balanceOf, money, priceOn } from '@/lib/billing';
import { todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { inviteLink } from '@/lib/invite';
import {
  AppBar, Btn, Card, Chips, Expander, Grid, IconBox, LinkBtn, Loading, Pill, SectionTitle, Sheet, StatusBanner, Tile, productIcon, s, useOnline, useUnit,
} from '@/components/ui';
import { DailyOrder } from '@/components/DailyOrder';
import { PriceEditor } from '@/components/PriceEditor';
import { BillingDayField, CutoffFields } from '@/components/TimingFields';
import type { Customer, Product, Settings } from '@/lib/types';
import { C } from '@/lib/theme';

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const unitName = useUnit();
  const customers = useCustomers();
  const settings = useSettings();
  const products = useProducts();
  const prices = usePrices();
  const invoices = useInvoices(id);
  const payments = usePayments(id);
  const [editing, setEditing] = useState<Product | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const c = customers.data?.find((x) => x.id === id);

  const makeInvite = async () => {
    setBusy(true); setCopied(false);
    const { data, error } = await supabase.rpc('create_invite', { p_customer: id });
    setBusy(false);
    if (error) { Alert.alert(t('inviteMakeFailed')); return; }
    setCode(data as string);
  };

  const message = code ? t('inviteMessage', { link: inviteLink(code), code }) : '';

  const copy = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(message);
    setCopied(true);
  };

  if (!c) return <View style={{ flex: 1, backgroundColor: C.bg }}><AppBar title={t('customers')} onBack={() => router.back()} /><Loading /></View>;

  const balance = invoices.data && payments.data ? balanceOf(invoices.data, payments.data) : null;
  const billingDay = c.billing_cycle_start_day ?? settings.data?.billing_cycle_start_day ?? 1;
  const today = todayIST();

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={c.name} subtitle={c.phone ? `${c.flat_no} · ${c.phone}` : c.flat_no} onBack={() => router.back()} />
      <StatusBanner />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 48 }}>
        <Grid>
          <Tile
            icon="wallet" style={{ flex: 1.6 }}
            label={balance !== null && balance < 0 ? t('advance') : t('amountDue')}
            tone={balance !== null && balance > 0 ? 'danger' : 'primary'}
            value={balance === null ? '—' : money(Math.abs(balance))}
            note={t('billsPayments')}
            onPress={() => router.push({ pathname: '/billing/[id]', params: { id: c.id } })}
          />
          {c.phone ? (
            <Tile icon="phone" label={t('call')} onPress={() => { Linking.openURL(`tel:${c.phone}`).catch(() => {}); }}
              value={<View style={{ alignItems: 'center', paddingTop: 4 }}><IconBox name="phone" /></View>} />
          ) : null}
        </Grid>

        <DailyOrder customerId={c.id} title={t('dailyOrder')} desc={t('dailyDesc')} />

        <Card>
          <SectionTitle icon="cellphone-key" title={t('inviteCode')} desc={t('loginDesc')} />
          {code ? (
            <View>
              <Text selectable style={{ fontSize: 22, fontWeight: '800', letterSpacing: 1, color: C.primary, marginBottom: 8, textAlign: 'center' }}>{code}</Text>
              <Text style={{ color: C.sub, marginBottom: 12, fontSize: 15 }}>{t('inviteShown')}</Text>
              <Btn kind="whatsapp" icon="whatsapp" label={t('send')} onPress={() => { Share.share({ message }); }} />
              <LinkBtn icon={copied ? 'check' : 'content-copy'} label={copied ? t('copied') : t('copy')} onPress={copy} />
            </View>
          ) : <Btn kind="soft" icon="key-plus" label={t('makeInvite')} onPress={makeInvite} busy={busy} />}
        </Card>

        <Expander icon="tune-variant" label={t('moreSettings')}>
          <Card>
            <SectionTitle icon="tag-multiple" title={t('prices')} />
            {(products.data ?? []).filter((p) => p.active).map((p) => {
              const current = priceOn(prices.data ?? [], c.id, p.id, today);
              const common = priceOn(prices.data ?? [], null, p.id, today);
              return (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
                  <IconBox name={productIcon(p.unit)} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: C.ink, fontSize: 17, fontWeight: '700' }}>{p.name}</Text>
                    <Text style={{ color: C.sub, fontSize: 16 }}>{current === null ? t('noRate') : `${money(current)} / ${unitName(p.unit)}`}</Text>
                    {current !== common ? <Pill tone="warn" text={t('specialPrice')} /> : null}
                  </View>
                  <Btn small kind="soft" icon="pencil" label={t('change')} onPress={() => setEditing(p)} />
                </View>
              );
            })}
          </Card>
          {settings.data ? <Timing key={c.id} customer={c} settings={settings.data} /> : null}
        </Expander>
      </ScrollView>

      {editing ? (
        <Sheet title={editing.name} subtitle={c.name} onClose={() => setEditing(null)}>
          <PriceEditor product={editing} customerId={c.id} prices={prices.data ?? []} billingDay={billingDay} onDone={() => setEditing(null)} />
        </Sheet>
      ) : null}
    </View>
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
      <SectionTitle icon="clock-outline" title={t('cutoffHeading')} />
      <Chips options={choices} value={ownCutoff ? 'own' : 'common'} onChange={(v) => { setOwnCutoff(v === 'own'); setState('idle'); }} />
      {ownCutoff ? <CutoffFields {...cutoff} onChange={(v) => { setCutoff(v); setState('idle'); }} /> : null}
      <Text style={s.label}>{t('billingDay')}</Text>
      <Chips options={choices} value={ownDay ? 'own' : 'common'} onChange={(v) => { setOwnDay(v === 'own'); setState('idle'); }} />
      {ownDay ? (
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <BillingDayField day={day} onChange={(v) => { setDay(v); setState('idle'); }} />
        </View>
      ) : null}
      <Btn icon="check" label={state === 'saved' ? t('saved') : t('save')} onPress={save} busy={state === 'busy'} disabled={!online} />
    </Card>
  );
}
