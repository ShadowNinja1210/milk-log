import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useBalances, useCustomers } from '@/lib/api';
import { money } from '@/lib/billing';
import { useI18n } from '@/lib/i18n';
import { AppBar, Chips, Empty, Grid, Hint, Loading, Pill, StatusBanner, Tile } from '@/components/ui';
import { PersonRow } from '@/components/PersonRow';
import { C } from '@/lib/theme';

type Filter = 'all' | 'due' | 'clear';

/** Who has to pay, and how much. Balances come from the bills made so far. */
export default function Money() {
  const { t } = useI18n();
  const customers = useCustomers();
  const balances = useBalances();
  const [filter, setFilter] = useState<Filter>('all');

  const rows = useMemo(
    () => (customers.data ?? []).map((c) => ({ ...c, balance: balances.data?.[c.id] ?? 0 })).sort((a, b) => b.balance - a.balance),
    [customers.data, balances.data],
  );
  const due = rows.filter((r) => r.balance > 0);
  const total = due.reduce((s, r) => s + r.balance, 0);
  const advance = rows.reduce((s, r) => s + Math.max(0, -r.balance), 0);
  const shown = filter === 'all' ? rows : filter === 'due' ? due : rows.filter((r) => r.balance <= 0);
  const known = !!balances.data;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={t('money')} subtitle={t('moneySub')} />
      <StatusBanner />
      {customers.isLoading ? <Loading /> : (
        <FlatList
          data={shown}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={balances.isRefetching} onRefresh={() => { balances.refetch(); }} />}
          ListHeaderComponent={
            <View>
              <Hint id="money" text={t('moneyHint')} />
              <Grid><Tile solid icon="cash-multiple" label={t('amountDue')} value={known ? money(total) : '—'} note={t('fromBills')} /></Grid>
              <Grid>
                <Tile icon="home-clock" label={t('dueHouses')} value={known ? due.length : '—'} tone={due.length ? 'danger' : 'primary'} />
                <Tile icon="piggy-bank-outline" label={t('advance')} value={known ? money(advance) : '—'} />
              </Grid>
              <Chips<Filter>
                options={[{ key: 'all', label: t('all') }, { key: 'due', label: t('due') }, { key: 'clear', label: t('settled') }]}
                value={filter} onChange={setFilter}
              />
            </View>
          }
          renderItem={({ item: c }) => (
            <PersonRow name={c.name} flat={c.flat_no} onPress={() => router.push({ pathname: '/billing/[id]', params: { id: c.id } })}>
              {known ? (
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  {c.balance !== 0 ? <Text style={{ fontSize: 19, fontWeight: '800', color: c.balance > 0 ? C.danger : C.ok }}>{money(Math.abs(c.balance))}</Text> : null}
                  <Pill tone={c.balance > 0 ? 'danger' : 'ok'} text={c.balance > 0 ? t('due') : c.balance < 0 ? t('advance') : t('settled')} />
                </View>
              ) : null}
            </PersonRow>
          )}
          ListEmptyComponent={<Empty icon="wallet-outline" text={t('noCustomers')} />}
        />
      )}
    </View>
  );
}
