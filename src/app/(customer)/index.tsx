import React, { useMemo } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  useBillPreview, useInvoices, useMyCustomer, useMyDeliveries, usePayments, usePlan, useProducts, useSettings, useStandingOrders,
} from '@/lib/api';
import { MUT, type SetQtyVars } from '@/lib/query';
import { addDays, cutoffAt, firstOpenDate, formatDay, formatShort, formatTime, isPaused, periodFor, todayIST } from '@/lib/dates';
import { balanceOf, money } from '@/lib/billing';
import { Badge, Btn, Card, Heading, StatusBanner, Stepper } from '@/components/ui';
import { AddItem } from '@/components/AddItem';
import { DailyOrder } from '@/components/DailyOrder';
import { InvoiceCard } from '@/components/InvoiceCard';
import { C } from '@/lib/theme';

export default function CustomerHome() {
  const { profile, signOut, isAnonymous } = useAuth();
  const { t, lang, toggle } = useI18n();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const cid = profile?.customer_id ?? null;

  const me = useMyCustomer(cid);
  const settings = useSettings();
  const products = useProducts();
  const standing = useStandingOrders(cid);
  const from = todayIST();
  const to = addDays(from, 6);
  const deliveries = useMyDeliveries(from, to);
  const plan = usePlan(cid, from, to);
  const period = periodFor(from, me.data?.billing_cycle_start_day ?? settings.data?.billing_cycle_start_day ?? 1);
  const running = useBillPreview(cid, period.start, from);
  const invoices = useInvoices(cid);
  const payments = usePayments(cid);
  const balance = invoices.data && payments.data ? balanceOf(invoices.data, payments.data) : null;

  const setQty = useMutation<void, Error, SetQtyVars>({ mutationKey: MUT.setQty });

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(from, i)), [from]);
  const activeProducts = (products.data ?? []).filter((p) => p.active);

  const daysBefore = me.data?.cutoff_days_before ?? settings.data?.cutoff_days_before;
  const cutoffTime = me.data?.cutoff_time ?? settings.data?.cutoff_time;
  const cutoffFor = (date: string): Date | null =>
    daysBefore === undefined || !cutoffTime ? null : cutoffAt(date, daysBefore, cutoffTime);
  const appliesFrom = daysBefore === undefined || !cutoffTime ? undefined : firstOpenDate(from, daysBefore, cutoffTime);

  const confirmSignOut = () => {
    if (!isAnonymous) { signOut(); return; }
    Alert.alert(t('signOut'), t('signOutWarn'), [{ text: t('cancel'), style: 'cancel' }, { text: t('signOut'), style: 'destructive', onPress: () => signOut() }]);
  };

  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={deliveries.isRefetching} onRefresh={() => { qc.invalidateQueries(); }} />}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>🥛 {me.data?.name ?? t('appName')}</Text>
            {me.data ? <Text style={{ color: C.sub }}>{me.data.flat_no}</Text> : null}
          </View>
          <Text onPress={toggle} style={{ color: C.primary, fontWeight: '700', padding: 8 }}>{t('language')}</Text>
        </View>
      </View>
      <StatusBanner />

      <View style={{ padding: 14 }}>
        <Card>
          <Text style={{ color: C.sub, fontWeight: '600' }}>{balance !== null && balance < 0 ? t('advance') : t('amountDue')}</Text>
          <Text style={{ fontSize: 28, fontWeight: '800', color: balance !== null && balance > 0 ? C.danger : C.ok }}>
            {balance === null ? '—' : money(Math.abs(balance))}
          </Text>
          {running.data && running.data.total > 0 ? (
            <Text style={{ color: C.sub, marginTop: 4 }}>{t('thisPeriod')}: {money(running.data.total)}</Text>
          ) : null}
        </Card>

        {cid ? <DailyOrder customerId={cid} title={t('myDailyOrder')} appliesFrom={appliesFrom} /> : null}

        <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink, marginVertical: 8 }}>{t('upcoming')}</Text>
        {days.map((date) => {
          const cutoff = cutoffFor(date);
          const closed = cutoff ? Date.now() >= cutoff.getTime() : false;
          const rows = activeProducts.map((p) => {
            const d = deliveries.data?.find((x) => x.product_id === p.id && x.delivery_date === date);
            const order = standing.data?.find((s) => s.product_id === p.id);
            // Open days follow the order as it is now; closed days follow what it was at the cutoff.
            const fromOrder = order && !isPaused(order, date) ? order.quantity : 0;
            const fromPlan = plan.data?.find((x) => x.product_id === p.id && x.delivery_date === date)?.quantity;
            return { p, d, qty: d ? Number(d.quantity) : closed ? fromPlan ?? fromOrder : fromOrder };
          }).filter((r) => r.d || r.qty > 0);
          if (closed && rows.length === 0) return null;
          return (
            <Card key={date}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{formatDay(date, lang)}</Text>
                {closed ? <Badge text={t('cutoffPassed')} tone="muted" />
                  : cutoff ? <Text style={{ color: C.sub, fontSize: 12 }}>{t('changeBefore', { t: formatTime(cutoff.toISOString(), lang) })}</Text> : null}
              </View>
              {rows.length === 0 ? <Text style={{ color: C.sub, marginTop: 8 }}>{t('noDelivery')}</Text> : null}
              {rows.map(({ p, d, qty }) => (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontSize: 15, color: C.ink }}>{p.name}</Text>
                    {d ? (d.status === 'approved' ? <Badge text={t('approved')} tone="ok" /> : d.source === 'customer' ? <Badge text={t('notReviewed')} tone="warn" /> : null) : null}
                  </View>
                  <Stepper
                    value={qty}
                    unit={p.unit}
                    disabled={closed}
                    onChange={(v) => cid && setQty.mutate({ as: 'customer', customer_id: cid, product_id: p.id, delivery_date: date, quantity: v })}
                  />
                </View>
              ))}
              {closed ? null : (
                <AddItem
                  products={activeProducts.filter((p) => !rows.some((r) => r.p.id === p.id))}
                  onAdd={(p) => cid && setQty.mutate({ as: 'customer', customer_id: cid, product_id: p.id, delivery_date: date, quantity: 1 })}
                />
              )}
            </Card>
          );
        })}

        <View style={{ marginTop: 8 }}>
          <Heading>{t('bills')}</Heading>
          {(invoices.data ?? []).map((i) => <InvoiceCard key={i.id} invoice={i} />)}
          {invoices.data?.length === 0 ? <Text style={{ color: C.sub, marginBottom: 12 }}>{t('noBills')}</Text> : null}
          {payments.data?.length ? (
            <Card>
              <Heading>{t('payments')}</Heading>
              {payments.data.map((p) => (
                <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ color: C.sub }}>{formatShort(p.paid_on, lang)} · {t(p.method)}</Text>
                  <Text style={{ color: C.ink, fontWeight: '700' }}>{money(Number(p.amount))}</Text>
                </View>
              ))}
            </Card>
          ) : null}
        </View>
        <Btn label={t('signOut')} kind="ghost" onPress={confirmSignOut} style={{ marginTop: 16 }} />
      </View>
    </ScrollView>
  );
}
