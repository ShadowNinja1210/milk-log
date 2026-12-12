import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { useProducts, useStandingOrders } from '@/lib/api';
import { MUT, type PauseVars, type StandingVars } from '@/lib/query';
import { activePause, addDays, formatShort, todayIST } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Btn, Card, Chips, DateStepper, Heading, Stepper } from './ui';
import { C } from '@/lib/theme';

/**
 * A customer's daily order with pause / resume. `appliesFrom` is the first date
 * a change will reach: the customer's next open day, or tomorrow for the milkman
 * (today's list already exists). The database enforces both.
 */
export function DailyOrder({ customerId, title, appliesFrom }: { customerId: string; title: string; appliesFrom?: string }) {
  const { t, lang } = useI18n();
  const products = useProducts();
  const standing = useStandingOrders(customerId);
  const setStanding = useMutation<void, Error, StandingVars>({ mutationKey: MUT.standing });
  const setPause = useMutation<void, Error, PauseVars>({ mutationKey: MUT.pause });

  const today = todayIST();
  const minFrom = appliesFrom ?? addDays(today, 1);
  const rows = standing.data ?? [];
  const pause = activePause(rows, today);
  const hasOrder = rows.some((r) => r.quantity > 0);

  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(addDays(today, 1));
  const [untilKind, setUntilKind] = useState<'open' | 'date'>('open');
  const [until, setUntil] = useState(addDays(today, 7));
  const start = from < minFrom ? minFrom : from;
  const end = until < start ? start : until;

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
      <Heading>{title}</Heading>
      {(products.data ?? []).filter((p) => p.active).map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Text style={{ fontSize: 15, color: C.ink, flex: 1 }}>{p.name}</Text>
          <Stepper value={rows.find((r) => r.product_id === p.id)?.quantity ?? 0} unit={p.unit} onChange={(v) => change(p.id, v)} />
        </View>
      ))}
      {minFrom > today ? (
        <Text style={{ color: C.sub, fontSize: 12, marginBottom: 8 }}>{t('appliesFrom', { d: formatShort(minFrom, lang) })}</Text>
      ) : null}

      {pause ? (
        <View style={{ backgroundColor: C.warnBg, borderRadius: 10, padding: 10 }}>
          <Text style={{ color: C.warn, fontWeight: '700', marginBottom: 8 }}>
            {t('pausedFrom', { d: formatShort(pause.from, lang) })}
            {' · '}
            {pause.until ? t('pausedUntil', { d: formatShort(pause.until, lang) }) : t('untilResume')}
          </Text>
          <Btn label={t('resume')} onPress={() => setPause.mutate({ customer_id: customerId, from: null, until: null })} />
        </View>
      ) : open ? (
        <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12 }}>
          <DateStepper label={t('from')} value={start} min={minFrom} onChange={setFrom} />
          <Chips options={[{ key: 'open', label: t('untilResume') }, { key: 'date', label: t('untilDate') }]} value={untilKind} onChange={setUntilKind} />
          {untilKind === 'date' ? <DateStepper label={t('to')} value={end} min={start} onChange={setUntil} /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn
              label={t('pauseDeliveries')}
              style={{ flex: 1 }}
              onPress={() => {
                setPause.mutate({ customer_id: customerId, from: start, until: untilKind === 'date' ? end : null });
                setOpen(false);
              }}
            />
            <Btn label={t('cancel')} kind="ghost" style={{ flex: 1 }} onPress={() => setOpen(false)} />
          </View>
        </View>
      ) : hasOrder ? (
        <Btn label={t('pauseDeliveries')} kind="ghost" onPress={() => setOpen(true)} />
      ) : null}
    </Card>
  );
}
