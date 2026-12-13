import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { priceOn, money } from '@/lib/billing';
import { formatShort, periodFor, todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import type { Price, Product } from '@/lib/types';
import { Btn, DateStepper, Expander, Field, useOnline, useUnit } from './ui';
import { C } from '@/lib/theme';

/** Sets the common price (`customerId` null) or one customer's special price, from a chosen date. */
export function PriceEditor({ product, customerId, prices, billingDay, onDone }: {
  product: Product; customerId: string | null; prices: Price[]; billingDay: number; onDone: () => void;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const online = useOnline();
  const unitName = useUnit();
  const today = todayIST();
  const [value, setValue] = useState('');
  const [from, setFrom] = useState(today);
  const [busy, setBusy] = useState(false);

  const price = Number(value.replace(',', '.'));
  const valid = value.trim() !== '' && Number.isFinite(price) && price >= 0;
  const periodStart = periodFor(today, billingDay).start;
  const hasOwn = !!customerId && prices.some((p) => p.customer_id === customerId && p.product_id === product.id && p.price !== null);
  const upcoming = prices
    .filter((p) => p.product_id === product.id && p.customer_id === customerId && p.effective_from > today)
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from));

  const save = async (next: number | null) => {
    setBusy(true);
    const { error } = await supabase.rpc('set_price', { p_product: product.id, p_price: next, p_from: from, p_customer: customerId });
    setBusy(false);
    if (error) { Alert.alert(t('genericError')); return; }
    qc.invalidateQueries({ queryKey: ['prices'] });
    qc.invalidateQueries({ queryKey: ['bill-preview'] });
    onDone();
  };

  return (
    <View style={{ marginTop: 10 }}>
      {upcoming.map((p) => {
        const amount = p.price ?? priceOn(prices, null, product.id, p.effective_from);
        return (
          <Text key={p.id} style={{ color: C.warn, marginBottom: 6 }}>
            {t('priceUpcoming', { p: amount === null ? '—' : money(Number(amount)), d: formatShort(p.effective_from, lang) })}
          </Text>
        );
      })}
      <Field icon="currency-inr" label={t('newPrice', { u: unitName(product.unit) })} value={value} onChangeText={setValue} keyboardType="decimal-pad" />
      <Expander icon="calendar" label={t('effectiveFrom')}>
        <DateStepper label={t('effectiveFrom')} value={from} onChange={setFrom} />
        {from !== periodStart ? (
          <Btn label={t('periodStart')} kind="ghost" onPress={() => setFrom(periodStart)} style={{ marginBottom: 10 }} />
        ) : null}
      </Expander>
      <Btn icon="check" label={t('save')} onPress={() => save(price)} busy={busy} disabled={!valid || !online} style={{ marginTop: 12 }} />
      {hasOwn ? <Btn label={t('useCommon')} kind="ghost" onPress={() => save(null)} disabled={busy || !online} style={{ marginTop: 8 }} /> : null}
    </View>
  );
}
