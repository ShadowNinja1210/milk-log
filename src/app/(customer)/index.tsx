import React, { useMemo } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useMyCustomer, useMyDeliveries, useProducts, useSettings, useStandingOrders } from '@/lib/api';
import { MUT, type SetQtyVars, type StandingVars } from '@/lib/query';
import { addDays, cutoffAt, formatDay, formatTime, todayIST } from '@/lib/dates';
import { Badge, Btn, Card, StatusBanner, Stepper } from '@/components/ui';
import { C } from '@/lib/theme';

export default function CustomerHome() {
  const { profile, signOut, isAnonymous } = useAuth();
  const { t, lang, toggle } = useI18n();
  const insets = useSafeAreaInsets();
  const cid = profile?.customer_id ?? null;

  const me = useMyCustomer(cid);
  const settings = useSettings();
  const products = useProducts();
  const standing = useStandingOrders(cid);
  const from = todayIST();
  const to = addDays(from, 6);
  const deliveries = useMyDeliveries(from, to);

  const setQty = useMutation<void, Error, SetQtyVars>({ mutationKey: MUT.setQty as unknown as string[] });
  const setStanding = useMutation<void, Error, StandingVars>({ mutationKey: MUT.standing as unknown as string[] });

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(from, i)), [from]);
  const activeProducts = (products.data ?? []).filter((p) => p.active);

  const cutoffFor = (date: string): Date | null => {
    const s = settings.data;
    if (!s) return null;
    return cutoffAt(date, me.data?.cutoff_days_before ?? s.cutoff_days_before, me.data?.cutoff_time ?? s.cutoff_time);
  };

  const confirmSignOut = () => {
    if (!isAnonymous) { signOut(); return; }
    Alert.alert(t('signOut'), t('signOutWarn'), [{ text: t('cancel'), style: 'cancel' }, { text: t('signOut'), style: 'destructive', onPress: () => signOut() }]);
  };

  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={deliveries.isRefetching} onRefresh={() => { deliveries.refetch(); standing.refetch(); }} />}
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
          <Text style={{ fontWeight: '700', fontSize: 16, color: C.ink }}>{t('myDailyOrder')}</Text>
          {activeProducts.map((p) => {
            const q = Number(standing.data?.find((s) => s.product_id === p.id)?.quantity ?? 0);
            return (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                <Text style={{ fontSize: 15, color: C.ink }}>{p.name}</Text>
                <Stepper value={q} unit={p.unit} onChange={(v) => cid && setStanding.mutate({ customer_id: cid, product_id: p.id, quantity: v })} />
              </View>
            );
          })}
        </Card>

        <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink, marginVertical: 8 }}>{t('upcoming')}</Text>
        {days.map((date) => {
          const cutoff = cutoffFor(date);
          const closed = cutoff ? Date.now() >= cutoff.getTime() : false;
          const rows = activeProducts.map((p) => {
            const d = deliveries.data?.find((x) => x.product_id === p.id && x.delivery_date === date);
            const planned = Number(standing.data?.find((s) => s.product_id === p.id)?.quantity ?? 0);
            return { p, d, qty: d ? Number(d.quantity) : planned };
          }).filter((r) => r.d || r.qty > 0);
          if (rows.length === 0) return null;
          return (
            <Card key={date}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{formatDay(date, lang)}</Text>
                {closed ? <Badge text={t('cutoffPassed')} tone="muted" />
                  : cutoff ? <Text style={{ color: C.sub, fontSize: 12 }}>{t('changeBefore', { t: formatTime(cutoff.toISOString(), lang) })}</Text> : null}
              </View>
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
            </Card>
          );
        })}
        <Btn label={t('signOut')} kind="ghost" onPress={confirmSignOut} style={{ marginTop: 16 }} />
      </View>
    </ScrollView>
  );
}
