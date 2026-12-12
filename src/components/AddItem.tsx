import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import type { Product } from '@/lib/types';
import { Chips } from './ui';
import { C } from '@/lib/theme';

/** "+ Add item": one-off extra for a single day. `products` are the ones not already on that day. */
export function AddItem({ products, onAdd }: { products: Product[]; onAdd: (p: Product) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (products.length === 0) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} hitSlop={8}>
        <Text style={{ color: C.primary, fontWeight: '700', marginBottom: open ? 8 : 0 }}>＋ {t('addItem')}</Text>
      </Pressable>
      {open ? (
        <Chips
          options={products.map((p) => ({ key: p.id, label: p.name }))}
          value={null}
          onChange={(id) => { setOpen(false); onAdd(products.find((p) => p.id === id)!); }}
        />
      ) : null}
    </View>
  );
}
