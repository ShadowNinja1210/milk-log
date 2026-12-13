import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useBillPreview, useCustomers, useInvoices, usePayments, useSettings } from '@/lib/api';
import { balanceOf, billMessage, money } from '@/lib/billing';
import { addDays, formatShort, periodFor, todayIST, type Period } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { MUT, type PayVars } from '@/lib/query';
import { useI18n } from '@/lib/i18n';
import {
  AppBar, Btn, Card, Chips, DateStepper, Expander, Field, Grid, IconBox, LinkBtn, Loading, Pill, SectionTitle, Sheet, StatusBanner, Tile, useOnline, useUnit,
} from '@/components/ui';
import { BillLines, InvoiceCard } from '@/components/InvoiceCard';
import type { Invoice, PayMethod } from '@/lib/types';
import { C } from '@/lib/theme';

export default function Billing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const unitName = useUnit();
  const qc = useQueryClient();
  const online = useOnline();
  const today = todayIST();

  const customer = useCustomers().data?.find((c) => c.id === id);
  const settings = useSettings().data;
  const invoices = useInvoices(id);
  const payments = usePayments(id);
  const billingDay = customer?.billing_cycle_start_day ?? settings?.billing_cycle_start_day ?? 1;

  // Until the milkman picks other dates, show the last finished cycle.
  const [picked, setPicked] = useState<Period | null>(null);
  const period = picked ?? periodFor(addDays(periodFor(today, billingDay).start, -1), billingDay);
  const preview = useBillPreview(id, period.start, period.end);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  if (!customer || !settings) {
    return <View style={{ flex: 1, backgroundColor: C.bg }}><AppBar title={t('billsPayments')} onBack={() => router.back()} /><Loading /></View>;
  }

  const balance = invoices.data && payments.data ? balanceOf(invoices.data, payments.data) : null;
  const overlaps = (invoices.data ?? []).some((i) => i.period_start <= period.end && i.period_end >= period.start);
  const bill = preview.data;

  const refreshBills = () => {
    for (const key of ['invoices', 'balances', 'payments']) qc.invalidateQueries({ queryKey: [key] });
  };

  const create = () => {
    if (!bill) return;
    Alert.alert(t('createBillConfirm', { a: money(bill.total) }), `${formatShort(period.start, lang)} – ${formatShort(period.end, lang)}`, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('createBill'),
        onPress: async () => {
          setCreating(true);
          const { error } = await supabase.rpc('generate_invoice', { p_customer: id, p_start: period.start, p_end: period.end });
          setCreating(false);
          if (error) Alert.alert(error.message.includes('period_overlaps') ? t('periodBilled') : t('genericError'));
          refreshBills();
        },
      },
    ]);
  };

  const remove = (table: 'invoices' | 'payments', rowId: string, question: string) => {
    Alert.alert(question, undefined, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from(table).delete().eq('id', rowId);
          if (error) Alert.alert(t('genericError'));
          refreshBills();
        },
      },
    ]);
  };

  const message = (invoice: Invoice, due: number) => {
    const labels = { bill: t('bill'), billTotal: t('billTotal'), totalDue: t('totalDue'), advance: t('advance') };
    return billMessage(invoice, customer, due, lang, labels, t('appName'), unitName);
  };

  const copy = async (invoice: Invoice) => {
    if (balance === null) return;
    await Clipboard.setStringAsync(message(invoice, balance));
    setCopiedId(invoice.id);
  };

  // Opens the phone's share list; the milkman picks WhatsApp and the customer himself.
  const send = (invoice: Invoice) => {
    if (balance !== null) Share.share({ message: message(invoice, balance) });
  };

  const arrow = (dir: -1 | 1) => (
    <Btn small kind="soft" label={dir < 0 ? t('prevShort') : t('nextShort')}
      onPress={() => setPicked(periodFor(addDays(dir < 0 ? period.start : period.end, dir), billingDay))} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={customer.name} subtitle={`${t('billsPayments')} · ${customer.flat_no}`} onBack={() => router.back()} />
      <StatusBanner />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 48 }}>
        <Grid>
          <Tile solid icon="wallet" label={balance !== null && balance < 0 ? t('advance') : t('amountDue')}
            value={balance === null ? '—' : money(Math.abs(balance))} />
        </Grid>
        <Btn icon="cash-plus" label={t('addPayment')} onPress={() => setPaying(true)} style={{ marginBottom: 12 }} />

        <Card>
          <SectionTitle icon="file-document-edit-outline" title={t('billPeriod')} />
          <Text style={{ textAlign: 'center', fontSize: 18, fontWeight: '800', color: C.ink, marginBottom: 10 }}>
            {formatShort(period.start, lang)} – {formatShort(period.end, lang)}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
            {arrow(-1)}
            {arrow(1)}
          </View>
          <Expander icon="calendar-range" label={t('changeDates')}>
            <DateStepper label={t('from')} value={period.start} max={period.end} onChange={(start) => setPicked({ ...period, start })} />
            <DateStepper label={t('to')} value={period.end} min={period.start} onChange={(end) => setPicked({ ...period, end })} />
          </Expander>

          {preview.isLoading ? <ActivityIndicator color={C.primary} style={{ marginTop: 12 }} /> : null}
          {bill && bill.lines.length === 0 ? <Text style={{ color: C.sub, fontSize: 16, marginTop: 12 }}>{t('nothingToBill')}</Text> : null}
          {bill && bill.lines.length > 0 ? (
            <View style={{ marginTop: 14 }}>
              <BillLines lines={bill.lines} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 1, borderColor: C.line, paddingTop: 10, marginTop: 8 }}>
                <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>{t('billTotal')}</Text>
                <Text style={{ fontWeight: '800', fontSize: 26, color: C.ink }}>{money(bill.total)}</Text>
              </View>
              <Text style={{ color: C.sub, fontSize: 14, marginTop: 2 }}>{t('deliveryDays', { n: bill.delivery_days })}</Text>
              {bill.missing_price.length > 0 ? <Text style={{ color: C.danger, marginTop: 8 }}>{t('missingPrice', { p: bill.missing_price.join(', ') })}</Text> : null}
              {bill.unreviewed > 0 ? <Text style={{ color: C.warn, marginTop: 8 }}>{t('unreviewedWarn', { n: bill.unreviewed })}</Text> : null}
              {period.end >= today ? <Text style={{ color: C.warn, marginTop: 8 }}>{t('periodOpen')}</Text> : null}
              {overlaps ? <View style={{ marginTop: 10 }}><Pill tone="ok" icon="check" text={t('periodBilled')} /></View> : (
                <Btn
                  icon="file-check-outline"
                  label={t('createBill')}
                  style={{ marginTop: 12 }}
                  busy={creating}
                  disabled={!online || bill.missing_price.length > 0 || preview.isFetching}
                  onPress={create}
                />
              )}
            </View>
          ) : null}
        </Card>

        <SectionTitle title={t('bills')} />
        {(invoices.data ?? []).map((i) => (
          <InvoiceCard key={i.id} invoice={i}>
            <Btn kind="whatsapp" icon="whatsapp" label={t('send')} onPress={() => send(i)} disabled={balance === null} style={{ marginTop: 12 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <LinkBtn icon={copiedId === i.id ? 'check' : 'content-copy'} label={copiedId === i.id ? t('copied') : t('copy')} onPress={() => copy(i)} disabled={balance === null} />
              <LinkBtn icon="trash-can-outline" label={t('delete')} tone="danger" onPress={() => remove('invoices', i.id, t('deleteBillConfirm'))} disabled={!online} />
            </View>
          </InvoiceCard>
        ))}
        {invoices.data?.length === 0 ? <Text style={{ color: C.sub, marginBottom: 16, fontSize: 16 }}>{t('noBills')}</Text> : null}

        <SectionTitle title={t('payments')} />
        {(payments.data ?? []).map((p) => (
          <Card key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBox name="check-circle-outline" tone="ok" />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: C.ink, fontSize: 20 }}>{money(Number(p.amount))}</Text>
              <Text style={{ color: C.sub }}>{formatShort(p.paid_on, lang)} · {t(p.method)}{p.note ? ` · ${p.note}` : ''}</Text>
            </View>
            <LinkBtn icon="trash-can-outline" label={t('delete')} tone="danger" onPress={() => remove('payments', p.id, t('deletePaymentConfirm'))} disabled={!online} />
          </Card>
        ))}
        {payments.data?.length === 0 ? <Text style={{ color: C.sub, fontSize: 16 }}>{t('noPayments')}</Text> : null}
      </ScrollView>
      {paying ? <PaymentSheet customerId={id} onClose={() => setPaying(false)} /> : null}
    </View>
  );
}

function PaymentSheet({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const { t } = useI18n();
  const today = todayIST();
  const pay = useMutation<void, Error, PayVars>({ mutationKey: MUT.pay });
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');
  const paid = Number(amount.replace(',', '.'));

  const save = () => {
    pay.mutate({ id: Crypto.randomUUID(), customer_id: customerId, amount: Math.round(paid * 100) / 100, paid_on: paidOn, method, note: note.trim() || null });
    onClose();
  };

  return (
    <Sheet title={t('addPayment')} onClose={onClose}
      footer={<Btn icon="check" label={t('save')} onPress={save} disabled={!(Number.isFinite(paid) && paid > 0)} />}>
      <Field icon="currency-inr" label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" autoFocus />
      <Chips<PayMethod> options={[{ key: 'cash', label: t('cash'), icon: 'cash' }, { key: 'upi', label: t('upi'), icon: 'qrcode' }, { key: 'other', label: t('other'), icon: 'dots-horizontal' }]} value={method} onChange={setMethod} />
      <Expander icon="calendar" label={t('dateAndNote')}>
        <DateStepper label={t('paidOn')} value={paidOn} max={today} onChange={setPaidOn} />
        <Field label={t('note')} value={note} onChangeText={setNote} />
      </Expander>
    </Sheet>
  );
}
