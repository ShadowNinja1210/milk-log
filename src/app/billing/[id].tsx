import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useBillPreview, useCustomers, useInvoices, usePayments, useSettings } from '@/lib/api';
import { balanceOf, billMessage, money } from '@/lib/billing';
import { addDays, formatShort, periodFor, todayIST, type Period } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { MUT, type PayVars } from '@/lib/query';
import { useI18n } from '@/lib/i18n';
import { Btn, Card, Chips, DateStepper, Field, Heading, StatusBanner, useOnline } from '@/components/ui';
import { BillLines, InvoiceCard } from '@/components/InvoiceCard';
import type { Invoice, PayMethod } from '@/lib/types';
import { C } from '@/lib/theme';

export default function Billing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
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

  const pay = useMutation<void, Error, PayVars>({ mutationKey: MUT.pay });
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');

  if (!customer || !settings) return <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} />;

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

  const copy = async (invoice: Invoice) => {
    if (balance === null) return;
    const labels = { bill: t('bill'), billTotal: t('billTotal'), totalDue: t('totalDue'), advance: t('advance') };
    await Clipboard.setStringAsync(billMessage(invoice, customer, balance, lang, labels, t('appName')));
    setCopiedId(invoice.id);
  };

  const paid = Number(amount.replace(',', '.'));
  const addPayment = () => {
    pay.mutate({ id: Crypto.randomUUID(), customer_id: id, amount: Math.round(paid * 100) / 100, paid_on: paidOn, method, note: note.trim() || null });
    setAmount(''); setNote(''); setPaidOn(today);
  };

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <StatusBanner />
      <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{customer.name}</Text>
      <Text style={{ color: C.sub, marginBottom: 12 }}>{customer.flat_no}</Text>

      <Card>
        <Text style={{ color: C.sub, fontWeight: '600' }}>{balance !== null && balance < 0 ? t('advance') : t('amountDue')}</Text>
        <Text style={{ fontSize: 30, fontWeight: '800', color: balance !== null && balance > 0 ? C.danger : C.ok }}>
          {balance === null ? '—' : money(Math.abs(balance))}
        </Text>
      </Card>

      <Card>
        <Heading>{t('billPeriod')}</Heading>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <Btn label={`‹ ${t('previous')}`} kind="ghost" style={{ flex: 1 }} onPress={() => setPicked(periodFor(addDays(period.start, -1), billingDay))} />
          <Btn label={`${t('next')} ›`} kind="ghost" style={{ flex: 1 }} onPress={() => setPicked(periodFor(addDays(period.end, 1), billingDay))} />
        </View>
        <DateStepper label={t('from')} value={period.start} max={period.end} onChange={(start) => setPicked({ ...period, start })} />
        <DateStepper label={t('to')} value={period.end} min={period.start} onChange={(end) => setPicked({ ...period, end })} />

        {preview.isLoading ? <ActivityIndicator color={C.primary} /> : null}
        {bill && bill.lines.length === 0 ? <Text style={{ color: C.sub }}>{t('nothingToBill')}</Text> : null}
        {bill && bill.lines.length > 0 ? (
          <View>
            <BillLines lines={bill.lines} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: C.line, paddingTop: 8, marginTop: 4 }}>
              <Text style={{ fontWeight: '800', color: C.ink }}>{t('billTotal')}</Text>
              <Text style={{ fontWeight: '800', color: C.ink }}>{money(bill.total)}</Text>
            </View>
            <Text style={{ color: C.sub, fontSize: 12, marginTop: 4 }}>{t('deliveryDays', { n: bill.delivery_days })}</Text>
            {bill.missing_price.length > 0 ? <Text style={{ color: C.danger, marginTop: 8 }}>{t('missingPrice', { p: bill.missing_price.join(', ') })}</Text> : null}
            {bill.unreviewed > 0 ? <Text style={{ color: C.warn, marginTop: 8 }}>{t('unreviewedWarn', { n: bill.unreviewed })}</Text> : null}
            {period.end >= today ? <Text style={{ color: C.warn, marginTop: 8 }}>{t('periodOpen')}</Text> : null}
            {overlaps ? <Text style={{ color: C.sub, marginTop: 8 }}>{t('periodBilled')}</Text> : null}
            <Btn
              label={t('createBill')}
              style={{ marginTop: 12 }}
              busy={creating}
              disabled={!online || overlaps || bill.missing_price.length > 0 || preview.isFetching}
              onPress={create}
            />
          </View>
        ) : null}
      </Card>

      <Heading>{t('bills')}</Heading>
      {(invoices.data ?? []).map((i) => (
        <InvoiceCard key={i.id} invoice={i}>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Btn label={copiedId === i.id ? t('copied') : t('copyBill')} onPress={() => copy(i)} disabled={balance === null} style={{ flex: 2 }} />
            <Btn label={t('delete')} kind="ghost" onPress={() => remove('invoices', i.id, t('deleteBillConfirm'))} disabled={!online} style={{ flex: 1 }} />
          </View>
        </InvoiceCard>
      ))}
      {invoices.data?.length === 0 ? <Text style={{ color: C.sub, marginBottom: 12 }}>{t('noBills')}</Text> : null}

      <Card>
        <Heading>{t('addPayment')}</Heading>
        <Field label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Chips options={(['cash', 'upi', 'other'] as const).map((m) => ({ key: m, label: t(m) }))} value={method} onChange={setMethod} />
        <DateStepper label={t('paidOn')} value={paidOn} max={today} onChange={setPaidOn} />
        <Field label={t('note')} value={note} onChangeText={setNote} />
        <Btn label={t('save')} onPress={addPayment} disabled={!(Number.isFinite(paid) && paid > 0)} />
      </Card>

      <Heading>{t('payments')}</Heading>
      {(payments.data ?? []).map((p) => (
        <Card key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: C.ink, fontSize: 16 }}>{money(Number(p.amount))}</Text>
            <Text style={{ color: C.sub }}>{formatShort(p.paid_on, lang)} · {t(p.method)}{p.note ? ` · ${p.note}` : ''}</Text>
          </View>
          <Text
            accessibilityRole="button"
            onPress={online ? () => remove('payments', p.id, t('deletePaymentConfirm')) : undefined}
            style={{ color: C.danger, fontWeight: '700', padding: 8, opacity: online ? 1 : 0.4 }}
          >
            {t('delete')}
          </Text>
        </Card>
      ))}
      {payments.data?.length === 0 ? <Text style={{ color: C.sub }}>{t('noPayments')}</Text> : null}
    </ScrollView>
  );
}
