import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { usePrices, useProducts, useSettings } from '@/lib/api';
import { money, priceOn } from '@/lib/billing';
import { PriceEditor } from '@/components/PriceEditor';
import { supabase } from '@/lib/supabase';
import { todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Badge, Btn, Card, Field, StatusBanner } from '@/components/ui';
import { C } from '@/lib/theme';

export default function Products() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const q = useProducts();
  const prices = usePrices();
  const billingDay = useSettings().data?.billing_cycle_start_day ?? 1;
  const [editing, setEditing] = useState<string | null>(null);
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
    qc.invalidateQueries({ queryKey: ['prices'] });
  };

  const setActive = async (id: string, active: boolean) => {
    const { error } = await supabase.from('products').update({ active }).eq('id', id);
    if (error) { Alert.alert(t('genericError')); return; }
    setEditing(null);
    qc.invalidateQueries({ queryKey: ['products'] });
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
          keyboardShouldPersistTaps="handled"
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
          renderItem={({ item: p }) => {
            const current = priceOn(prices.data ?? [], null, p.id, todayIST());
            const open = editing === p.id;
            return (
              <Card style={p.active ? undefined : { opacity: 0.6 }}>
                <Pressable accessibilityRole="button" onPress={() => setEditing(open ? null : p.id)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink, flex: 1 }}>{p.name}</Text>
                  {p.active ? null : <Badge text={t('inactive')} tone="muted" />}
                  <Text style={{ color: C.primary, fontWeight: '700', marginLeft: 10 }}>{current === null ? '—' : money(current)} / {p.unit} ✎</Text>
                </Pressable>
                {open ? (
                  <View>
                    <PriceEditor product={p} customerId={null} prices={prices.data ?? []} billingDay={billingDay} onDone={() => setEditing(null)} />
                    <Btn label={p.active ? t('stopSelling') : t('startSelling')} kind="ghost" onPress={() => setActive(p.id, !p.active)} style={{ marginTop: 8 }} />
                  </View>
                ) : null}
              </Card>
            );
          }}
          ListEmptyComponent={<Text style={{ textAlign: 'center', color: C.sub, marginTop: 30 }}>{t('noProducts')}</Text>}
        />
      )}
    </View>
  );
}
