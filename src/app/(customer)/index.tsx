import React, { useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  useBillPreview, useInvoices, useMyCustomer, useMyDeliveries, usePayments, usePlan, useProducts, useSettings, useStandingOrders,
} from '@/lib/api';
import { MUT, type SetQtyVars } from '@/lib/query';
import { addDays, cutoffAt, firstOpenDate, formatDay, formatShort, formatTime, isPaused, periodFor, todayIST } from '@/lib/dates';
import { balanceOf, money } from '@/lib/billing';
import { AppBar, Btn, Card, Expander, Grid, Hint, Icon, LinkBtn, Pill, SectionTitle, StatusBanner, Tile } from '@/components/ui';
import { UpdateCard } from '@/components/UpdateCard';
import { QtyLines, QtySheet } from '@/components/QtySheet';
import { DailyOrder } from '@/components/DailyOrder';
import { InvoiceCard } from '@/components/InvoiceCard';
import { C } from '@/lib/theme';

export default function CustomerHome() {
  const { profile, signOut, isAnonymous } = useAuth();
  const { t, lang, toggle } = useI18n();
  const qc = useQueryClient();
  const cid = profile?.customer_id ?? null;
  const [allDays, setAllDays] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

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

  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(from, i)), [from]);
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

  const days = dates.map((date) => {
    const cutoff = cutoffFor(date);
    const closed = cutoff ? Date.now() >= cutoff.getTime() : false;
    const rows = activeProducts.map((p) => {
      const d = deliveries.data?.find((x) => x.product_id === p.id && x.delivery_date === date);
      const order = standing.data?.find((s) => s.product_id === p.id);
      // Open days follow the order as it is now; closed days follow what it was at the cutoff.
      const fromOrder = order && !isPaused(order, date) ? order.quantity : 0;
      const fromPlan = plan.data?.find((x) => x.product_id === p.id && x.delivery_date === date)?.quantity;
      return { id: p.id, name: p.name, unit: p.unit, d, qty: d ? Number(d.quantity) : closed ? fromPlan ?? fromOrder : fromOrder };
    }).filter((r) => r.d || r.qty > 0);
    return { date, cutoff, closed, rows };
  }).filter((day) => !(day.closed && day.rows.length === 0));

  const open = days.find((d) => d.date === editing);
  const dayName = (date: string) => (date === from ? t('today') : date === addDays(from, 1) ? t('tomorrow') : formatDay(date, lang));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={me.data?.name ?? t('appName')} subtitle={me.data?.flat_no}
        right={<Btn small kind="soft" icon="translate" label={t('language')} onPress={toggle} />} />
      <StatusBanner />
      <UpdateCard />
      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={deliveries.isRefetching} onRefresh={() => { qc.invalidateQueries(); }} />}
      >
        <Hint id="customer" text={t('myHint')} />
        <Grid>
          <Tile solid icon="wallet" style={{ flex: 1.3 }}
            label={balance !== null && balance < 0 ? t('advance') : t('youOwe')}
            value={balance === null ? '—' : money(Math.abs(balance))} />
          <Tile icon="calendar-month" label={t('thisPeriod')} value={running.data ? money(running.data.total) : '—'} />
        </Grid>

        <SectionTitle title={t('upcoming')} />
        {(allDays ? days : days.slice(0, 3)).map(({ date, cutoff, closed, rows }) => (
          <Card key={date} onPress={closed ? undefined : () => setEditing(date)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{dayName(date)}</Text>
                <Text style={{ fontSize: 14, color: C.sub }}>
                  {closed ? formatDay(date, lang) : cutoff ? t('changeBefore', { t: formatTime(cutoff.toISOString(), lang) }) : ''}
                </Text>
              </View>
              {closed ? <Pill tone="muted" icon="lock-outline" text={t('cutoffPassed')} />
                : <Btn small kind="soft" icon="pencil" label={t('change')} onPress={() => setEditing(date)} />}
            </View>
            {rows.length === 0 ? <Text style={{ color: C.sub, fontSize: 17 }}>{t('noDelivery')}</Text> : <QtyLines items={rows} />}
            {rows.some((r) => r.d && r.d.source === 'customer' && r.d.status !== 'approved') ? (
              <View style={{ marginTop: 12 }}><Pill tone="ok" icon="check-all" text={t('sent')} /></View>
            ) : null}
          </Card>
        ))}
        {allDays || days.length <= 3 ? null : <LinkBtn icon="chevron-down" label={t('moreDays')} onPress={() => setAllDays(true)} />}

        {cid ? <DailyOrder customerId={cid} title={t('myDailyOrder')} desc={t('dailyDesc')} appliesFrom={appliesFrom} /> : null}

        <Expander icon="file-document-outline" label={t('seeBills')}>
          {(invoices.data ?? []).map((i) => <InvoiceCard key={i.id} invoice={i} />)}
          {invoices.data?.length === 0 ? <Text style={{ color: C.sub, marginBottom: 12, fontSize: 16 }}>{t('noBills')}</Text> : null}
          {payments.data?.length ? (
            <Card>
              <SectionTitle title={t('payments')} />
              {payments.data.map((p) => (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <Icon name="check-circle-outline" size={20} color={C.ok} />
                  <Text style={{ flex: 1, color: C.sub, fontSize: 16 }}>{formatShort(p.paid_on, lang)} · {t(p.method)}</Text>
                  <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{money(Number(p.amount))}</Text>
                </View>
              ))}
            </Card>
          ) : null}
        </Expander>
        <Btn icon="logout" label={t('signOut')} kind="ghost" onPress={confirmSignOut} style={{ marginTop: 16 }} />
      </ScrollView>

      {open && cid ? (
        <QtySheet
          title={dayName(open.date)}
          subtitle={formatDay(open.date, lang)}
          items={open.rows}
          extras={activeProducts.filter((p) => !open.rows.some((r) => r.id === p.id))}
          onSave={(changes) => {
            for (const c of changes) setQty.mutate({ as: 'customer', customer_id: cid, product_id: c.product_id, delivery_date: open.date, quantity: c.quantity });
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}
