import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import type { Product } from '@/lib/types';
import { C } from '@/lib/theme';
import { Btn, Chips, Icon, LinkBtn, Sheet, Stepper, fmtQty, productIcon, useUnit } from './ui';

export type QtyItem = { id: string; name: string; unit: string; qty: number; onHistory?: () => void };

const QUICK: Record<string, number[]> = { L: [0, 0.5, 1, 1.5, 2, 3], kg: [0, 0.25, 0.5, 1, 2], pack: [0, 1, 2, 3, 4] };
const FRACTION: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1.5: '1½', 2.5: '2½' };

/**
 * The one way to change a quantity anywhere in the app: tap the amount, save.
 * Nothing changes until "Save" is pressed. `onSave` gets only what changed.
 */
export function QtySheet({ title, subtitle, items, extras = [], onSave, onClose }: {
  title: string; subtitle?: string; items: QtyItem[]; extras?: Product[];
  onSave: (changes: { product_id: string; quantity: number }[]) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<Product[]>([]);

  const shown: QtyItem[] = [...items, ...added.map((p) => ({ id: p.id, name: p.name, unit: p.unit, qty: 0 }))];
  const valueOf = (i: QtyItem) => draft[i.id] ?? i.qty;
  const changes = shown.filter((i) => valueOf(i) !== i.qty).map((i) => ({ product_id: i.id, quantity: valueOf(i) }));
  const left = extras.filter((p) => !added.some((a) => a.id === p.id));

  return (
    <Sheet
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={<Btn icon="check" label={t('save')} disabled={changes.length === 0} onPress={() => { onSave(changes); onClose(); }} />}
    >
      {shown.map((i) => (
        <View key={i.id} style={{ marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Icon name={productIcon(i.unit)} size={22} color={C.primary} />
            <Text style={{ flex: 1, fontSize: 19, fontWeight: '800', color: C.ink }}>{i.name}</Text>
            {i.onHistory ? <LinkBtn icon="history" label={t('history')} onPress={i.onHistory} /> : null}
          </View>
          <Chips
            thirds
            options={(QUICK[i.unit] ?? QUICK.pack).map((n) => ({ key: n, label: n === 0 ? t('none') : FRACTION[n] ?? fmtQty(n) }))}
            value={valueOf(i)}
            onChange={(v) => setDraft({ ...draft, [i.id]: v })}
          />
          <View style={{ alignItems: 'center', marginBottom: 10 }}>
            <Stepper value={valueOf(i)} unit={i.unit} format={(n) => FRACTION[n] ?? fmtQty(n)} step={i.unit === 'kg' ? 0.25 : i.unit === 'pack' ? 1 : 0.5} onChange={(v) => setDraft({ ...draft, [i.id]: v })} />
          </View>
        </View>
      ))}
      {left.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: C.sub, marginBottom: 10 }}>{t('addItem')}</Text>
          <Chips
            options={left.map((p) => ({ key: p.id, label: p.name, icon: 'plus' as const }))}
            value={null}
            onChange={(id) => { const p = left.find((x) => x.id === id)!; setAdded([...added, p]); setDraft({ ...draft, [p.id]: 1 }); }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/** Read-only list of what a person is getting, with a picture per item. */
export function QtyLines({ items }: { items: Omit<QtyItem, 'onHistory'>[] }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: 8 }}>
      {items.map((i) => (
        <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={productIcon(i.unit)} size={22} color={i.qty > 0 ? C.primary : C.sub} />
          <Text style={{ flex: 1, fontSize: 17, color: C.ink, fontWeight: '600' }}>{i.name}</Text>
          {i.qty > 0 ? <Amount qty={i.qty} unit={i.unit} /> : <Text style={{ fontSize: 17, fontWeight: '800', color: C.sub }}>{t('notTaking')}</Text>}
        </View>
      ))}
    </View>
  );
}

function Amount({ qty, unit }: { qty: number; unit: string }) {
  const unitName = useUnit();
  return (
    <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>
      {FRACTION[qty] ?? fmtQty(qty)} <Text style={{ fontSize: 15, color: C.sub }}>{unitName(unit)}</Text>
    </Text>
  );
}
