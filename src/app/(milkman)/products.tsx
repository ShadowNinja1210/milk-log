import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useProducts } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Btn, Card, Field, StatusBanner } from '@/components/ui';
import { C } from '@/lib/theme';

export default function Products() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const q = useProducts();
  // current global price per product (latest effective_from <= today, customer_id null)
  const prices = useQuery({
    queryKey: ['global-prices'],
    queryFn: async () => {
      const { data, error } = await supabase.from('prices').select('product_id,price,effective_from').is('customer_id', null).lte('effective_from', todayIST()).order('effective_from', { ascending: false });
      if (error) throw error;
      const m: Record<string, number> = {};
      for (const r of data as { product_id: string; price: number }[]) if (!(r.product_id in m)) m[r.product_id] = Number(r.price);
      return m;
    },
  });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('L');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.from('products').insert({ name: name.trim(), unit: unit.trim() || 'L' }).select('id').single();
    if (error || !data) { setBusy(false); setErr(t('genericError')); return; }
    const p = Number(price);
    if (p >= 0 && price !== '') {
      await supabase.from('prices').insert({ product_id: data.id, price: p, effective_from: todayIST() });
    }
    setBusy(false); setName(''); setUnit('L'); setPrice(''); setAdding(false);
    qc.invalidateQueries({ queryKey: ['products'] });
    qc.invalidateQueries({ queryKey: ['global-prices'] });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{t('products')}</Text>
      </View>
      <StatusBanner />
      {q.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} /> : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          ListHeaderComponent={
            adding ? (
              <Card>
                <Field label={t('name')} value={name} onChangeText={setName} autoCapitalize="words" />
                <Field label="Unit (L, kg, pack)" value={unit} onChangeText={setUnit} autoCapitalize="none" />
                <Field label="₹ / unit" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
                {err ? <Text style={{ color: C.danger, marginBottom: 8 }}>{err}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Btn label={t('save')} onPress={save} busy={busy} disabled={!name.trim()} style={{ flex: 1 }} />
                  <Btn label={t('cancel')} kind="ghost" onPress={() => setAdding(false)} style={{ flex: 1 }} />
                </View>
              </Card>
            ) : <Btn label={`＋ ${t('products')}`} onPress={() => setAdding(true)} style={{ marginBottom: 12 }} />
          }
          renderItem={({ item: p }) => (
            <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{p.name}</Text>
              <Text style={{ color: C.sub, fontWeight: '600' }}>{prices.data?.[p.id] !== undefined ? `₹${prices.data[p.id]} / ${p.unit}` : `— / ${p.unit}`}</Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={{ textAlign: 'center', color: C.sub, marginTop: 30 }}>{t('noProducts')}</Text>}
        />
      )}
    </View>
  );
}
