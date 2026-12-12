import React from 'react';
import { Text, View } from 'react-native';
import { money } from '@/lib/billing';
import { formatShort } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import type { BillLine, Invoice } from '@/lib/types';
import { Card, fmtQty } from './ui';
import { C } from '@/lib/theme';

export function BillLines({ lines }: { lines: BillLine[] }) {
  return (
    <View>
      {lines.map((l) => (
        <View key={l.product_id} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text style={{ color: C.ink, flex: 1 }}>{l.name} · {fmtQty(Number(l.quantity))} {l.unit}</Text>
          <Text style={{ color: C.ink }}>{money(Number(l.amount))}</Text>
        </View>
      ))}
    </View>
  );
}

export function InvoiceCard({ invoice, children }: { invoice: Invoice; children?: React.ReactNode }) {
  const { t, lang } = useI18n();
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text style={{ fontWeight: '700', color: C.ink, flex: 1 }}>
          {formatShort(invoice.period_start, lang)} – {formatShort(invoice.period_end, lang)}
        </Text>
        <Text style={{ fontWeight: '800', color: C.ink }}>{money(Number(invoice.subtotal))}</Text>
      </View>
      <BillLines lines={invoice.lines} />
      {invoice.unreviewed_count > 0 ? (
        <Text style={{ color: C.warn, fontSize: 12, marginTop: 4 }}>{t('unreviewedWarn', { n: invoice.unreviewed_count })}</Text>
      ) : null}
      {children}
    </Card>
  );
}
