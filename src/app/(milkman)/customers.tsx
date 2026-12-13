import React, { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCustomers } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import { AppBar, Btn, Empty, Field, Loading, Sheet, StatusBanner } from '@/components/ui';
import { PersonRow } from '@/components/PersonRow';
import { C } from '@/lib/theme';

export default function Customers() {
  const { t } = useI18n();
  const q = useCustomers();
  const [filter, setFilter] = useState('');
  const [adding, setAdding] = useState(false);

  const list = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (q.data ?? []).filter((c) => !f || c.name.toLowerCase().includes(f) || c.flat_no.toLowerCase().includes(f));
  }, [q.data, filter]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={t('customers')} subtitle={t('customerCount', { n: q.data?.length ?? 0 })}>
        {(q.data?.length ?? 0) > 5 ? (
          <View style={{ marginBottom: -14 }}>
            <Field icon="magnify" value={filter} onChangeText={setFilter} placeholder={t('search')} />
          </View>
        ) : null}
      </AppBar>
      <StatusBanner />
      {q.isLoading ? <Loading /> : (
        <FlatList
          data={list}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<Btn icon="account-plus" label={t('addCustomer')} onPress={() => setAdding(true)} style={{ marginBottom: 12 }} />}
          renderItem={({ item: c }) => (
            <PersonRow name={c.name} flat={c.flat_no} onPress={() => router.push({ pathname: '/customer/[id]', params: { id: c.id } })} />
          )}
          ListEmptyComponent={<Empty icon="account-group-outline" text={t('noCustomers')} />}
        />
      )}
      {adding ? <NewCustomer onClose={() => setAdding(false)} /> : null}
    </View>
  );
}

function NewCustomer({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [flat, setFlat] = useState('');
  const [phone, setPhone] = useState('');
  const [route, setRoute] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('customers').insert({
      name: name.trim(), flat_no: flat.trim(), phone: phone.trim() || null, route_order: Number(route) || 0,
    });
    setBusy(false);
    if (error) { setErr(error.code === '23505' ? t('duplicateCustomer') : t('genericError')); return; }
    qc.invalidateQueries({ queryKey: ['customers'] });
    onClose();
  };

  return (
    <Sheet title={t('addCustomer')} onClose={onClose}
      footer={<Btn icon="check" label={t('save')} onPress={save} busy={busy} disabled={!name.trim() || !flat.trim()} />}>
      <Field icon="account" label={t('name')} value={name} onChangeText={setName} autoCapitalize="words" />
      <Field icon="home" label={t('flatNo')} value={flat} onChangeText={setFlat} autoCapitalize="characters" />
      <Field icon="phone" label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field icon="sort-numeric-ascending" label={t('routeOrder')} value={route} onChangeText={setRoute} keyboardType="number-pad" />
      {err ? <Text style={{ color: C.danger, marginBottom: 8, fontSize: 16 }}>{err}</Text> : null}
    </Sheet>
  );
}
