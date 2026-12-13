import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { useProducts, useStandingOrders } from '@/lib/api';
import { MUT, type PauseVars, type StandingVars } from '@/lib/query';
import { activePause, addDays, formatShort, todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Btn, Card, Chips, DateStepper, SectionTitle, Sheet } from './ui';
import { QtyLines, QtySheet } from './QtySheet';
import { C } from '@/lib/theme';

/**
 * A customer's daily order with pause / resume. `appliesFrom` is the first date
 * a change will reach: the customer's next open day, or tomorrow for the milkman
 * (today's list already exists). The database enforces both.
 */
export function DailyOrder({ customerId, title, desc, appliesFrom }: { customerId: string; title: string; desc: string; appliesFrom?: string }) {
  const { t, lang } = useI18n();
  const products = useProducts();
  const standing = useStandingOrders(customerId);
  const setStanding = useMutation<void, Error, StandingVars>({ mutationKey: MUT.standing });
  const setPause = useMutation<void, Error, PauseVars>({ mutationKey: MUT.pause });

  const today = todayIST();
  const minFrom = appliesFrom ?? addDays(today, 1);
  const rows = standing.data ?? [];
  const pause = activePause(rows, today);

  const [editing, setEditing] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [from, setFrom] = useState(addDays(today, 1));
  const [untilKind, setUntilKind] = useState<'open' | 'date'>('open');
  const [until, setUntil] = useState(addDays(today, 7));
  const start = from < minFrom ? minFrom : from;
  const end = until < start ? start : until;

  const active = (products.data ?? []).filter((p) => p.active);
  const items = active.map((p) => ({ id: p.id, name: p.name, unit: p.unit, qty: rows.find((r) => r.product_id === p.id)?.quantity ?? 0 }));
  const taking = items.filter((i) => i.qty > 0);
  const note = minFrom > today ? t('appliesFrom', { d: formatShort(minFrom, lang) }) : undefined;

  const change = (productId: string, quantity: number) => {
    const isNew = !rows.some((r) => r.product_id === productId);
    setStanding.mutate({
      customer_id: customerId, product_id: productId, quantity,
      // a product added during a pause is paused too
      ...(isNew && pause ? { paused_from: pause.from, paused_until: pause.until } : {}),
    });
  };

  return (
    <Card>
      <SectionTitle icon="calendar-sync" title={title} desc={desc} />
      {taking.length > 0 ? <QtyLines items={taking} /> : <Text style={{ color: C.sub, fontSize: 17 }}>{t('nothingYet')}</Text>}

      {pause ? (
        <View style={{ backgroundColor: C.warnBg, borderRadius: 14, padding: 12, marginTop: 14 }}>
          <Text style={{ color: C.warn, fontWeight: '800', fontSize: 17, marginBottom: 10 }}>
            {t('pausedFrom', { d: formatShort(pause.from, lang) })}
            {' · '}
            {pause.until ? t('pausedUntil', { d: formatShort(pause.until, lang) }) : t('untilResume')}
          </Text>
          <Btn icon="play" label={t('resume')} onPress={() => setPause.mutate({ customer_id: customerId, from: null, until: null })} />
        </View>
      ) : null}

      <Btn kind="soft" icon="pencil" label={taking.length ? t('change') : t('setOrder')} onPress={() => setEditing(true)} style={{ marginTop: 14 }} />
      {!pause && taking.length > 0 ? (
        <Btn kind="ghost" icon="pause" label={t('pauseDeliveries')} onPress={() => setPausing(true)} style={{ marginTop: 10 }} />
      ) : null}

      {editing ? (
        <QtySheet
          title={title}
          subtitle={note}
          items={items}
          onSave={(changes) => changes.forEach((c) => change(c.product_id, c.quantity))}
          onClose={() => setEditing(false)}
        />
      ) : null}

      {pausing ? (
        <Sheet title={t('pauseDeliveries')} subtitle={note} onClose={() => setPausing(false)}
          footer={(
            <Btn icon="pause" label={t('pauseDeliveries')} onPress={() => {
              setPause.mutate({ customer_id: customerId, from: start, until: untilKind === 'date' ? end : null });
              setPausing(false);
            }} />
          )}>
          <DateStepper label={t('from')} value={start} min={minFrom} onChange={setFrom} />
          <Chips options={[{ key: 'open', label: t('untilResume') }, { key: 'date', label: t('untilDate') }]} value={untilKind} onChange={setUntilKind} />
          {untilKind === 'date' ? <DateStepper label={t('to')} value={end} min={start} onChange={setUntil} /> : null}
        </Sheet>
      ) : null}
    </Card>
  );
}
