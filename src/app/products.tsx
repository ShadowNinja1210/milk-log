import React, { useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { usePrices, useProducts, useSettings } from '@/lib/api';
import { money, priceOn } from '@/lib/billing';
import { PriceEditor } from '@/components/PriceEditor';
import { supabase } from '@/lib/supabase';
import { todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import {
  AppBar, Btn, Card, Chips, Empty, Field, IconBox, Loading, Pill, Sheet, StatusBanner, productIcon, s, useUnit,
} from '@/components/ui';
import type { Product } from '@/lib/types';
import { C } from '@/lib/theme';

const SUGGESTIONS = [
  { key: 'cowMilk', unit: 'L' }, { key: 'buffaloMilk', unit: 'L' }, { key: 'paneer', unit: 'kg' }, { key: 'curd', unit: 'kg' }, { key: 'ghee', unit: 'kg' },
] as const;

export default function Products() {
  const { t } = useI18n();
  const unitName = useUnit();
  const qc = useQueryClient();
  const q = useProducts();
  const prices = usePrices();
  const billingDay = useSettings().data?.billing_cycle_start_day ?? 1;
  const [editing, setEditing] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);

  const setActive = async (p: Product) => {
    const { error } = await supabase.from('products').update({ active: !p.active }).eq('id', p.id);
    if (error) { Alert.alert(t('genericError')); return; }
    setEditing(null);
    qc.invalidateQueries({ queryKey: ['products'] });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppBar title={t('itemsRates')} onBack={() => router.back()} />
      <StatusBanner />
      {q.isLoading ? <Loading /> : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          ListHeaderComponent={<Btn icon="plus" label={t('newItem')} onPress={() => setAdding(true)} style={{ marginBottom: 12 }} />}
          renderItem={({ item: p }) => {
            const current = priceOn(prices.data ?? [], null, p.id, todayIST());
            return (
              <Card onPress={() => setEditing(p)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12 }, !p.active && { opacity: 0.6 }]}>
                <IconBox name={productIcon(p.unit)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: C.ink }}>{p.name}</Text>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: C.sub }}>{current === null ? t('noRate') : `${money(current)} / ${unitName(p.unit)}`}</Text>
                  {p.active ? null : <Pill tone="muted" text={t('inactive')} />}
                </View>
                <Btn small kind="soft" icon="pencil" label={t('change')} onPress={() => setEditing(p)} />
              </Card>
            );
          }}
          ListEmptyComponent={<Empty icon="tag-multiple" text={t('noProducts')} />}
        />
      )}

      {editing ? (
        <Sheet title={editing.name} subtitle={t('changeRate')} onClose={() => setEditing(null)}>
          <PriceEditor product={editing} customerId={null} prices={prices.data ?? []} billingDay={billingDay} onDone={() => setEditing(null)} />
          <Btn kind={editing.active ? 'danger' : 'soft'} icon={editing.active ? 'cancel' : 'restore'} label={editing.active ? t('stopSelling') : t('startSelling')} onPress={() => setActive(editing)} style={{ marginTop: 12 }} />
        </Sheet>
      ) : null}
      {adding ? <NewProduct onClose={() => setAdding(false)} /> : null}
    </View>
  );
}

function NewProduct({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const unitName = useUnit();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('L');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.from('products').insert({ name: name.trim(), unit }).select('id').single();
    if (error || !data) { setBusy(false); setErr(t('genericError')); return; }
    const p = Number(price.replace(',', '.'));
    if (price !== '' && p >= 0) {
      await supabase.from('prices').insert({ product_id: data.id, price: p, effective_from: todayIST() });
    }
    qc.invalidateQueries({ queryKey: ['products'] });
    qc.invalidateQueries({ queryKey: ['prices'] });
    onClose();
  };

  return (
    <Sheet title={t('newItem')} onClose={onClose}
      footer={<Btn icon="check" label={t('save')} onPress={save} busy={busy} disabled={!name.trim()} />}>
      <Text style={s.label}>{t('tapOrType')}</Text>
      <Chips
        options={SUGGESTIONS.map((x) => ({ key: t(x.key), label: t(x.key) }))}
        value={name}
        onChange={(v) => { setName(v); setUnit(SUGGESTIONS.find((x) => t(x.key) === v)!.unit); }}
      />
      <Field icon="pencil" value={name} onChangeText={setName} placeholder={t('itemName')} autoCapitalize="words" />
      <Text style={s.label}>{t('soldIn')}</Text>
      <Chips options={['L', 'kg', 'pack'].map((u) => ({ key: u, label: unitName(u), icon: productIcon(u) }))} value={unit} onChange={setUnit} />
      <Field icon="currency-inr" label={t('rate')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      {err ? <Text style={{ color: C.danger, marginBottom: 8, fontSize: 16 }}>{err}</Text> : null}
    </Sheet>
  );
}
