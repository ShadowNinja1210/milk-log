import React from 'react';
import { Text, View } from 'react-native';
import { money } from '@/lib/billing';
import { formatShort } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import type { BillLine, Invoice } from '@/lib/types';
import { Card, Icon, fmtQty, productIcon, useUnit } from './ui';
import { C } from '@/lib/theme';

export function BillLines({ lines }: { lines: BillLine[] }) {
  const unitName = useUnit();
  return (
    <View style={{ gap: 8 }}>
      {lines.map((l) => (
        <View key={l.product_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={productIcon(l.unit)} size={20} color={C.primary} />
          <Text style={{ color: C.ink, flex: 1, fontSize: 16 }}>{l.name} · {fmtQty(Number(l.quantity))} {unitName(l.unit)}</Text>
          <Text style={{ color: C.ink, fontSize: 16, fontWeight: '700' }}>{money(Number(l.amount))}</Text>
        </View>
      ))}
    </View>
  );
}

export function InvoiceCard({ invoice, children }: { invoice: Invoice; children?: React.ReactNode }) {
  const { t, lang } = useI18n();
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
        <Text style={{ fontWeight: '700', fontSize: 15, color: C.sub, flex: 1 }}>
          {formatShort(invoice.period_start, lang)} – {formatShort(invoice.period_end, lang)}
        </Text>
        <Text style={{ fontWeight: '800', fontSize: 24, color: C.ink }}>{money(Number(invoice.subtotal))}</Text>
      </View>
      <BillLines lines={invoice.lines} />
      {invoice.unreviewed_count > 0 ? (
        <Text style={{ color: C.warn, fontSize: 13, marginTop: 6 }}>{t('unreviewedWarn', { n: invoice.unreviewed_count })}</Text>
      ) : null}
      {children}
    </Card>
  );
}
