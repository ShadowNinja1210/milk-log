import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { fetchHistory, useDayDeliveries, useHistoryCounts, useProducts } from '@/lib/api';
import { AddItem } from '@/components/AddItem';
import { MUT, type ApproveVars, type GenerateVars, type SetQtyVars } from '@/lib/query';
import { addDays, formatDay, formatTime, todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Badge, Btn, Card, StatusBanner, Stepper, fmtQty, useOnline } from '@/components/ui';
import type { DeliveryRow, HistoryRow } from '@/lib/types';
import { C } from '@/lib/theme';

type Group = { customer_id: string; name: string; flat_no: string; order: number; rows: DeliveryRow[] };

const ACTOR = { milkman: 'byMilkman', customer: 'byCustomer', system: 'bySystem' } as Record<string, 'byMilkman' | 'byCustomer' | 'bySystem'>;

export default function Today() {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [date, setDate] = useState(todayIST());
  const q = useDayDeliveries(date);
  const hist = useHistoryCounts(date);
  const products = useProducts();
  const [historyFor, setHistoryFor] = useState<{ row: DeliveryRow; items: HistoryRow[] | null } | null>(null);

  const setQty = useMutation<void, Error, SetQtyVars>({ mutationKey: MUT.setQty });
  const approve = useMutation<void, Error, ApproveVars>({ mutationKey: MUT.approve });
  const generate = useMutation<number, Error, GenerateVars>({ mutationKey: MUT.generate });

  // Create today's list from the daily orders the first time it is opened. Once any
  // automatic row exists, orders added later only come in through the button.
  const online = useOnline();
  const { mutate: createList } = useMutation<number, Error, GenerateVars>({ mutationKey: MUT.generate });
  const checked = useRef('');
  useEffect(() => {
    if (!online || date !== todayIST() || !q.isSuccess || q.isFetching || checked.current === date) return;
    checked.current = date;
    if (!q.data.some((r) => r.source === 'auto')) createList({ date });
  }, [online, date, q.isSuccess, q.isFetching, q.data, createList]);

  const groups = useMemo<Group[]>(() => {
    const m = new Map<string, Group>();
    for (const r of q.data ?? []) {
      let g = m.get(r.customer_id);
      if (!g) { g = { customer_id: r.customer_id, name: r.customers?.name ?? '?', flat_no: r.customers?.flat_no ?? '', order: r.customers?.route_order ?? 0, rows: [] }; m.set(r.customer_id, g); }
      g.rows.push(r);
    }
    const list = [...m.values()];
    list.forEach((g) => g.rows.sort((a, b) => (a.products?.name ?? '').localeCompare(b.products?.name ?? '')));
    return list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }, [q.data]);

  const totals = useMemo(() => {
    const m = new Map<string, { name: string; unit: string; qty: number }>();
    for (const r of q.data ?? []) {
      const k = r.product_id;
      const e = m.get(k) ?? { name: r.products?.name ?? '?', unit: r.products?.unit ?? '', qty: 0 };
      e.qty += r.quantity; m.set(k, e);
    }
    return [...m.values()];
  }, [q.data]);

  const unreviewed = (q.data ?? []).filter((r) => r.status === 'not_reviewed');

  const openHistory = async (row: DeliveryRow) => {
    setHistoryFor({ row, items: null });
    try { setHistoryFor({ row, items: await fetchHistory(row.id) }); } catch { setHistoryFor(null); Alert.alert(t('genericError')); }
  };

  const onGenerate = async () => {
    try {
      const n = await generate.mutateAsync({ date });
      Alert.alert(t('generated', { n }));
    } catch { Alert.alert(t('genericError')); }
  };

  const statusText = (s: string | null) => (s === 'approved' ? t('approved') : t('notReviewed'));

  const renderGroup = ({ item: g }: { item: Group }) => (
    <Card>
      <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>{g.name} <Text style={{ color: C.sub, fontWeight: '500' }}>· {g.flat_no}</Text></Text>
      {g.rows.map((r) => {
        const edited = r.source === 'customer' && r.status === 'not_reviewed';
        return (
          <View key={r.id} style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ fontSize: 15, color: C.ink }}>{r.products?.name}</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                {r.status === 'approved'
                  ? <Badge text={t('approved')} tone="ok" />
                  : <Badge text={edited ? t('editedByCustomer') : `${t('autoLogged')} · ${t('notReviewed')}`} tone="warn" />}
                {(hist.data?.[r.id] ?? 0) >= 3 ? (
                  <Pressable onPress={() => openHistory(r)} hitSlop={8}><Badge text={`🕘 ${t('history')} (${(hist.data?.[r.id] ?? 1) - 1})`} tone="muted" /></Pressable>
                ) : null}
              </View>
            </View>
            <Stepper
              value={r.quantity}
              unit={r.products?.unit}
              onChange={(v) => setQty.mutate({ as: 'milkman', customer_id: r.customer_id, product_id: r.product_id, delivery_date: date, quantity: v })}
            />
          </View>
        );
      })}
      <AddItem
        products={(products.data ?? []).filter((p) => p.active && !g.rows.some((r) => r.product_id === p.id))}
        onAdd={(p) => setQty.mutate({
          as: 'milkman', customer_id: g.customer_id, product_id: p.id, delivery_date: date, quantity: 1,
          labels: { customers: { name: g.name, flat_no: g.flat_no, route_order: g.order }, products: { name: p.name, unit: p.unit } },
        })}
      />
      {g.rows.some((r) => r.status === 'not_reviewed') ? (
        <Btn kind="ghost" label={t('approve')} style={{ marginTop: 12, minHeight: 40 }}
          onPress={() => approve.mutate({ ids: g.rows.filter((r) => r.status === 'not_reviewed').map((r) => r.id) })} />
      ) : null}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => setDate(addDays(date, -1))} hitSlop={12}><Text style={{ fontSize: 30, color: C.primary }}>‹</Text></Pressable>
          <Pressable onPress={() => setDate(todayIST())}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: C.ink, textAlign: 'center' }}>{date === todayIST() ? `${t('today')} · ` : ''}{formatDay(date, lang)}</Text>
          </Pressable>
          <Pressable onPress={() => setDate(addDays(date, 1))} hitSlop={12}><Text style={{ fontSize: 30, color: C.primary }}>›</Text></Pressable>
        </View>
        {totals.length > 0 ? (
          <Text style={{ marginTop: 6, textAlign: 'center', color: C.sub, fontWeight: '600' }}>
            {t('total')}: {totals.map((x) => `${x.name} ${fmtQty(x.qty)} ${x.unit}`).join(' · ')}
          </Text>
        ) : null}
      </View>
      <StatusBanner />
      {q.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} /> : (
        <FlatList
          data={groups}
          keyExtractor={(g) => g.customer_id}
          renderItem={renderGroup}
          contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
          ListHeaderComponent={
            <View style={{ gap: 8, marginBottom: 12 }}>
              <Btn label={t('generateList')} kind="ghost" onPress={onGenerate} busy={generate.isPending} />
              {unreviewed.length > 0 ? <Btn label={`${t('approveAll')} (${unreviewed.length})`} onPress={() => approve.mutate({ ids: unreviewed.map((r) => r.id) })} /> : null}
            </View>
          }
          ListEmptyComponent={<Text style={{ textAlign: 'center', color: C.sub, marginTop: 30 }}>{t('noDeliveries')}</Text>}
        />
      )}
      <Modal visible={!!historyFor} transparent animationType="slide" onRequestClose={() => setHistoryFor(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }} onPress={() => setHistoryFor(null)}>
          <Pressable style={{ backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: 32, maxHeight: '70%' }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.ink, marginBottom: 10 }}>{historyFor?.row.customers?.name} · {historyFor?.row.products?.name}</Text>
            <ScrollView style={{ flexShrink: 1 }}>
              {historyFor?.items === null ? <ActivityIndicator color={C.primary} /> : (historyFor?.items ?? []).map((h) => (
                <View key={h.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: C.line }}>
                  <Text style={{ color: C.ink, fontSize: 15 }}>
                    {h.old_quantity === null ? `→ ${fmtQty(Number(h.new_quantity))}` : h.old_quantity !== h.new_quantity ? `${fmtQty(Number(h.old_quantity))} → ${fmtQty(Number(h.new_quantity))}` : `${statusText(h.old_status)} → ${statusText(h.new_status)}`}
                    <Text style={{ color: C.sub }}>  · {t(ACTOR[h.actor_role] ?? 'bySystem')}</Text>
                  </Text>
                  <Text style={{ color: C.sub, fontSize: 12 }}>{formatTime(h.changed_at, lang)}</Text>
                </View>
              ))}
            </ScrollView>
            <Btn label={t('cancel')} kind="ghost" onPress={() => setHistoryFor(null)} style={{ marginTop: 12 }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
