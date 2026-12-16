import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { fetchHistory, useDayDeliveries, useHistoryCounts, useProducts } from '@/lib/api';
import { MUT, type ApproveVars, type GenerateVars, type SetQtyVars } from '@/lib/query';
import { addDays, formatDay, formatTime, todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import {
  AppBar, Btn, Card, Empty, Grid, Hint, Icon, Loading, Pill, Sheet, StatusBanner, Tile, fmtQty, productIcon, useOnline, useUnit,
} from '@/components/ui';
import { UpdateCard } from '@/components/UpdateCard';
import { QtyLines, QtySheet } from '@/components/QtySheet';
import type { DeliveryRow, HistoryRow } from '@/lib/types';
import { C } from '@/lib/theme';

type Group = { customer_id: string; name: string; flat_no: string; order: number; rows: DeliveryRow[] };

const ACTOR = { milkman: 'byMilkman', customer: 'byCustomer', system: 'bySystem' } as Record<string, 'byMilkman' | 'byCustomer' | 'bySystem'>;

/** Only a change made by the customer needs the milkman's OK. */
const needsCheck = (r: DeliveryRow) => r.source === 'customer' && r.status === 'not_reviewed';

export default function Today() {
  const { t, lang } = useI18n();
  const unitName = useUnit();
  const [date, setDate] = useState(todayIST());
  const q = useDayDeliveries(date);
  const hist = useHistoryCounts(date);
  const products = useProducts();
  const [editing, setEditing] = useState<string | null>(null);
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
      const e = m.get(r.product_id) ?? { name: r.products?.name ?? '?', unit: r.products?.unit ?? '', qty: 0 };
      e.qty += r.quantity; m.set(r.product_id, e);
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty);
  }, [q.data]);

  const changed = (q.data ?? []).filter(needsCheck);
  const isToday = date === todayIST();
  const open = groups.find((g) => g.customer_id === editing);

  const openHistory = async (row: DeliveryRow) => {
    setEditing(null);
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

  const renderGroup = ({ item: g }: { item: Group }) => {
    const toCheck = g.rows.filter(needsCheck);
    const nothing = g.rows.every((r) => r.quantity === 0);
    const mark = toCheck.length ? { icon: 'bell-ring' as const, bg: C.warnBg, fg: C.warn }
      : nothing ? { icon: 'close' as const, bg: C.muted, fg: C.sub }
      : { icon: 'check-bold' as const, bg: C.okBg, fg: C.ok };
    return (
      <Card onPress={() => setEditing(g.customer_id)} style={toCheck.length ? { borderColor: C.warnLine, borderWidth: 2 } : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: mark.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={mark.icon} size={24} color={mark.fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }} numberOfLines={1}>{g.name}</Text>
            <Text style={{ fontSize: 15, color: C.sub, fontWeight: '600' }}>{g.flat_no}</Text>
          </View>
          <Btn small kind="soft" icon="pencil" label={t('change')} onPress={() => setEditing(g.customer_id)} />
        </View>
        <QtyLines items={g.rows.map((r) => ({ id: r.product_id, name: r.products?.name ?? '?', unit: r.products?.unit ?? '', qty: r.quantity }))} />
        {toCheck.length ? (
          <View style={{ marginTop: 14, gap: 10 }}>
            <Pill tone="warn" icon="account-edit" text={t('editedByCustomer')} />
            <Btn icon="check" label={t('approve')} onPress={() => approve.mutate({ ids: toCheck.map((r) => r.id) })} />
          </View>
        ) : null}
      </Card>
    );
  };

  const arrow = (step: -1 | 1, label: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setDate(addDays(date, step))}
      style={{ width: 62, alignItems: 'center', justifyContent: 'center', minHeight: 56 }}>
      <Icon name={step < 0 ? 'chevron-left' : 'chevron-right'} size={30} color={C.primary} />
      <Text style={{ fontSize: 12, fontWeight: '700', color: C.primary, marginTop: -4 }}>{label}</Text>
    </Pressable>
  );

  const summary = groups.length > 0 ? (
    <View>
      <Hint id="today" text={t('hintToday')} />
      <Grid>
        <Tile
          solid icon="truck-delivery" label={t('totalToGive')} style={{ flex: 1.7 }}
          value={(
            <View>
              {totals.map((x) => (
                <View key={x.name} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={{ color: C.primaryInk, fontSize: 30, fontWeight: '800' }}>{fmtQty(x.qty)}</Text>
                  <Text style={{ color: C.primaryFaint, fontSize: 15, fontWeight: '700', flexShrink: 1 }}>{unitName(x.unit)} {x.name}</Text>
                </View>
              ))}
            </View>
          )}
        />
        <Tile icon="home-group" label={t('houses')} value={groups.length} note={changed.length ? t('changedN', { n: changed.length }) : t('allFine')} />
      </Grid>
      {changed.length > 0 ? (
        <Card style={{ backgroundColor: C.warnBg, borderColor: C.warnLine }}>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12, alignItems: 'center' }}>
            <Icon name="bell-ring" size={28} color={C.warn} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{t('unreviewedWarn', { n: changed.length })}</Text>
              <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>{t('seeYellow')}</Text>
            </View>
          </View>
          <Btn icon="check-all" label={t('approveAll')} onPress={() => approve.mutate({ ids: changed.map((r) => r.id) })} />
        </Card>
      ) : null}
    </View>
  ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={isToday ? t('todayTitle') : t('dayTitle')}
        right={isToday ? undefined : <Btn small kind="soft" label={t('goToday')} onPress={() => setDate(todayIST())} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 16 }}>
          {arrow(-1, t('prevDay'))}
          <Text style={{ flex: 1, textAlign: 'center', fontSize: 19, fontWeight: '800', color: C.ink }}>{formatDay(date, lang)}</Text>
          {arrow(1, t('nextDay'))}
        </View>
      </AppBar>
      <StatusBanner />
      <UpdateCard />
      {q.isLoading ? <Loading /> : (
        <FlatList
          data={groups}
          keyExtractor={(g) => g.customer_id}
          renderItem={renderGroup}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
          ListHeaderComponent={summary}
          ListFooterComponent={groups.length > 0 ? <Btn kind="ghost" icon="account-plus" label={t('generateList')} onPress={onGenerate} disabled={generate.isPending} /> : undefined}
          ListEmptyComponent={
            <Empty icon="truck-delivery-outline" text={t('emptyDay')}>
              <Btn icon="playlist-plus" label={t('generateList')} onPress={onGenerate} busy={generate.isPending} />
              <Btn icon="account-group" label={t('goCustomers')} kind="ghost" onPress={() => router.push('/customers')} />
            </Empty>
          }
        />
      )}

      {open ? (
        <QtySheet
          title={open.name}
          subtitle={`${open.flat_no} · ${formatDay(date, lang)}`}
          items={open.rows.map((r) => ({
            id: r.product_id, name: r.products?.name ?? '?', unit: r.products?.unit ?? '', qty: r.quantity,
            onHistory: (hist.data?.[r.id] ?? 0) >= 3 ? () => openHistory(r) : undefined,
          }))}
          extras={(products.data ?? []).filter((p) => p.active && !open.rows.some((r) => r.product_id === p.id))}
          onSave={(changes) => {
            for (const c of changes) {
              const p = products.data?.find((x) => x.id === c.product_id);
              setQty.mutate({
                as: 'milkman', customer_id: open.customer_id, product_id: c.product_id, delivery_date: date, quantity: c.quantity,
                labels: p && { customers: { name: open.name, flat_no: open.flat_no, route_order: open.order }, products: { name: p.name, unit: p.unit } },
              });
            }
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {historyFor ? (
        <Sheet title={t('history')} subtitle={`${historyFor.row.customers?.name} · ${historyFor.row.products?.name}`} onClose={() => setHistoryFor(null)}>
          {historyFor.items === null ? <ActivityIndicator color={C.primary} /> : historyFor.items.map((h) => (
            <View key={h.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderColor: C.line }}>
              <Icon name={productIcon(historyFor.row.products?.unit)} size={22} color={C.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700' }}>
                  {h.old_quantity === null ? `→ ${fmtQty(Number(h.new_quantity))}` : h.old_quantity !== h.new_quantity ? `${fmtQty(Number(h.old_quantity))} → ${fmtQty(Number(h.new_quantity))}` : `${statusText(h.old_status)} → ${statusText(h.new_status)}`}
                </Text>
                <Text style={{ color: C.sub, fontSize: 14 }}>{t(ACTOR[h.actor_role] ?? 'bySystem')} · {formatTime(h.changed_at, lang)}</Text>
              </View>
            </View>
          ))}
        </Sheet>
      ) : null}
    </View>
  );
}
