import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useBalances, useCustomers } from '@/lib/api';
import { money } from '@/lib/billing';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import { Btn, Card, Field, StatusBanner } from '@/components/ui';
import { C } from '@/lib/theme';

export default function Customers() {
  const { t, toggle } = useI18n();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const q = useCustomers();
  const balances = useBalances();
  const [filter, setFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [flat, setFlat] = useState('');
  const [phone, setPhone] = useState('');
  const [route, setRoute] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const list = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (q.data ?? []).filter((c) => !f || c.name.toLowerCase().includes(f) || c.flat_no.toLowerCase().includes(f));
  }, [q.data, filter]);

  const save = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('customers').insert({
      name: name.trim(), flat_no: flat.trim(), phone: phone.trim() || null, route_order: Number(route) || 0,
    });
    setBusy(false);
    if (error) { setErr(error.code === '23505' ? t('duplicateCustomer') : t('genericError')); return; }
    setName(''); setFlat(''); setPhone(''); setRoute(''); setAdding(false);
    qc.invalidateQueries({ queryKey: ['customers'] });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{t('customers')} ({q.data?.length ?? 0})</Text>
          <Pressable onPress={toggle} hitSlop={10}><Text style={{ color: C.primary, fontWeight: '700' }}>{t('language')}</Text></Pressable>
        </View>
        <Field value={filter} onChangeText={setFilter} placeholder={t('search')} style={{ marginBottom: 0 }} />
      </View>
      <StatusBanner />
      {q.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} /> : (
        <FlatList
          data={list}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            adding ? (
              <Card>
                <Field label={t('name')} value={name} onChangeText={setName} autoCapitalize="words" />
                <Field label={t('flatNo')} value={flat} onChangeText={setFlat} autoCapitalize="characters" />
                <Field label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                <Field label={t('routeOrder')} value={route} onChangeText={setRoute} keyboardType="number-pad" />
                {err ? <Text style={{ color: C.danger, marginBottom: 8 }}>{err}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Btn label={t('save')} onPress={save} busy={busy} disabled={!name.trim() || !flat.trim()} style={{ flex: 1 }} />
                  <Btn label={t('cancel')} kind="ghost" onPress={() => { setAdding(false); setErr(null); }} style={{ flex: 1 }} />
                </View>
              </Card>
            ) : <Btn label={`＋ ${t('addCustomer')}`} onPress={() => setAdding(true)} style={{ marginBottom: 12 }} />
          }
          renderItem={({ item: c }) => (
            <Pressable onPress={() => router.push({ pathname: '/customer/[id]', params: { id: c.id } })}>
              <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{c.name}</Text>
                  <Text style={{ color: C.sub, marginTop: 2 }}>{c.flat_no}{c.phone ? ` · ${c.phone}` : ''}</Text>
                </View>
                {balances.data?.[c.id] ? (
                  <Text style={{ marginRight: 10, fontWeight: '700', color: balances.data[c.id] > 0 ? C.danger : C.ok }}>
                    {money(Math.abs(balances.data[c.id]))}
                  </Text>
                ) : null}
                <Text style={{ fontSize: 22, color: C.sub }}>›</Text>
              </Card>
            </Pressable>
          )}
          ListEmptyComponent={<Text style={{ textAlign: 'center', color: C.sub, marginTop: 30 }}>{t('noCustomers')}</Text>}
        />
      )}
    </View>
  );
}
